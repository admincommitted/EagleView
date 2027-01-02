// A filing file signed on the operator's own PC.
//
// The DSC token is plugged into the PC of the person who files, not into the server. So for Confirm Submit the server
// makes the Shipping Bill from the saved job and gives its text to the screen; EagleView Signer on that PC signs the
// text (it asks the PIN in its own window, so the PIN reaches neither the page nor the server) and the screen brings
// the text back with the signature.
//
// What comes back is checked against the file made afresh from the saved job: only a text that is, part for part,
// what the server itself would send now is sent. A text that was changed on the way, or a job that was saved again
// in the meantime, is refused. Nothing here reads the database or calls ICEGATE.

const CONTROL_NUMBER = 'sequenceOrControlNumber';
const MAX_CONTROL_NUMBER = 9999999;
const SHORTEST_SIGNATURE = 100;
const BASE64_TEXT = /^[A-Za-z0-9+/=\s]+$/;
const SIGN_AGAIN = ' - press the button again: the file is then made and signed as the job is now';

/** An Error that carries the status of its answer: 400 the request is wrong, 409 the job has moved on. */
function refusal(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

/**
 * The signature in the names the filing code uses, from the answer of /sign-json (EagleView Signer on a PC, or the
 * Local Signer of the server - both answer in the same way).
 */
export function signatureFromSigner(answer) {
  const given = answer || {};
  return {
    signatureB64: given.signature_b64 || '',
    signerCn: given.signer_cn || '',
    certificateB64: given.certificate_b64 || '',
    signerVersion: String(given.signer_version || '1'),
  };
}

const isPlainObject = (value) => !!value && typeof value === 'object' && !Array.isArray(value);
const sameText = (one, other) => JSON.stringify(one) === JSON.stringify(other);
const namesOf = (...objects) => [...new Set(objects.flatMap((object) => Object.keys(object)))];

/** The control number counts up with every file that is made, so it is the one thing that may differ. */
function headerDifference(signedHeader, builtHeader) {
  if (!isPlainObject(signedHeader) || !isPlainObject(builtHeader)) return 'headerField';
  const different = namesOf(signedHeader, builtHeader).filter(
    (name) => name !== CONTROL_NUMBER && !sameText(signedHeader[name], builtHeader[name]),
  );
  if (different.length) return 'headerField: ' + different.join(', ');
  const controlNumber = signedHeader[CONTROL_NUMBER];
  const isControlNumber = Number.isInteger(controlNumber) && controlNumber >= 1 && controlNumber <= MAX_CONTROL_NUMBER;
  return CONTROL_NUMBER in builtHeader && !isControlNumber ? 'headerField: ' + CONTROL_NUMBER : '';
}

/**
 * Where the signed file differs from the file built from the saved job now ('' when it is the same file). The parts
 * are named as they stand in the file (supportingDocs, itemModel ...), so the operator sees what was changed.
 */
export function differenceFromBuilt(signedJson, builtJson) {
  if (!isPlainObject(signedJson) || !isPlainObject(builtJson)) return 'the whole file';
  const header = headerDifference(signedJson.headerField, builtJson.headerField);
  if (header) return header;
  const otherParts = namesOf(signedJson, builtJson).filter(
    (name) => name !== 'headerField' && name !== 'master' && !sameText(signedJson[name], builtJson[name]),
  );
  if (otherParts.length) return otherParts.join(', ');
  const signedMaster = signedJson.master;
  const builtMaster = builtJson.master;
  if (!isPlainObject(signedMaster) || !isPlainObject(builtMaster))
    return sameText(signedMaster, builtMaster) ? '' : 'master';
  return namesOf(signedMaster, builtMaster)
    .filter((name) => !sameText(signedMaster[name], builtMaster[name]))
    .join(', ');
}

/**
 * Checks a file that was signed on the operator's PC and gives it back ready to be sent.
 *   signed     { jsonText, signature } - the text the server gave out, and the answer of /sign-json for that text
 *   builtJson  the same file built from the saved job just now
 * Gives { json, jsonText, signature }; throws an Error with .statusCode and a message for the operator otherwise.
 */
export function fileSignedOnPc(signed, builtJson) {
  const jsonText = signed && typeof signed.jsonText === 'string' ? signed.jsonText : '';
  const answer = signed && signed.signature;
  if (!jsonText || !isPlainObject(answer))
    throw refusal(400, 'The signed file or its signature did not arrive' + SIGN_AGAIN);

  let json;
  try {
    json = JSON.parse(jsonText);
  } catch {
    throw refusal(400, 'The signed file could not be read' + SIGN_AGAIN);
  }
  // the text must be the file letter for letter as this server writes it, so nothing can be tucked in between
  if (!isPlainObject(json) || JSON.stringify(json, null, 2) !== jsonText) {
    throw refusal(400, 'The signed file is not written the way EagleView writes it' + SIGN_AGAIN);
  }
  const difference = differenceFromBuilt(json, builtJson);
  if (difference) {
    throw refusal(409, `The job is no longer what was signed (it differs in: ${difference})` + SIGN_AGAIN);
  }

  const signature = signatureFromSigner(answer);
  if (signature.signatureB64.length < SHORTEST_SIGNATURE || !BASE64_TEXT.test(signature.signatureB64)) {
    throw refusal(400, 'The signer gave no signature' + SIGN_AGAIN);
  }
  // the signer says which text it signed: it must be this file and no other
  const signedText = answer.signed_content_b64;
  if (signedText && Buffer.from(String(signedText), 'base64').toString('utf8') !== jsonText) {
    throw refusal(400, 'The signature was made for another text than this file' + SIGN_AGAIN);
  }
  return { json, jsonText, signature };
}
