export const API_BASE = import.meta.env.PROD
  ? ''
  : import.meta.env.VITE_API_URL || 'http://localhost:3000';

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return data;
}

export function fetchNotes() {
  return request('/notes');
}

export function createNote(payload) {
  return request('/notes', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateNote(id, payload) {
  return request(`/notes/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function deleteNote(id) {
  return request(`/notes/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}
