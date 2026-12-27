// Settings > AI Configuration > "Reader for export documents": who reads the papers in AI Read Documents (Gemini,
// Claude or both) and the Claude API key. Kept in a table of its own, made on first use; the key is sealed like the
// other secrets and never sent back to the screen.
import axios from 'axios';
import { sequelize, DataTypes } from '../../../config/database.js';
import { BadRequestError } from '../../../core/http/index.js';
import { secretField } from '../../../utils/security/secretBox.js';
import {
  CLAUDE_MAX_TOKENS,
  claudeAnswerJson,
  claudeContent,
  DEFAULT_CLAUDE_MODEL,
  DEFAULT_READER,
  readerOf,
} from './shipmentReaders.js';

const SINGLE_ROW_ID = 1;
const CLAUDE_MESSAGES_URL = 'https://api.anthropic.com/v1/messages';
const CLAUDE_API_VERSION = '2023-06-01';
const CLAUDE_TIMEOUT_MS = 180000;
const TEST_TIMEOUT_MS = 30000;
const MODEL_NAME = /^[A-Za-z0-9._-]{3,80}$/;

const ShipmentReaderSetting = sequelize.define('ShipmentReaderSetting', {
  reader: { type: DataTypes.STRING(10), allowNull: false, defaultValue: DEFAULT_READER },
  claudeModel: { type: DataTypes.STRING(80), allowNull: false, defaultValue: DEFAULT_CLAUDE_MODEL },
  claudeApiKey: secretField('claudeApiKey', { type: DataTypes.TEXT, allowNull: true }),
});

let tableReady = null;

async function settingRow() {
  if (!tableReady) {
    tableReady = ShipmentReaderSetting.sync().catch((error) => {
      tableReady = null;
      throw error;
    });
  }
  await tableReady;
  const [row] = await ShipmentReaderSetting.findOrCreate({
    where: { id: SINGLE_ROW_ID },
    defaults: { id: SINGLE_ROW_ID },
  });
  return row;
}

/** For the server only: { reader, claudeModel, claudeApiKey }. */
export async function shipmentReaderSetting() {
  const row = await settingRow();
  return {
    reader: readerOf(row.reader),
    claudeModel: row.claudeModel || DEFAULT_CLAUDE_MODEL,
    claudeApiKey: row.claudeApiKey || '',
  };
}

/** GET /shipment-reader: the setting for the screen - whether a key is saved, never the key. */
export async function readerSettingForScreen() {
  const { reader, claudeModel, claudeApiKey } = await shipmentReaderSetting();
  return { success: true, data: { reader, claudeModel, hasClaudeKey: Boolean(claudeApiKey) } };
}

/** PUT /shipment-reader: reader and model saved; a key is saved only when one is typed (empty keeps the saved one). */
export async function saveReaderSetting({ reader, claudeModel, claudeApiKey } = {}) {
  const model = String(claudeModel || '').trim() || DEFAULT_CLAUDE_MODEL;
  if (!MODEL_NAME.test(model)) throw new BadRequestError('The Claude model is a name such as claude-sonnet-5-6.');
  const key = String(claudeApiKey || '').trim();
  const row = await settingRow();
  await row.update({ reader: readerOf(reader), claudeModel: model, ...(key ? { claudeApiKey: key } : {}) });
  return readerSettingForScreen();
}

// what Claude's server said went wrong, in a line the operator can act on
function claudeProblem(error) {
  const status = error.response && error.response.status;
  const said = error.response && error.response.data && error.response.data.error && error.response.data.error.message;
  if (status === 401) return 'Claude refused the API key (401). Check the key in Settings > AI Configuration.';
  if (status === 404)
    return `Claude does not know this model (404)${said ? `: ${said}` : ''}. Check the model name in Settings.`;
  if (status === 429) return 'Claude is busy or the rate limit is reached (429). Try again in a minute.';
  if (said) return `Claude: ${said}`;
  return `Claude was not reached: ${error.message}`;
}

async function askClaude({ claudeApiKey, claudeModel }, content, maxTokens, timeout) {
  try {
    const { data } = await axios.post(
      CLAUDE_MESSAGES_URL,
      { model: claudeModel, max_tokens: maxTokens, messages: [{ role: 'user', content }] },
      {
        headers: {
          'x-api-key': claudeApiKey,
          'anthropic-version': CLAUDE_API_VERSION,
          'content-type': 'application/json',
        },
        timeout,
        maxBodyLength: Infinity,
      },
    );
    return data;
  } catch (error) {
    throw new Error(claudeProblem(error));
  }
}

/**
 * The papers of a shipment read by Claude: the JSON of its answer. `onUsage` is handed the tokens Claude counted
 * for the question ({ input_tokens, output_tokens }), so the screen can say what a reading took.
 */
export async function readWithClaude(setting, files, text, prompt, onUsage) {
  const answer = await askClaude(setting, claudeContent(files, text, prompt), CLAUDE_MAX_TOKENS, CLAUDE_TIMEOUT_MS);
  if (onUsage && answer && answer.usage) onUsage(answer.usage);
  return claudeAnswerJson(answer);
}

/** POST /shipment-reader/test: one very small question to Claude with the saved key and model. */
export async function testClaudeKey() {
  const setting = await shipmentReaderSetting();
  if (!setting.claudeApiKey) return { success: false, message: 'No Claude API key is saved yet.' };
  try {
    await askClaude(setting, [{ type: 'text', text: 'Answer with the single word OK.' }], 16, TEST_TIMEOUT_MS);
    return { success: true, message: `Claude answered (${setting.claudeModel}). The key works.` };
  } catch (error) {
    return { success: false, message: error.message };
  }
}
