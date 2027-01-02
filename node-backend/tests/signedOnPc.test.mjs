import assert from 'node:assert/strict';
import { test } from 'node:test';
import { differenceFromBuilt, fileSignedOnPc, signatureFromSigner } from '../src/utils/customs/signedOnPc.js';
import { withSignature } from '../../frontend/src/components/ExportEntry/ExportEntryLayoutParts/sbSignedOnPc.js';

// a Shipping Bill as the server builds it (only the parts that matter here); every build gets a new control number
const builtFile = (controlNumber = 8890124) => ({
  headerField: {
    senderID: 'CCCPL1998',
    receiverID: 'INDEL4',
    indicator: 'P',
    messageID: 'CACHE01',
    sequenceOrControlNumber: controlNumber,
    jobNumber: 1014,
    jobDate: '20270102',
    messageType: 'F',
  },
  master: {
    sbModel: [{ importerExporterCode: '0603001700', portOfLoading: 'INDEL4', totalNumberOfPackages: '' }],
    itemModel: [
      { itemSerialNumberInvoice: '1', quantity: '10.000' },
      { itemSerialNumberInvoice: '2', quantity: '2.000' },
    ],
    supportingDocs: [{ imageReferenceNumber: '2027010200101870', documentTypeCode: '001000' }],
  },
});
const textOf = (file) => JSON.stringify(file, null, 2);
// what /sign-json of EagleView Signer answers
const SIGNATURE = 'QUJD'.repeat(86);
const signerAnswer = (jsonText, more = {}) => ({
  success: true,
  signature_b64: SIGNATURE,
  signed_content_b64: Buffer.from(jsonText, 'utf8').toString('base64'),
  signer_cn: 'RAJEEV SHARMA',
  certificate_b64: 'TUlJ'.repeat(40),
  signer_version: '1.0',
  format: 'icegate',
  ...more,
});
const signedOf = (file, more) => ({ jsonText: textOf(file), signature: signerAnswer(textOf(file), more) });
const refusalOf = (signed, built) => {
  try {
    fileSignedOnPc(signed, built);
  } catch (error) {
    return error;
  }
  return null;
};

test("the signer's answer is read the same way for the server's signer and for the one on a PC", () => {
  assert.deepEqual(signatureFromSigner(signerAnswer('x')), {
    signatureB64: SIGNATURE,
    signerCn: 'RAJEEV SHARMA',
    certificateB64: 'TUlJ'.repeat(40),
    signerVersion: '1.0',
  });
  // an old signer gives neither the certificate nor its version: the version is then 1 (a CMS signature)
  assert.deepEqual(signatureFromSigner({ signature_b64: 'abc', signer_cn: 'X' }), {
    signatureB64: 'abc',
    signerCn: 'X',
    certificateB64: '',
    signerVersion: '1',
  });
  assert.deepEqual(signatureFromSigner(null), {
    signatureB64: '',
    signerCn: '',
    certificateB64: '',
    signerVersion: '1',
  });
});

test('the file signed on the PC is taken when it is the file of the saved job', () => {
  const signedFile = builtFile(8890124);
  // built again at Confirm Submit: the same job, a later control number
  const taken = fileSignedOnPc(signedOf(signedFile), builtFile(8890190));
  assert.equal(taken.jsonText, textOf(signedFile));
  assert.equal(taken.json.headerField.sequenceOrControlNumber, 8890124); // the signed file goes out, with its own number
  assert.deepEqual(taken.signature, {
    signatureB64: SIGNATURE,
    signerCn: 'RAJEEV SHARMA',
    certificateB64: 'TUlJ'.repeat(40),
    signerVersion: '1.0',
  });
});

test('a job changed after signing is refused, and the message names what changed', () => {
  const signed = signedOf(builtFile());
  const now = builtFile(8890190);
  now.master.sbModel[0].totalNumberOfPackages = '5';
  now.master.supportingDocs.push({ imageReferenceNumber: '2027010200101871', documentTypeCode: '380000' });
  const refused = refusalOf(signed, now);
  assert.equal(refused.statusCode, 409);
  assert.match(refused.message, /no longer what was signed \(it differs in: sbModel, supportingDocs\)/);
  assert.match(refused.message, /press the button again/);
  assert.equal(differenceFromBuilt(builtFile(1), builtFile(2)), '');
});

test('a text that is not the file of the job is refused', () => {
  const built = builtFile(8890190);
  // another ICEGATE ID in the header
  const otherSender = builtFile();
  otherSender.headerField.senderID = 'SOMEONEELSE';
  assert.match(refusalOf(signedOf(otherSender), built).message, /differs in: headerField: senderID/);
  // a test filing in place of a real one
  const testFiling = builtFile();
  testFiling.headerField.indicator = 'T';
  assert.equal(refusalOf(signedOf(testFiling), built).statusCode, 409);
  // an item taken out, a part added
  const fewerItems = builtFile();
  fewerItems.master.itemModel.pop();
  assert.match(refusalOf(signedOf(fewerItems), built).message, /differs in: itemModel/);
  const extraPart = builtFile();
  extraPart.digSign = { startSignature: 'x' };
  assert.match(refusalOf(signedOf(extraPart), built).message, /differs in: digSign/);
  // a control number that is none
  const oddNumber = builtFile('8890124');
  assert.match(refusalOf(signedOf(oddNumber), built).message, /headerField: sequenceOrControlNumber/);
  assert.match(refusalOf(signedOf(builtFile(0)), built).message, /headerField: sequenceOrControlNumber/);
});

test('the text must be written exactly as EagleView writes the file', () => {
  const built = builtFile(8890190);
  const file = builtFile();
  const signature = signerAnswer(textOf(file));
  // the same content in one line, or with a second "master" the reader would not see
  assert.match(
    refusalOf({ jsonText: JSON.stringify(file), signature }, built).message,
    /not written the way EagleView writes it/,
  );
  const twice = textOf(file).replace(/\n\}$/, ',\n  "master": {}\n}');
  assert.equal(refusalOf({ jsonText: twice, signature }, built).statusCode, 400);
  assert.match(refusalOf({ jsonText: 'not a file', signature }, built).message, /could not be read/);
  assert.match(refusalOf({ jsonText: '[1]', signature }, built).message, /not written the way/);
});

test('a missing or foreign signature is refused', () => {
  const built = builtFile(8890190);
  const jsonText = textOf(builtFile());
  assert.match(refusalOf({ jsonText }, built).message, /did not arrive/);
  assert.match(refusalOf({ signature: signerAnswer(jsonText) }, built).message, /did not arrive/);
  assert.match(refusalOf(null, built).message, /did not arrive/);
  assert.match(
    refusalOf({ jsonText, signature: signerAnswer(jsonText, { signature_b64: '' }) }, built).message,
    /gave no signature/,
  );
  assert.match(
    refusalOf({ jsonText, signature: signerAnswer(jsonText, { signature_b64: '<b>no</b>'.repeat(20) }) }, built)
      .message,
    /gave no signature/,
  );
  // the signer tells which text it signed - here another one
  const other = signerAnswer(jsonText, { signed_content_b64: Buffer.from('{"other": true}').toString('base64') });
  assert.match(refusalOf({ jsonText, signature: other }, built).message, /made for another text/);
  // an older signer does not tell: the signature is taken as it is
  const silent = signerAnswer(jsonText, { signed_content_b64: undefined });
  assert.equal(fileSignedOnPc({ jsonText, signature: silent }, built).signature.signerCn, 'RAJEEV SHARMA');
});

// ---- the screen's side: where the file gets signed ----

const REQUEST = {
  exportData: { id: 1020, jobNo: 'EXP/DEL/26/1014' },
  items: [],
  invoices: [],
  indicator: 'P',
  profileId: '1',
};
const toolsOf = (over = {}) => {
  const calls = [];
  const tools = {
    pcSigner: async () => ({ tool: true, token_present: true }),
    fileToSign: async (request) => {
      calls.push(['fileToSign', request]);
      return { success: true, jsonText: '{\n  "a": 1\n}', senderId: 'CCCPL1998' };
    },
    sign: async (text, about) => {
      calls.push(['sign', text, about]);
      return { success: true, signature_b64: SIGNATURE, signer_cn: 'RAJEEV SHARMA' };
    },
    ...over,
  };
  return { tools, calls };
};

test('with EagleView Signer on the PC the file is signed there and no PIN goes to the server', async () => {
  const { tools, calls } = toolsOf();
  const answer = await withSignature(REQUEST, { pin: '', name: 'Shipping Bill EXP/DEL/26/1014' }, tools);
  assert.deepEqual(answer.request.signed, {
    jsonText: '{\n  "a": 1\n}',
    signature: { success: true, signature_b64: SIGNATURE, signer_cn: 'RAJEEV SHARMA' },
  });
  assert.equal('pin' in answer.request, false);
  assert.equal(answer.request.profileId, '1');
  assert.deepEqual(calls[0], ['fileToSign', REQUEST]);
  assert.deepEqual(calls[1], [
    'sign',
    '{\n  "a": 1\n}',
    { pin: '', name: 'Shipping Bill EXP/DEL/26/1014', purpose: 'ICEGATE filing (Shipping Bill)' },
  ]);
});

test('without the tool the request goes as it always did, with the PIN for the server signer', async () => {
  const { tools, calls } = toolsOf({ pcSigner: async () => null });
  const answer = await withSignature(REQUEST, { pin: '123456' }, tools);
  assert.deepEqual(answer, { request: { ...REQUEST, pin: '123456' } });
  assert.equal(calls.length, 0);
  // no tool and no PIN: the server would send the file unsigned - it is not sent at all
  const none = await withSignature(REQUEST, { pin: '' }, tools);
  assert.match(
    none.stopped,
    /^Nothing was sent to ICEGATE: EagleView Signer is not running on this PC and no token PIN was typed/,
  );
  assert.equal(none.request, undefined);
});

test('the file for "Download signed file" is asked for as such', async () => {
  const { tools, calls } = toolsOf();
  const answer = await withSignature(REQUEST, { forCheck: true }, tools);
  assert.deepEqual(calls[0], ['fileToSign', { ...REQUEST, forCheck: true }]);
  assert.equal(calls[1][2].purpose, 'Signed file for checking - not sent to ICEGATE');
  assert.equal(answer.request.forCheck, undefined);
  assert.ok(answer.request.signed);
});

test("the server's refusal and a signing that did not happen stop the filing", async () => {
  const filed = { success: false, filed: true, error: 'This job already has SB No 1234567 - it was filed.' };
  const refused = await withSignature(REQUEST, {}, toolsOf({ fileToSign: async () => filed }).tools);
  assert.deepEqual(refused, { refused: filed });
  const empty = await withSignature(REQUEST, {}, toolsOf({ fileToSign: async () => ({ success: true }) }).tools);
  assert.deepEqual(empty, { refused: { success: false, error: 'The file to sign could not be made' } });

  const cancelled = Object.assign(new Error('Signing cancelled at the DSC signer.'), { cancelled: true });
  const stopped = await withSignature(
    REQUEST,
    {},
    toolsOf({
      sign: async () => {
        throw cancelled;
      },
    }).tools,
  );
  assert.deepEqual(stopped, { stopped: 'Nothing was sent to ICEGATE: signing was cancelled at EagleView Signer' });
  const wrongPin = await withSignature(
    REQUEST,
    { forCheck: true },
    toolsOf({
      sign: async () => {
        throw new Error('Wrong PIN');
      },
    }).tools,
  );
  assert.deepEqual(wrongPin, { stopped: 'The file was not signed: Wrong PIN' });
});
