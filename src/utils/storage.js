export function loadString(key, fallback = '') {
  return globalThis.localStorage.getItem(key) || fallback;
}

export function loadTaskHistory(key) {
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

export function saveTaskHistory(key, value) {
  globalThis.localStorage.setItem(key, JSON.stringify(value));
}

export function saveString(key, value) {
  globalThis.localStorage.setItem(key, value);
}