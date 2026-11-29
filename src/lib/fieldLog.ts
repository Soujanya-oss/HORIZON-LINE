export interface FieldLogEntry {
  id: string;
  createdAt: string;
  localTimeLabel: string;
  bearingDeg: number;
  cardinal: string;
  pitchDeg: number;
  text: string;
  wordCount: number;
  source: 'gemini' | 'offline';
  thumbnailDataUrl: string;
  horizonDistanceKm: number;
}

const STORAGE_KEY = 'horizon_line_field_log_v1';
const MAX_ENTRIES = 12;

export function loadFieldLog(): FieldLogEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveFieldLogEntry(entry: FieldLogEntry): FieldLogEntry[] {
  const existing = loadFieldLog();
  const next = [entry, ...existing.filter((item) => item.id !== entry.id)].slice(0, MAX_ENTRIES);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // If localStorage quota is tight, drop thumbnail from oldest entries and retry
    const slim = next.map((item, idx) => (idx > 3 ? { ...item, thumbnailDataUrl: '' } : item));
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(slim));
    } catch {
      // Ignore storage error in restricted private browsing
    }
  }
  return next;
}

export function removeFieldLogEntry(id: string): FieldLogEntry[] {
  const next = loadFieldLog().filter((item) => item.id !== id);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage error
  }
  return next;
}
