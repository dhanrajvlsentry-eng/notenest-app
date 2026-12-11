# NoteNest — AI-Assisted Pair Programming Log (`PROMPTS.md`)

This document logs the sequential 5-phase build of **NoteNest**, structured as a **Prompter** prompt record and **Reviewer** verification checklist after each phase.

---

## Core Data Schema Enforced Across All Phases

```json
{
  "id": "string (UUID)",
  "title": "string (required, non-empty)",
  "content": "string (Markdown)",
  "tags": ["string"],
  "colour": "string (hex code, default #ffffff)",
  "pinned": false,
  "createdAt": "ISO 8601 date string"
}
```

---

## Phase 1: Express REST API (`server/`)

### Prompter Log
> Initialize a Node.js + Express backend in `server/` with CORS and JSON parsing backed by a persistent `notes.json` store (`server/store.js`, `server/app.js`, `server/index.js`). Implement `POST /notes`, `GET /notes`, `PUT /notes/:id`, and `DELETE /notes/:id` adhering strictly to the NoteNest schema, input validation, sorting (`pinned: true` first, then `createdAt` descending), and safe JSON error handling.

### Implementation Artifacts
- `server/package.json`
- `server/store.js` (`NoteStore` class backed by `notes.json`)
- `server/app.js` (`createApp()` Express router + validation + malformed JSON handler)
- `server/index.js` (HTTP server entrypoint on `process.env.PORT || 3000`)
- `server/test/api.test.js`

### Reviewer Verification Checklist
- [x] `POST /notes` without `title` (or blank whitespace `title`) returns `400 Bad Request` with a clear JSON `{ "error": "..." }` response without crashing.
- [x] `POST /notes` with malformed JSON returns `400 Bad Request` without crashing.
- [x] `POST /notes` auto-generates `id` (UUID) and `createdAt` (ISO 8601) and applies defaults (`content: ""`, `tags: []`, `colour: "#ffffff"`, `pinned: false`).
- [x] `GET /notes` returns notes sorted with `pinned: true` first, then `createdAt` descending.
- [x] `PUT /notes/:id` with non-existent ID returns `404 Not Found` with JSON error.
- [x] `PUT /notes/:id` rejects empty `title` with `400 Bad Request` and preserves `id` and `createdAt`.
- [x] `DELETE /notes/:id` returns `200 OK` on first call and `404 Not Found` on second call for the same ID without crashing.

**Observed Command Result:** `npm run test:server` — 8/8 REST API tests passed in `server/test/api.test.js`.

---

## Phase 2: React Frontend (`client/`)

### Prompter Log
> Initialize a Vite + React application in `client/` with a responsive masonry card grid, mood colour card styling with automatic light/dark text contrast, pin-to-top sectioning and toggle buttons, clickable tag chips with an "All" reset filter, instant live search across `title` and `content`, and a single pop-up modal form for creating and editing notes.

### Implementation Artifacts
- `client/package.json`, `client/vite.config.js`, `client/index.html`
- `client/src/utils/colours.js` (`MOOD_COLOURS` presets + `isDarkColour()` luminance check)
- `client/src/api/notesApi.js`
- `client/src/components/NoteCard.jsx`
- `client/src/components/NoteModal.jsx`
- `client/src/App.jsx`, `client/src/main.jsx`, `client/src/styles.css`

### Reviewer Verification Checklist
- [x] Masonry grid displays cards of varying heights cleanly across desktop (3 cols), tablet (2 cols), and mobile (1 col).
- [x] Mood colour applies to card background with WCAG-luminance contrast switching (`note-card--light` / `note-card--dark`).
- [x] Pin/unpin toggle updates `pinned` state via `PUT /notes/:id` and keeps pinned notes in the top **Pinned** section.
- [x] Tag chips filter notes on click, with an **All** reset chip in the tag filter bar.
- [x] Live search bar filters cards instantaneously by `title` and `content`.
- [x] Modal form creates and edits notes with inline validation for required `title`.

**Observed Command Result:** `npm --prefix client run build` — Vite production build succeeded (`dist/` generated cleanly).

---

## Phase 3: Real-Time Live Sync

### Prompter Log
> Add real-time synchronization between the Express server and React client using Server-Sent Events (`GET /events`) so that creating, updating, pinning/unpinning, or deleting a note in one browser tab updates all other open tabs immediately without manual page refresh.

### Implementation Artifacts
- `server/app.js` (`GET /events` SSE stream + `broadcastChange()` on create/update/delete)
- `client/vite.config.js` (`/events` dev proxy)
- `client/src/utils/noteState.js` (`upsertNote`, `removeNoteById`, `applySyncEvent`)
- `client/src/utils/noteState.test.js`
- `client/src/App.jsx` (`EventSource` listener + header `Live Sync` status badge)

### Reviewer Verification Checklist
- [x] `GET /events` streams `text/event-stream` frames (`event: notes:changed`) on `created`, `updated`, and `deleted` mutations.
- [x] Client `EventSource` applies incoming `notes:changed` events idempotently (no duplicate cards on the originating tab).
- [x] Automated SSE test (`SSE /events broadcasts created, updated, and deleted events in real time`) verified all 3 event types end-to-end.

#### Bug Discovery & Fix Log: Duplicate Note Rendering During Live Sync
- **Bug Discovered:** When creating a note via `POST /notes`, `handleSaveNote` previously prepended the API response directly (`[created, ...prev]`) without deduplicating by `note.id`. If the SSE `created` event arrived before `createNote()` resolved (or if React `StrictMode` double-mounted `EventSource` without explicitly calling `removeEventListener` on a named handler), the same note could appear twice in state.
- **Fix Applied:**
  1. Extracted idempotent state reducers (`upsertNote`, `removeNoteById`, `applySyncEvent`) into `client/src/utils/noteState.js` so `created`/`note_created`, `updated`/`note_updated`, and `deleted`/`note_deleted` handlers always check `note.id` and replace existing entries instead of appending duplicates.
  2. Updated `handleSaveNote` and `handleTogglePin` in `client/src/App.jsx` to route `POST /notes` and `PUT /notes/:id` responses through `upsertNote`, preventing optimistic/HTTP + SSE double-adds regardless of arrival order.
  3. Refactored the `EventSource` subscription in `client/src/App.jsx` `useEffect` to register a named `handleNotesChanged` listener and explicitly clean up (`source.removeEventListener('notes:changed', handleNotesChanged)`, clearing `onopen`/`onerror`, and calling `source.close()`) on unmount so React `StrictMode` never leaves duplicate listeners.
- **Verification:** Added `client/src/utils/noteState.test.js` (3/3 deduplication tests passed via `npm run test:client`).

**Observed Command Result:** `npm run test:server` — 9/9 tests passed (including live SSE broadcast test); `npm run test:client` — 3/3 Live Sync deduplication tests passed.

---

## Phase 4: Safe Markdown Support

### Prompter Log
> Add an Edit / Preview mode toggle inside the note editor modal and render Markdown formatting on note cards using `marked` + `DOMPurify`, ensuring standard Markdown works cleanly while XSS payloads (`<script>`, `onerror`, `javascript:` URIs, inline event handlers) are completely stripped.

### Implementation Artifacts
- `client/src/utils/markdown.js` (`renderSafeMarkdown`)
- `client/src/utils/markdown.test.js`
- `client/src/components/NoteModal.jsx` (Edit / Preview tabs)
- `client/src/components/NoteCard.jsx` (sanitized Markdown HTML rendering)

### Reviewer Verification Checklist
- [x] Headings (`#`), bullet lists (`-`), bold, italics, code blocks, and links render cleanly in both cards and editor Preview mode.
- [x] `<script>alert(1)</script>` is completely stripped.
- [x] `<img src=x onerror=alert(1)>` has `onerror` stripped so no script can execute.
- [x] `javascript:alert(1)` links and `onclick="..."` attributes are neutralized.

**Observed Command Result:** `npm run test:client` — 4/4 Markdown & XSS sanitization tests in `client/src/utils/markdown.test.js` passed.

---

## Phase 5: Export Features

### Prompter Log
> Add a "Download All (.md)" header button that compiles all notes (titles, dates, tags, pinned status, and content) into a formatted `.md` download, and a "Save as PDF" header button backed by `@media print` CSS so search bars, buttons, and modals are hidden in PDF output.

### Implementation Artifacts
- `client/src/utils/exportNotes.js` (`compileNotesMarkdown`, `downloadMarkdownFile`)
- `client/src/utils/exportNotes.test.js`
- `client/src/App.jsx` (`Download All (.md)` and `Save as PDF` header buttons)
- `client/src/styles.css` (`@media print` rules + `.no-print` / `.print-only-header` / `.print-only-pin`)

### Reviewer Verification Checklist
- [x] "Download All (.md)" compiles title, `createdAt`, tags, pinned status, colour, and Markdown content into a downloadable `.md` file.
- [x] "Save as PDF" triggers `window.print()` with `@media print` hiding `.no-print` controls, search bar, tag bar, and modals while preserving card colours and preventing card page-splits.

**Observed Command Result:** `npm run test:client` — 5/5 client unit tests passed (`exportNotes.test.js` + `markdown.test.js`), and `npm run verify:live` passed all 7 live HTTP checks against `server/index.js`.

---

## Production Single-Service Deployment Setup (Render)

### Prompter Log
> Prepare NoteNest (`server/` and `client/`) for single-service production deployment on Render so one live URL serves both the React frontend and Express + Live Sync backend on `process.env.PORT || 3000`, using relative same-origin URLs in production and root `build`/`start` scripts.

### Implementation Artifacts
- `server/index.js`: Updated default listening port to `process.env.PORT || 3000`.
- `server/app.js`: Configured `cors({ origin: '*' })` and mounted `express.static('../client/dist')` plus SPA catch-all `app.get('*', ...)` after `/health`, `/events`, and `/notes` routes whenever `client/dist/index.html` exists.
- `client/src/api/notesApi.js` & `client/src/App.jsx`: Updated `API_BASE` so production builds (`import.meta.env.PROD`) use relative same-origin URLs (`/notes`, `/events`), keeping `http://localhost:3000` fallback only for `import.meta.env.DEV`.
- `client/vite.config.js`: Updated dev proxy target to `http://localhost:3000`.
- `package.json`: Added `"build": "npm install --prefix server && npm install --prefix client && npm run build --prefix client"` and `"start": "node server/index.js"`.

### Reviewer Verification Checklist
- [x] `npm run build` installs dependencies and compiles `client/dist`.
- [x] Starting `node server/index.js` listens on `3000` by default (`PORT` override supported) and serves `client/dist/index.html` at `/` and SPA fallback routes.
- [x] Same-origin `/notes` REST API and `/events` two-tab SSE Live Sync both work on the single production server port.

---

## Final Automated Verification Summary

| Check | Command | Result |
| --- | --- | --- |
| Server Unit, SSE & Static Tests | `npm run test:server` | 10 passed, 0 failed |
| Client XSS, Sync & Export Tests | `npm run test:client` | 8 passed, 0 failed |
| Root Production Build | `npm run build` | Succeeded (`client/dist` built) |
| Live Production Server Verification | `npm run verify:live` | 10/10 checks passed (`400`, `201`, `404`, `200`, `200->404`, `/health`, `/`, SPA fallback, 2-tab SSE sync) |
| Default Port `3000` Smoke Probe | `npm start` (`PORT` unset) | `GET /` `200` (`index.html`), `GET /notes` `200` |

## Manual Two-Tab Live Sync Test Instructions

1. Start both server and client: `npm run dev` (from root) or run `npm start` in `server/` and `npm run dev` in `client/`.
2. Open `http://localhost:5173` in two browser tabs (**Tab 1** and **Tab 2**). Confirm both show the green **Live Sync** pill.
3. In **Tab 1**, create a note with Markdown content, a mood colour, tags, and `pinned: true`.
4. Confirm **Tab 2** renders the new pinned card immediately without refreshing.
5. In **Tab 2**, unpin, edit, or delete the note and verify **Tab 1** updates instantaneously.
