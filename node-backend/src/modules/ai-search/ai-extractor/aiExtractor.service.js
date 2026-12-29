import { GoogleGenerativeAI } from '@google/generative-ai';
import { BadRequestError, InternalServerError } from '../../../core/http/index.js';
import * as settingsStore from '../../../utils/common/settingsStore.js';
import { Party } from '../../../models/index.js';
import {
  clientRulesPrompt,
  fileHeading,
  SHIPMENT_PROMPT,
  shipmentTextPart,
  tidyShipment,
  withPaymentSource,
} from './shipmentDocuments.js';
import { readWithClaude, shipmentReaderSetting } from './shipmentReader.settings.js';
import { readerPlan, shipmentDifferences, tokensUsed } from './shipmentReaders.js';

// Gemini API model codes (ai.google.dev/models); the chosen model is tried first, then these, so a model Google has
// switched off does not stop the extraction
const FALLBACK_MODELS = [
  'gemini-3.8-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-2.5-pro',
];
const DEFAULT_MODEL = 'gemini-3.8-flash';
const MASKED_KEY = '***';

const DEFAULT_IMPORT_PROMPT = `You are an expert Indian Customs Clearance AI.
Extract data from the provided IMPORT Commercial Invoice or Packing List.
Return ONLY a valid JSON object matching this structure:
{
  "invoiceNo": "Invoice Number",
  "invoiceDate": "YYYY-MM-DD",
  "supplierName": "Name of the Supplier/Shipper",
  "currency": "3-letter Currency Code (e.g., USD, EUR, JPY)",
  "items": [
    {
      "desc": "Detailed Item Description",
      "ritc": "8-digit HSN/RITC Code if available",
      "qty": 100,
      "unit": "UOM (KGS, NOS, PCS)",
      "unitPrice": 50.00,
      "amount": 5000.00
    }
  ]
}
Rule: Do not include markdown blocks like \`\`\`json. Return raw JSON.`;

const DEFAULT_EXPORT_PROMPT = `You are an expert Indian Customs Clearance AI.
Extract data from the provided EXPORT Commercial Invoice or Packing List.
Return ONLY a valid JSON object matching this structure:
{
  "invoiceNo": "Export Invoice Number",
  "invoiceDate": "YYYY-MM-DD",
  "buyerName": "Name of the Buyer/Consignee",
  "currency": "3-letter Currency Code (e.g., USD, EUR, INR)",
  "incoterm": "Terms of delivery / Incoterm (e.g., FOB, CIF, CFR, EXW, DAP), empty if not printed",
  "totalValue": 5000.00,
  "freight": "Freight charge if printed (number), else 0",
  "insurance": "Insurance charge if printed (number), else 0",
  "items": [
    {
      "desc": "Detailed Item Description",
      "ritc": "8-digit HSN/RITC Code if available",
      "qty": 100,
      "unit": "UOM (KGS, NOS, PCS)",
      "unitPrice": 50.00,
      "amount": 5000.00
    }
  ]
}
Rule: Do not include markdown blocks like \`\`\`json. Return raw JSON.`;

/** The Gemini key of Settings (table AiConfig), else .env. */
async function geminiApiKey() {
  const savedKey = await settingsStore.get('GEMINI_API_KEY');
  return savedKey && savedKey !== MASKED_KEY ? savedKey : process.env.GEMINI_API_KEY;
}

async function firstModelAnswer(genAI, modelNames, prompt, documentParts) {
  let lastError = null;
  for (const modelName of modelNames) {
    if (!modelName) continue;
    try {
      const result = await genAI.getGenerativeModel({ model: modelName }).generateContent([prompt, ...documentParts]);
      if (result) return result;
    } catch (error) {
      console.log(`Model ${modelName} failed:`, error.message);
      lastError = error;
    }
  }
  throw new Error(`All configured AI models failed. Last error: ${lastError.message}`);
}

/** The model's text without a markdown code fence. */
function withoutCodeFence(answerText) {
  let text = answerText.trim();
  if (text.startsWith('```json')) text = text.substring(7);
  if (text.startsWith('```')) text = text.substring(3);
  if (text.endsWith('```')) text = text.substring(0, text.length - 3);
  return text.trim();
}

/** The model's JSON answer for the prompt and the document parts (files as inlineData, text as plain strings). */
async function readWithGemini(documentParts, modelName, prompt, onlyFallbackModels = false) {
  const apiKey = await geminiApiKey();
  if (!apiKey) throw new Error('GEMINI_API_KEY is not configured in Settings or .env');
  const genAI = new GoogleGenerativeAI(apiKey);
  const modelNames = [...new Set([...(onlyFallbackModels ? [] : [modelName]), ...FALLBACK_MODELS])];
  const result = await firstModelAnswer(genAI, modelNames, prompt, documentParts);
  const response = await result.response;
  return JSON.parse(withoutCodeFence(response.text()));
}

const extractDataWithGemini = (pdfBuffer, modelName, prompt, onlyFallbackModels = false) =>
  readWithGemini(
    [{ inlineData: { data: pdfBuffer.toString('base64'), mimeType: 'application/pdf' } }],
    modelName,
    prompt,
    onlyFallbackModels,
  );

const filePart = (file) => ({
  inlineData: {
    data: file.buffer.toString('base64'),
    mimeType: /^image\//.test(file.mimetype || '') ? file.mimetype : 'application/pdf',
  },
});

const extractionFailure = (prefix, error) => {
  const message = prefix + error.message;
  return new InternalServerError(message, { body: { success: false, error: message } });
};

/** POST /extract-invoice: the invoice / packing list read with the model and prompt of the module (Settings). */
export async function extractInvoice(uploadedFile, formFields) {
  if (!uploadedFile) throw new BadRequestError('No PDF file uploaded');
  try {
    const moduleType = formFields.module || 'IMPORT';
    const modelKey = `AI_MODEL_${moduleType}`;
    const promptKey = `AI_PROMPT_${moduleType}`;
    const settings = await settingsStore.getMany([modelKey, promptKey]);
    const savedModel = settings[modelKey];
    const savedPrompt = settings[promptKey];
    const modelName = savedModel || DEFAULT_MODEL;
    const prompt = savedPrompt || (moduleType === 'EXPORT' ? DEFAULT_EXPORT_PROMPT : DEFAULT_IMPORT_PROMPT);
    const data = await extractDataWithGemini(uploadedFile.buffer, modelName, prompt, !savedModel);
    return { success: true, data };
  } catch (error) {
    console.error('AI Extraction Error:', error);
    throw extractionFailure('Failed to extract data using AI: ', error);
  }
}

const namesOf = (readers) => readers.map((reader) => (reader === 'claude' ? 'Claude' : 'Gemini')).join(' and ');

// "3 documents and the text sent with them", for the line the waiting screen shows
const papersText = (fileCount, hasText) =>
  [
    fileCount ? `${fileCount} document${fileCount > 1 ? 's' : ''}` : '',
    hasText ? 'the text sent with them (mail, Excel)' : '',
  ]
    .filter(Boolean)
    .join(' and ');

/**
 * POST /extract-shipment: the papers of one export shipment read together - the invoice / packing list PDFs, the
 * text of the Excel sheets and the text of the client's mail - by the reader of Settings (Gemini, Claude or both).
 * With both, the answer carries where the two disagree. A reader that fails does not stop the other one.
 * Nothing is saved; the screen shows what was read. `onStep` is told what is being done, for a screen that waits.
 */
export async function extractShipment(uploadedFiles, formFields, onStep = () => {}) {
  const files = uploadedFiles || [];
  const text = shipmentTextPart(formFields || {});
  if (!files.length && !text)
    throw new BadRequestError('Add the invoice / packing list (PDF or Excel) or the text of the mail');
  try {
    const setting = await shipmentReaderSetting();
    const plan = readerPlan(setting.reader, Boolean(setting.claudeApiKey));
    const savedModel = (await settingsStore.getMany(['AI_MODEL_EXPORT'])).AI_MODEL_EXPORT;
    // what Claude counted for each question of this reading (the papers, then the client rules)
    const claudeUsages = [];
    const keepUsage = (usage) => claudeUsages.push(usage);
    const readers = {
      gemini: () =>
        readWithGemini(
          [...files.flatMap((file, index) => [fileHeading(file, index), filePart(file)]), ...(text ? [text] : [])],
          savedModel || DEFAULT_MODEL,
          SHIPMENT_PROMPT,
          !savedModel,
        ),
      claude: () => readWithClaude(setting, files, text, SHIPMENT_PROMPT, keepUsage),
    };
    onStep(
      `${namesOf(plan.run)} ${plan.run.length > 1 ? 'are' : 'is'} reading ${papersText(files.length, Boolean(text))}`,
    );
    const results = await Promise.allSettled(plan.run.map((reader) => readers[reader]()));
    let read = plan.run.flatMap((reader, index) =>
      results[index].status === 'fulfilled' ? [{ reader, data: tidyShipment(results[index].value) }] : [],
    );
    const failed = plan.run.flatMap((reader, index) =>
      results[index].status === 'rejected'
        ? [`${namesOf([reader])} could not read the documents: ${results[index].reason.message}`]
        : [],
    );
    // Claude alone was asked and failed: Gemini reads instead, and the screen is told
    if (!read.length && !plan.run.includes('gemini')) {
      onStep('Claude could not read the papers - Gemini is reading them instead');
      read = [{ reader: 'gemini', data: tidyShipment(await readers.gemini()) }];
      failed.push('Read with Gemini instead.');
    }
    if (!read.length) throw new Error(failed.join(' '));
    // with both, Claude's reading is the one put on the screen and Gemini's is the second opinion
    const main = read.find((one) => one.reader === 'claude') || read[0];
    const other = read.find((one) => one !== main);
    // the office's standing instructions for this exporter, when the Party Master has any
    const withRules = await withClientRules(
      main.data,
      (prompt) =>
        main.reader === 'claude'
          ? readWithClaude(setting, [], '', prompt, keepUsage)
          : readWithGemini([prompt], savedModel || DEFAULT_MODEL, 'Answer with the JSON only.', !savedModel),
      onStep,
    );
    if (withRules.note) failed.push(withRules.note);
    return {
      success: true,
      data: withPaymentSource(main.data, withRules.data),
      clientRulesOf: withRules.party,
      claudeTokens: claudeUsages.length ? tokensUsed(claudeUsages) : null,
      readBy: namesOf(read.map((one) => one.reader)),
      readerNotes: [plan.note, ...failed].filter(Boolean),
      differences: other ? shipmentDifferences(main.data, other.data) : [],
      comparedWith: other ? namesOf([other.reader]) : '',
    };
  } catch (error) {
    console.error('AI Shipment Read Error:', error);
    throw extractionFailure('Failed to read the documents using AI: ', error);
  }
}

const IEC_FORM = /^[A-Z0-9]{10}$/;

/**
 * The reading with the exporter's "Export AI Rules" of the Party Master applied. The exporter is found by the IEC
 * read from the papers - never by name. Without rules, or when the second question fails, the reading comes back as
 * it was (`note` says why it failed), so a broken rule never costs the operator the reading itself.
 */
async function withClientRules(reading, ask, onStep = () => {}) {
  const iec = String((reading.exporter && reading.exporter.iec) || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  if (!IEC_FORM.test(iec)) return { data: reading, party: '', note: '' };
  let party = null;
  try {
    party = await Party.findOne({
      where: { taxId: iec, isShipper: true },
      attributes: ['id', 'name', 'aiExportRules'],
    });
  } catch (error) {
    console.error('AI Shipment Read: the Party Master could not be read for the client rules:', error.message);
  }
  const rules = String((party && party.aiExportRules) || '').trim();
  if (!rules) return { data: reading, party: '', note: '' };
  try {
    onStep(`The papers are read - applying the Export AI Rules of ${party.name}`);
    const changed = tidyShipment(await ask(clientRulesPrompt(reading, rules)));
    // an answer that lost the invoices is not an answer
    if (changed.invoices.length !== reading.invoices.length) throw new Error('the answer left invoices out');
    return { data: changed, party: party.name, note: '' };
  } catch (error) {
    return {
      data: reading,
      party: '',
      note: `The Export AI Rules of ${party.name} could not be applied (${error.message}) - apply them yourself.`,
    };
  }
}

/** POST /test: a model / prompt tried on a PDF from the settings screen. */
export async function testExtraction(uploadedFile, formFields) {
  if (!uploadedFile) throw new BadRequestError('No PDF file uploaded');
  const { model, prompt } = formFields;
  if (!model || !prompt) throw new BadRequestError('Model and prompt are required for testing');
  try {
    return { success: true, data: await extractDataWithGemini(uploadedFile.buffer, model, prompt, false) };
  } catch (error) {
    console.error('AI Test Error:', error);
    throw extractionFailure('AI Test Failed: ', error);
  }
}
