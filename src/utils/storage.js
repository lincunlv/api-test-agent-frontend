export function loadString(key, fallback = '') {
  return globalThis.localStorage.getItem(key) || fallback;
}

export function loadJsonArray(key) {
  try {
    const raw = globalThis.localStorage.getItem(key);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveJsonArray(key, value) {
  globalThis.localStorage.setItem(key, JSON.stringify(value));
}

export function loadTaskHistory(key) {
  return loadJsonArray(key);
}

export function saveTaskHistory(key, value) {
  saveJsonArray(key, value);
}

export function saveString(key, value) {
  globalThis.localStorage.setItem(key, value);
}