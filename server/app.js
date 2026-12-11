import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { NoteStore } from './store.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_CLIENT_DIST = path.resolve(__dirname, '../client/dist');
const HEX_COLOUR_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

/**
 * Normalizes and validates tags input into a deduplicated array of trimmed non-empty strings.
 */
function normalizeTags(tags) {
  if (tags === undefined) return [];
  if (!Array.isArray(tags)) {
    return null;
  }
  const seen = new Set();
  const result = [];
  for (const tag of tags) {
    if (typeof tag !== 'string') return null;
    const trimmed = tag.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      result.push(trimmed);
    }
  }
  return result;
}

/**
 * Validates that a title is a non-empty string after trimming.
 */
function validateTitle(title) {
  if (typeof title !== 'string' || title.trim().length === 0) {
    return null;
  }
  return title.trim();
}

/**
 * Normalizes colour to a valid hex code, falling back to #ffffff when omitted.
 */
function normalizeColour(colour) {
  if (colour === undefined || colour === null || colour === '') {
    return '#ffffff';
  }
  if (typeof colour !== 'string' || !HEX_COLOUR_RE.test(colour.trim())) {
    return null;
  }
  return colour.trim().toLowerCase();
}

/**
 * Creates the Express application wired to a NoteStore and optional event broadcaster.
 */
export function createApp({
  dataFile = path.join(__dirname, 'notes.json'),
  clientDistDir = DEFAULT_CLIENT_DIST,
  onNoteChange = () => {},
} = {}) {
  const app = express();
  const store = new NoteStore(dataFile);
  const sseClients = new Set();

  function broadcastChange(payload) {
    const serialized = `event: notes:changed\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const clientRes of sseClients) {
      clientRes.write(serialized);
    }
    onNoteChange(payload);
  }

  app.use(cors({ origin: '*' }));
  app.use(express.json({ limit: '1mb' }));

  // Handle malformed JSON payloads gracefully without crashing
  app.use((err, _req, res, next) => {
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
      return res.status(400).json({ error: 'Invalid JSON request body.' });
    }
    return next(err);
  });

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', subscribers: sseClients.size });
  });

  app.get('/events', (req, res) => {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write(': connected\n\n');
    sseClients.add(res);

    const heartbeat = setInterval(() => {
      res.write(': ping\n\n');
    }, 25000);
    heartbeat.unref?.();

    req.on('close', () => {
      clearInterval(heartbeat);
      sseClients.delete(res);
    });
  });

  app.get('/notes', (_req, res) => {
    res.json(store.getAllSorted());
  });

  app.post('/notes', (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const title = validateTitle(body.title);
    if (!title) {
      return res.status(400).json({
        error: 'Title is required and must be a non-empty string.',
      });
    }

    const content = body.content === undefined ? '' : body.content;
    if (typeof content !== 'string') {
      return res.status(400).json({ error: 'Content must be a string.' });
    }

    const tags = normalizeTags(body.tags);
    if (tags === null) {
      return res.status(400).json({ error: 'Tags must be an array of strings.' });
    }

    const colour = normalizeColour(body.colour);
    if (colour === null) {
      return res.status(400).json({ error: 'Colour must be a valid hex code (e.g. #ffffff).' });
    }

    if (body.pinned !== undefined && typeof body.pinned !== 'boolean') {
      return res.status(400).json({ error: 'Pinned must be a boolean.' });
    }

    const newNote = {
      id: crypto.randomUUID(),
      title,
      content,
      tags,
      colour,
      pinned: Boolean(body.pinned),
      createdAt: new Date().toISOString(),
    };

    const created = store.create(newNote);
    broadcastChange({ type: 'created', note: created });
    return res.status(201).json(created);
  });

  app.put('/notes/:id', (req, res) => {
    const { id } = req.params;
    const body = req.body && typeof req.body === 'object' ? req.body : {};

    if (store.findIndexById(id) === -1) {
      return res.status(404).json({ error: `Note with id "${id}" not found.` });
    }

    let nextTitle;
    if ('title' in body) {
      nextTitle = validateTitle(body.title);
      if (!nextTitle) {
        return res.status(400).json({
          error: 'Title cannot be empty and must be a non-empty string.',
        });
      }
    }

    if ('content' in body && typeof body.content !== 'string') {
      return res.status(400).json({ error: 'Content must be a string.' });
    }

    let nextTags;
    if ('tags' in body) {
      nextTags = normalizeTags(body.tags);
      if (nextTags === null) {
        return res.status(400).json({ error: 'Tags must be an array of strings.' });
      }
    }

    let nextColour;
    if ('colour' in body) {
      nextColour = normalizeColour(body.colour);
      if (nextColour === null) {
        return res.status(400).json({ error: 'Colour must be a valid hex code (e.g. #ffffff).' });
      }
    }

    if ('pinned' in body && typeof body.pinned !== 'boolean') {
      return res.status(400).json({ error: 'Pinned must be a boolean.' });
    }

    const updated = store.updateById(id, (existing) => ({
      ...existing,
      title: nextTitle !== undefined ? nextTitle : existing.title,
      content: 'content' in body ? body.content : existing.content,
      tags: nextTags !== undefined ? nextTags : existing.tags,
      colour: nextColour !== undefined ? nextColour : existing.colour,
      pinned: 'pinned' in body ? body.pinned : existing.pinned,
    }));

    broadcastChange({ type: 'updated', note: updated });
    return res.json(updated);
  });

  app.delete('/notes/:id', (req, res) => {
    const { id } = req.params;
    const removed = store.deleteById(id);
    if (!removed) {
      return res.status(404).json({ error: `Note with id "${id}" not found.` });
    }

    broadcastChange({ type: 'deleted', id: removed.id });
    return res.json({ deleted: true, id: removed.id });
  });

  // Serve built React frontend in single-service production deployments
  const indexHtmlPath = path.join(clientDistDir, 'index.html');
  if (fs.existsSync(indexHtmlPath)) {
    app.use(express.static(clientDistDir));
    app.get('*', (_req, res) => {
      res.sendFile(indexHtmlPath);
    });
  }

  return { app, store };
}
