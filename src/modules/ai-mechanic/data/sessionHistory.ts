import { DiagnosticSession } from '../types';

const SESSIONS_STORAGE_KEY = 'ai_mechanic_dz_sessions_v1';

export function loadSavedDiagnosticSessions(): DiagnosticSession[] {
  try {
    const raw = localStorage.getItem(SESSIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveDiagnosticSession(session: DiagnosticSession): DiagnosticSession[] {
  const existing = loadSavedDiagnosticSessions().filter(s => s.id !== session.id);
  // Keep up to 15 latest sessions to preserve localStorage budget
  const updated = [session, ...existing].slice(0, 15);
  try {
    localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(updated));
  } catch {}
  return updated;
}

export function deleteDiagnosticSession(id: string): DiagnosticSession[] {
  const updated = loadSavedDiagnosticSessions().filter(s => s.id !== id);
  try {
    localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(updated));
  } catch {}
  return updated;
}
