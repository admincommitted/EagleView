import { SLOW_MS } from './dayStats.js';

const ROWS_SHOWN = 15;
const BAR_WIDTH = 40;
const SERVER_ERROR = 500;
const NOTHING = '  none';

const count = (number) => number.toLocaleString('en-IN');
const seconds = (milliseconds) => `${(milliseconds / 1000).toFixed(2)} s`;
const twoDigits = (number) => String(number).padStart(2, '0');

const section = (title, lines) => ['', title, '-'.repeat(title.length), ...(lines.length ? lines : [NOTHING])];
const row = (cells, text) => `  ${cells.map((cell) => String(cell).padStart(9)).join('')}   ${text}`;

const averageOf = ({ totalMs, calls }) => totalMs / calls;

const routeTable = (routes) =>
  routes.length
    ? [
        row(['Average', 'Longest', 'Calls', 'Slow'], 'API'),
        ...routes.map((route) =>
          row([seconds(averageOf(route)), seconds(route.maxMs), count(route.calls), count(route.slow)], route.name),
        ),
      ]
    : [];

function overview(stats) {
  const busiest = Math.max(...stats.hours);
  const hour = stats.hours.indexOf(busiest);
  const failures = Object.values(stats.failures);
  const total = (list) => count(list.reduce((sum, failure) => sum + failure.count, 0));
  return [
    ['Requests', count(stats.requests)],
    ['Users', count(stats.userIds.length)],
    ['Average time', stats.requests ? seconds(stats.totalMs / stats.requests) : '-'],
    [`Slow (over ${SLOW_MS / 1000} s)`, count(stats.slow)],
    ['Server errors', total(failures.filter(({ status }) => status >= SERVER_ERROR))],
    ['Refused calls', total(failures.filter(({ status }) => status < SERVER_ERROR))],
    ['User did not wait', count(stats.cancelled)],
    ['Busiest hour', busiest ? `${twoDigits(hour)}:00 - ${twoDigits(hour + 1)}:00 (${count(busiest)} requests)` : '-'],
    ['Most memory', `${count(stats.peakMemoryMb)} MB`],
    ['Server starts', count(stats.starts.length)],
  ].map(([name, value]) => `  ${name.padEnd(20)}${value}`);
}

const failureLines = (failures) =>
  failures
    .sort((first, second) => second.count - first.count)
    .slice(0, ROWS_SHOWN)
    .map(
      ({ status, route, count: times, lastTime, text }) =>
        `  ${status}  ${count(times)} times, last ${lastTime}   ${route}${text ? `\n         ${text}` : ''}`,
    );

function hourLines(hours) {
  const busiest = Math.max(...hours);
  return hours.flatMap((requests, hour) =>
    requests
      ? [
          `  ${twoDigits(hour)}:00 ${count(requests).padStart(8)}  ${'#'.repeat(Math.ceil((requests / busiest) * BAR_WIDTH))}`,
        ]
      : [],
  );
}

/** The text of the day's log file. */
export function dayReport(stats, writtenAt) {
  const routes = Object.entries(stats.routes).map(([name, figures]) => ({ name, ...figures }));
  const slowRoutes = routes
    .filter(({ slow }) => slow > 0)
    .sort((first, second) => averageOf(second) - averageOf(first));
  const busyRoutes = [...routes].sort((first, second) => second.calls - first.calls);
  const failures = Object.values(stats.failures);
  return [
    `EAGLEVIEW DAILY LOG   ${stats.day}   (written ${writtenAt})`,
    ...section('OVERVIEW', overview(stats)),
    ...section('SLOW APIS (slowest average first)', routeTable(slowRoutes.slice(0, ROWS_SHOWN))),
    ...section(
      'SLOWEST SINGLE CALLS',
      stats.slowest.map(({ time, route, milliseconds, status }) => row([time, seconds(milliseconds), status], route)),
    ),
    ...section('SERVER ERRORS', failureLines(failures.filter(({ status }) => status >= SERVER_ERROR))),
    ...section(
      'REFUSED CALLS (login, rights, wrong data)',
      failureLines(failures.filter(({ status }) => status < SERVER_ERROR)),
    ),
    ...section('MOST USED APIS', routeTable(busyRoutes.slice(0, ROWS_SHOWN))),
    ...section('REQUESTS PER HOUR', hourLines(stats.hours)),
    ...section(
      'SERVER STARTS',
      stats.starts.map(({ time, took }) => `  ${time}   ready in ${took}`),
    ),
    '',
  ].join('\n');
}
