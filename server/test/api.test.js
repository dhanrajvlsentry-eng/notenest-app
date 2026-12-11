import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../app.js';

describe('NoteNest REST API (Step 1)', () => {
  let server;
  let baseUrl;
  let tmpDir;

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'notenest-test-'));
    const dataFile = path.join(tmpDir, 'notes.json');
    const { app } = createApp({ dataFile });
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    if (tmpDir && fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('POST /notes without title returns 400 with JSON error and does not crash', async () => {
    const res = await fetch(`${baseUrl}/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'No title here' }),
    });
    assert.equal(res.status, 400);
    const data = await res.json();
    assert.ok(typeof data.error === 'string' && data.error.length > 0);
  });

  it('POST /notes with blank whitespace title returns 400', async () => {
    const res = await fetch(`${baseUrl}/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: '   ' }),
    });
    assert.equal(res.status, 400);
    const data = await res.json();
    assert.ok(typeof data.error === 'string');
  });

  it('POST /notes with malformed JSON returns 400 without crashing', async () => {
    const res = await fetch(`${baseUrl}/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{ invalid json',
    });
    assert.equal(res.status, 400);
    const data = await res.json();
    assert.ok(typeof data.error === 'string');
  });

  it('POST /notes creates a note with strict schema defaults', async () => {
    const res = await fetch(`${baseUrl}/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'First Note' }),
    });
    assert.equal(res.status, 201);
    const note = await res.json();
    assert.ok(typeof note.id === 'string' && note.id.length > 0);
    assert.equal(note.title, 'First Note');
    assert.equal(note.content, '');
    assert.deepEqual(note.tags, []);
    assert.equal(note.colour, '#ffffff');
    assert.equal(note.pinned, false);
    assert.ok(!Number.isNaN(Date.parse(note.createdAt)));
  });

  it('GET /notes returns notes sorted by pinned first, then createdAt descending', async () => {
    await new Promise((r) => setTimeout(r, 15));
    const res2 = await fetch(`${baseUrl}/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Second Unpinned Note',
        content: 'Newest unpinned',
        tags: ['work', 'urgent'],
        colour: '#fef3c7',
      }),
    });
    const note2 = await res2.json();

    await new Promise((r) => setTimeout(r, 15));
    const res3 = await fetch(`${baseUrl}/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Pinned Note',
        pinned: true,
        colour: '#dbeafe',
      }),
    });
    const note3 = await res3.json();

    const listRes = await fetch(`${baseUrl}/notes`);
    assert.equal(listRes.status, 200);
    const notes = await listRes.json();
    assert.equal(notes.length, 3);
    assert.equal(notes[0].id, note3.id);
    assert.equal(notes[1].id, note2.id);
    assert.equal(notes[2].title, 'First Note');
  });

  it('PUT /notes/:id with non-existent ID returns 404', async () => {
    const res = await fetch(`${baseUrl}/notes/non-existent-id-999`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Updated' }),
    });
    assert.equal(res.status, 404);
    const data = await res.json();
    assert.ok(typeof data.error === 'string');
  });

  it('PUT /notes/:id rejects empty title with 400 and updates valid fields', async () => {
    const listRes = await fetch(`${baseUrl}/notes`);
    const notes = await listRes.json();
    const target = notes[1];

    const badRes = await fetch(`${baseUrl}/notes/${target.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: '' }),
    });
    assert.equal(badRes.status, 400);

    const goodRes = await fetch(`${baseUrl}/notes/${target.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Updated Title', pinned: true }),
    });
    assert.equal(goodRes.status, 200);
    const updated = await goodRes.json();
    assert.equal(updated.id, target.id);
    assert.equal(updated.createdAt, target.createdAt);
    assert.equal(updated.title, 'Updated Title');
    assert.equal(updated.pinned, true);
  });

  it('DELETE /notes/:id returns 200 first time and 404 second time without crashing', async () => {
    const createRes = await fetch(`${baseUrl}/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'To Delete' }),
    });
    const created = await createRes.json();

    const del1 = await fetch(`${baseUrl}/notes/${created.id}`, {
      method: 'DELETE',
    });
    assert.equal(del1.status, 200);

    const del2 = await fetch(`${baseUrl}/notes/${created.id}`, {
      method: 'DELETE',
    });
    assert.equal(del2.status, 404);
    const data = await del2.json();
    assert.ok(typeof data.error === 'string');

    // Confirm server is still healthy
    const health = await fetch(`${baseUrl}/health`);
    assert.equal(health.status, 200);
  });

  it('SSE /events broadcasts created, updated, and deleted events in real time', async () => {
    const controller = new AbortController();
    const sseRes = await fetch(`${baseUrl}/events`, {
      signal: controller.signal,
    });
    assert.equal(sseRes.status, 200);
    assert.match(sseRes.headers.get('content-type'), /text\/event-stream/);

    const reader = sseRes.body.getReader();
    const decoder = new TextDecoder();
    const receivedEvents = [];

    const readLoop = (async () => {
      let buffer = '';
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split('\n\n');
          buffer = frames.pop() || '';
          for (const frame of frames) {
            const dataLine = frame
              .split('\n')
              .find((line) => line.startsWith('data: '));
            if (dataLine) {
              receivedEvents.push(JSON.parse(dataLine.slice(6)));
            }
          }
        }
      } catch {
        // Expected when aborting stream at end of test
      }
    })();

    // Give stream a brief moment to register
    await new Promise((r) => setTimeout(r, 40));

    const createRes = await fetch(`${baseUrl}/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Realtime Sync Note' }),
    });
    const created = await createRes.json();

    await fetch(`${baseUrl}/notes/${created.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pinned: true }),
    });

    await fetch(`${baseUrl}/notes/${created.id}`, {
      method: 'DELETE',
    });

    // Wait briefly for all 3 SSE frames to arrive
    for (let i = 0; i < 20 && receivedEvents.length < 3; i += 1) {
      await new Promise((r) => setTimeout(r, 25));
    }

    controller.abort();
    await readLoop;

    assert.equal(receivedEvents.length, 3);
    assert.equal(receivedEvents[0].type, 'created');
    assert.equal(receivedEvents[0].note.id, created.id);
    assert.equal(receivedEvents[1].type, 'updated');
    assert.equal(receivedEvents[1].note.pinned, true);
    assert.equal(receivedEvents[2].type, 'deleted');
    assert.equal(receivedEvents[2].id, created.id);
  });

  it('serves static frontend and SPA fallback when clientDistDir exists', async () => {
    const distDir = fs.mkdtempSync(path.join(os.tmpdir(), 'notenest-dist-'));
    fs.writeFileSync(
      path.join(distDir, 'index.html'),
      '<!doctype html><html><body><div id="root">NoteNest</div></body></html>',
      'utf8'
    );

    const staticDataFile = path.join(distDir, 'notes.json');
    const { app } = createApp({ dataFile: staticDataFile, clientDistDir: distDir });
    const staticServer = http.createServer(app);
    await new Promise((resolve) => staticServer.listen(0, '127.0.0.1', resolve));
    const staticUrl = `http://127.0.0.1:${staticServer.address().port}`;

    try {
      const rootRes = await fetch(`${staticUrl}/`);
      assert.equal(rootRes.status, 200);
      assert.match(rootRes.headers.get('content-type'), /text\/html/);
      const html = await rootRes.text();
      assert.match(html, /<div id="root">NoteNest<\/div>/);

      const spaRes = await fetch(`${staticUrl}/some/client/route`);
      assert.equal(spaRes.status, 200);
      assert.match(await spaRes.text(), /<div id="root">NoteNest<\/div>/);

      const apiRes = await fetch(`${staticUrl}/notes`);
      assert.equal(apiRes.status, 200);
      assert.deepEqual(await apiRes.json(), []);
    } finally {
      await new Promise((resolve) => staticServer.close(resolve));
      fs.rmSync(distDir, { recursive: true, force: true });
    }
  });
});
