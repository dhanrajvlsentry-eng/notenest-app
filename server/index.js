import http from 'node:http';
import { createApp } from './app.js';

const PORT = process.env.PORT || 3000;
const DATA_FILE = process.env.DATA_FILE || undefined;

const { app } = createApp(DATA_FILE ? { dataFile: DATA_FILE } : undefined);
const server = http.createServer(app);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`NoteNest server listening on http://0.0.0.0:${PORT}`);
});
