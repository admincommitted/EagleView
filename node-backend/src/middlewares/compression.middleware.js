import compression from 'compression';

// a live stream (the WhatsApp link screen) has to reach the browser line by line, so it is never held back for gzip
const isLiveStream = (res) => String(res.getHeader('Content-Type') || '').includes('text/event-stream');

/**
 * Answers go out gzip-compressed when the browser accepts it: the master lists and the app's own script and style
 * files are text, and travel at a fraction of their size. Small answers (under 1 KB), pictures, PDFs and anything
 * already compressed (the party list) are left as they are.
 */
export const compressAnswers = compression({
  filter: (req, res) => !isLiveStream(res) && compression.filter(req, res),
});
