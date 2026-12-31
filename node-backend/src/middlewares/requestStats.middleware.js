import { noteRequest } from '../utils/daily-log/dayStats.js';
import { routeOf } from '../utils/daily-log/routeName.js';

// a live stream stays open for as long as the screen is open: its time says nothing about speed
const isLiveStream = (res) => String(res.getHeader('Content-Type') || '').includes('text/event-stream');

/** Notes every API call for the daily log: route, time taken, status. Nothing of what was sent or answered is kept. */
export function countRequests(req, res, next) {
  const startedAt = performance.now();
  res.once('close', () => {
    if (req.method === 'OPTIONS' || isLiveStream(res)) return;
    noteRequest({
      route: res.locals.route || routeOf(req),
      milliseconds: Math.round(performance.now() - startedAt),
      status: res.statusCode,
      isCancelled: !res.writableFinished,
      userId: req.user?.id,
      errorText: res.locals.errorText,
    });
  });
  next();
}
