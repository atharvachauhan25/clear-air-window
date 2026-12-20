const API_BASE = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000').replace(/\/$/, '');

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`API ${res.status}: ${text || res.statusText}`);
  }
  return res.json();
}

export function getApiBase() {
  return API_BASE;
}

export function fetchGrounds() {
  return request('/grounds');
}

export function triggerIngest() {
  return request('/ingest', { method: 'POST' });
}

export function runSimulation(payload) {
  return request('/simulate', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchGroundHistory(groundId) {
  return request(`/grounds/${groundId}/history`);
}
