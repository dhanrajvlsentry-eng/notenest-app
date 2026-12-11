import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 4099;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'notenest-live-'));
const dataFile = path.join(tmpDir, 'notes.json');

const serverProc = spawn(process.execPath, ['index.js'], {
  cwd: __dirname,
  env: {
    ...process.env,
    PORT: String(PORT),
    DATA_FILE: dataFile,
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});

async function waitForHealth() {
  for (let i = 0; i < 40; i += 1) {
    try {
      const res = await fetch(`${BASE_URL}/health`);
      if (res.ok) return;
    } catch {
      // Server still starting
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('Timed out waiting for NoteNest server to start.');
}

try {
  await waitForHealth();

  // 1. POST /notes without title -> 400
  const missingTitleRes = await fetch(`${BASE_URL}/notes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content: 'Missing title' }),
  });
  assert.equal(missingTitleRes.status, 400);
  const missingTitleJson = await missingTitleRes.json();
  assert.ok(missingTitleJson.error);
  console.log('PASS: POST /notes without title -> 400');

  // 2. POST /notes valid -> 201 + strict schema
  const createRes = await fetch(`${BASE_URL}/notes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'Live Verification Note',
      content: '# Hello\n- Item 1',
      tags: ['verify', 'api'],
      colour: '#dbeafe',
      pinned: false,
    }),
  });
  assert.equal(createRes.status, 201);
  const created = await createRes.json();
  assert.ok(created.id);
  assert.ok(!Number.isNaN(Date.parse(created.createdAt)));
  console.log('PASS: POST /notes valid -> 201');

  // 3. PUT /notes/:id with non-existent ID -> 404
  const badPutRes = await fetch(`${BASE_URL}/notes/does-not-exist`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Should Fail' }),
  });
  assert.equal(badPutRes.status, 404);
  console.log('PASS: PUT /notes/:id non-existent -> 404');

  // 4. PUT /notes/:id with valid ID -> 200
  const goodPutRes = await fetch(`${BASE_URL}/notes/${created.id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pinned: true }),
  });
  assert.equal(goodPutRes.status, 200);
  const updated = await goodPutRes.json();
  assert.equal(updated.pinned, true);
  console.log('PASS: PUT /notes/:id valid -> 200');

  // 5. GET /notes -> returns sorted notes
  const listRes = await fetch(`${BASE_URL}/notes`);
  assert.equal(listRes.status, 200);
  const list = await listRes.json();
  assert.equal(list.length, 1);
  assert.equal(list[0].id, created.id);
  console.log('PASS: GET /notes -> 200');

  // 6. DELETE /notes/:id twice -> 200 then 404
  const del1 = await fetch(`${BASE_URL}/notes/${created.id}`, {
    method: 'DELETE',
  });
  assert.equal(del1.status, 200);
  const del2 = await fetch(`${BASE_URL}/notes/${created.id}`, {
    method: 'DELETE',
  });
  assert.equal(del2.status, 404);
  console.log('PASS: DELETE /notes/:id twice -> 200 then 404');

  // 7. Server remains healthy
  const healthRes = await fetch(`${BASE_URL}/health`);
  assert.equal(healthRes.status, 200);
  console.log('PASS: Live server health check -> 200');

  // 8. Built React UI & two-tab SSE Live Sync on single production server
  const uiRes = await fetch(`${BASE_URL}/`);
  assert.equal(uiRes.status, 200);
  assert.match(uiRes.headers.get('content-type'), /text\/html/);
  const uiHtml = await uiRes.text();
  assert.match(uiHtml, /<div id="root">/);
  console.log('PASS: Production GET / serves built React index.html');

  const spaRes = await fetch(`${BASE_URL}/app/route`);
  assert.equal(spaRes.status, 200);
  assert.match(await spaRes.text(), /<div id="root">/);
  console.log('PASS: SPA catch-all route serves index.html');

  // Simulate two open browser tabs subscribed to /events on the production server
  const tab1Ctrl = new AbortController();
  const tab2Ctrl = new AbortController();
  const [tab1Res, tab2Res] = await Promise.all([
    fetch(`${BASE_URL}/events`, { signal: tab1Ctrl.signal }),
    fetch(`${BASE_URL}/events`, { signal: tab2Ctrl.signal }),
  ]);
  assert.equal(tab1Res.status, 200);
  assert.equal(tab2Res.status, 200);

  const readFirstEvent = async (res) => {
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    while (true) {
      const { value, done } = await reader.read();
      if (done) return null;
      buffer += decoder.decode(value, { stream: true });
      const frames = buffer.split('\n\n');
      buffer = frames.pop() || '';
      for (const frame of frames) {
        const dataLine = frame
          .split('\n')
          .find((line) => line.startsWith('data: '));
        if (dataLine) return JSON.parse(dataLine.slice(6));
      }
    }
  };

  const tab1Promise = readFirstEvent(tab1Res);
  const tab2Promise = readFirstEvent(tab2Res);
  await new Promise((r) => setTimeout(r, 40));

  const syncCreate = await fetch(`${BASE_URL}/notes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Production Live Sync Check' }),
  });
  assert.equal(syncCreate.status, 201);
  const syncNote = await syncCreate.json();

  const [ev1, ev2] = await Promise.all([tab1Promise, tab2Promise]);
  assert.equal(ev1.type, 'created');
  assert.equal(ev1.note.id, syncNote.id);
  assert.equal(ev2.type, 'created');
  assert.equal(ev2.note.id, syncNote.id);

  tab1Ctrl.abort();
  tab2Ctrl.abort();
  console.log('PASS: Two-tab Live Sync SSE broadcast verified on production server');
} finally {
  serverProc.kill();
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
