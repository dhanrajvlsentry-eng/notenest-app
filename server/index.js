import http from 'node:http';
import { createApp } from './app.js';

const PORT = Number(process.env.PORT) || 3000;
const DATA_FILE = process.env.DATA_FILE || undefined;

const { app } = createApp(DATA_FILE ? { dataFile: DATA_FILE } : undefined);
const server = http.createServer(app);

server.listen(PORT, () => {
  console.log(`NoteNest server listening on http://localhost:${PORT}`);
});
