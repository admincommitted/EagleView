// Answers leave the server gzip-compressed when the browser accepts it. A small app with the server's own compression
// step listens on a spare local port; no database is needed.
//   node --test tests/compression.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';
import express from 'express';
import { compressAnswers } from '../src/middlewares/compression.middleware.js';

const FIELD_APP_DIR = path.resolve(import.meta.dirname, '..', 'field-app-src');
const STATES = Array.from({ length: 500 }, (unused, index) => ({
  id: index + 1,
  stateName: `STATE ${index + 1}`,
  taxCode: '07',
}));
const PACKED_LIST = zlib.gzipSync(JSON.stringify(STATES));

function smallApp() {
  const app = express();
  app.use(compressAnswers);
  app.get('/api/states', (req, res) => res.json(STATES));
  app.get('/api/one', (req, res) => res.json({ success: true }));
  // the party list is compressed once and kept; it must not be compressed a second time
  app.get('/api/parties', (req, res) =>
    res.set('Content-Type', 'application/json').set('Content-Encoding', 'gzip').send(PACKED_LIST),
  );
  app.get('/api/live', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.write('data: first\n\n');
    setTimeout(() => res.end('data: last\n\n'), 300);
  });
  app.use('/field-app', express.static(FIELD_APP_DIR));
  return app;
}

const get = (port, url, encoding, onFirstData) =>
  new Promise((resolve, reject) => {
    http
      .get({ host: '127.0.0.1', port, path: url, headers: { 'Accept-Encoding': encoding } }, (res) => {
        const chunks = [];
        res.on('data', (chunk) => {
          if (!chunks.length && onFirstData) onFirstData();
          chunks.push(chunk);
        });
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
      })
      .on('error', reject);
  });

test('text answers are gzip-compressed for a browser that accepts it', async (t) => {
  const server = http.createServer(smallApp());
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const { port } = server.address();
  const listSize = Buffer.byteLength(JSON.stringify(STATES));

  await t.test('a master list', async () => {
    const packed = await get(port, '/api/states', 'gzip, deflate');
    assert.equal(packed.headers['content-encoding'], 'gzip');
    assert.ok(packed.body.length < listSize / 4, `${packed.body.length} of ${listSize} bytes`);
    assert.deepEqual(JSON.parse(zlib.gunzipSync(packed.body)), STATES);
  });

  await t.test('a client that does not ask for gzip gets the list as it is', async () => {
    const plain = await get(port, '/api/states', 'identity');
    assert.equal(plain.headers['content-encoding'], undefined);
    assert.equal(plain.body.length, listSize);
  });

  await t.test('a file of the app', async () => {
    const page = fs.readFileSync(path.join(FIELD_APP_DIR, 'index.html'));
    const packed = await get(port, '/field-app/index.html', 'gzip');
    assert.equal(packed.headers['content-encoding'], 'gzip');
    assert.ok(packed.body.length < page.length / 2);
    assert.ok(zlib.gunzipSync(packed.body).equals(page));
  });

  await t.test('a small answer is left alone', async () => {
    const small = await get(port, '/api/one', 'gzip');
    assert.equal(small.headers['content-encoding'], undefined);
    assert.deepEqual(JSON.parse(small.body), { success: true });
  });

  await t.test('the party list, compressed already, is not compressed twice', async () => {
    const parties = await get(port, '/api/parties', 'gzip');
    assert.equal(parties.headers['content-encoding'], 'gzip');
    assert.ok(parties.body.equals(PACKED_LIST));
  });

  await t.test('a live stream arrives line by line, not held back', async () => {
    const started = Date.now();
    let firstLineAfterMs = null;
    const live = await get(port, '/api/live', 'gzip', () => (firstLineAfterMs = Date.now() - started));
    assert.equal(live.headers['content-encoding'], undefined);
    assert.equal(live.body.toString(), 'data: first\n\ndata: last\n\n');
    assert.ok(firstLineAfterMs < 250, `first line after ${firstLineAfterMs} ms`);
  });
});
