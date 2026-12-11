# NoteNest

NoteNest is a real-time Markdown note-taking web application with mood colour cards, pin-to-top organization, clickable tag filters, live search, XSS-safe Markdown previewing, and Markdown/PDF exports.

## Project Structure

- `server/` — Express REST API (`GET/POST/PUT/DELETE /notes`), file-backed JSON persistence (`server/notes.json`), and Server-Sent Events (`/events`) for live multi-tab sync.
- `client/` — Vite + React frontend with responsive masonry layout, mood colour contrast handling, modal editor with Edit/Preview Markdown toggle (`marked` + `DOMPurify`), and `.md` / PDF export.
- `PROMPTS.md` — Structured 5-phase AI pair-programming log (Prompter prompts + Reviewer verification checklist).

## Prerequisites

- **Node.js** 18+ (verified on Node v24.14.1) and **npm**.

## Installation

Install dependencies for both `server` and `client`:

```bash
cd server && npm install
cd ../client && npm install
```

## Running the App

### Option A: Single Command (Concurrently from Root)

```bash
npm run dev
```

This starts:
- Backend API & SSE server at `http://localhost:3000`
- Frontend Vite dev server at `http://localhost:5173`

### Option B: Two Separate Terminals

**Terminal 1 (Backend):**
```bash
cd server
npm start
```

**Terminal 2 (Frontend):**
```bash
cd client
npm run dev
```

Open `http://localhost:5173` in your browser.

## Single-Service Production Build & Render Deployment

NoteNest supports running as a single Node.js service (e.g., on Render) where Express serves both the REST/SSE backend and the built React frontend (`client/dist`) on one origin and dynamic `process.env.PORT || 3000`.

### Local Production Build & Start
```bash
npm run build
npm start
```
Then open `http://localhost:3000` in your browser (or two tabs to test same-origin Live Sync).

### Render Web Service Configuration
- **Root Directory:** `.` (repository root)
- **Build Command:** `npm run build`
- **Start Command:** `npm start`
- **Health Check Path:** `/health`
- **Environment Variables:** `PORT` is automatically injected by Render (defaults to `3000` locally). Optional `DATA_FILE` can point to a mounted persistent disk path (e.g., `/var/data/notes.json`) if persistence across Render restarts is desired.

## Running Automated Tests & Verification

From the repository root:

```bash
npm run test:server
npm run test:client
npm run verify:live
```

## Testing Two-Tab Live Sync Manually

1. Start both servers (`npm run dev`).
2. Open `http://localhost:5173` in **Tab A** and **Tab B** side-by-side (verify both show the green **Live Sync** badge).
3. In **Tab A**, create a new note, toggle pin on a card, edit its content, or delete it.
4. Watch **Tab B** update instantaneously without refreshing the page.
