// Where the Shipping Bill is signed for Confirm Submit and for "Download signed file".
//
// The DSC token is in the PC of the person who files. When EagleView Signer runs on this PC, the file is signed
// here: the server makes the file from the saved job and gives its text, the tool signs the text (and asks the PIN
// in its own window), and the text goes back with the signature - the server checks that it is still the file of the
// saved job and sends it. When the tool does not run, the server's own signer signs, with the PIN typed in the
// submit window, as it always did.

const NOT_MADE = 'The file to sign could not be made';
const NO_SIGNER =
  'EagleView Signer is not running on this PC and no token PIN was typed. Start EagleView Signer (with the DSC token plugged in) and try again.';
// said when nothing was signed: for Confirm Submit that means nothing went to ICEGATE
const notSigned = (forCheck, reason) =>
  forCheck ? `The file was not signed: ${reason}` : `Nothing was sent to ICEGATE: ${reason}`;

/**
 * Gets the request of an SB call (sbRequestOf) ready to go out, with its signature.
 *   about  { pin, forCheck, name } - the PIN typed in the submit window (may be empty when the tool signs),
 *          forCheck for the file that is only downloaded, name = what the tool shows in its PIN window
 *   tools  { pcSigner(), fileToSign(request), sign(text, { pin, name, purpose }) } - EagleView Signer on this PC
 *          (its status, or null when it does not run), the server's /sb-to-sign, the tool's signing
 * Gives one of
 *   { request }  send this: it carries `signed` (text + signature) when the tool signed, the PIN for the server's
 *                signer otherwise
 *   { refused }  the server's answer when it did not make the file (job already filed, checks failed ...) - the
 *                same answers a refused submit gives, to be shown the same way
 *   { stopped }  a message: nothing was signed, so nothing goes out (cancelled at the tool, wrong PIN, no signer)
 */
export async function withSignature(request, { pin, forCheck = false, name = 'Shipping Bill' } = {}, tools) {
  const tool = await tools.pcSigner();
  if (!tool) {
    // without a PIN the server would send the file unsigned
    return pin ? { request: { ...request, pin } } : { stopped: notSigned(forCheck, NO_SIGNER) };
  }
  const made = await tools.fileToSign(forCheck ? { ...request, forCheck: true } : request);
  if (!made || !made.success || !made.jsonText)
    return { refused: made && made.success === false ? made : { success: false, error: NOT_MADE } };
  try {
    const purpose = forCheck ? 'Signed file for checking - not sent to ICEGATE' : 'ICEGATE filing (Shipping Bill)';
    const signature = await tools.sign(made.jsonText, { pin, name, purpose });
    return { request: { ...request, signed: { jsonText: made.jsonText, signature } } };
  } catch (error) {
    const reason =
      error && error.cancelled
        ? 'signing was cancelled at EagleView Signer'
        : (error && error.message) || 'EagleView Signer did not sign the file';
    return { stopped: notSigned(forCheck, reason) };
  }
}
