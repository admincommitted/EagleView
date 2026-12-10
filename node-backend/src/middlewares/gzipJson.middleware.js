// JSON answers of the API are sent gzip-compressed when the browser accepts it (every browser does) - a job with its
// items, the job list and the masters are 5-10x smaller on the network. Small answers (under 2 KB) are sent as they
// are. The compression runs off the main thread (zlib's async gzip), so other calls are not held up meanwhile.
import zlib from 'node:zlib';

const GZIP_ACCEPTED = /\bgzip\b/;
const MIN_BYTES = 2048;
const GZIP_OPTIONS = { level: 6 };

export function gzipJson(req, res, next) {
  if (!GZIP_ACCEPTED.test(String(req.headers['accept-encoding'] || ''))) return next();
  const sendJson = res.json.bind(res);
  res.json = (body) => {
    const text = JSON.stringify(body);
    if (text === undefined || text.length < MIN_BYTES || res.getHeader('Content-Encoding')) return sendJson(body);
    zlib.gzip(text, GZIP_OPTIONS, (error, zipped) => {
      if (res.headersSent) return;
      if (error) {
        sendJson(body);
        return;
      }
      res.set('Content-Type', 'application/json; charset=utf-8');
      res.set('Content-Encoding', 'gzip');
      res.append('Vary', 'Accept-Encoding');
      res.send(zipped);
    });
    return res;
  };
  next();
}
