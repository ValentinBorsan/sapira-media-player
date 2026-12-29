export type WritingSessionStatus = 'running' | 'paused' | 'finished' | 'interrupted';

export interface WritingWordDelta {
  id: string;
  at: number;
  dayKey: string;
  timeZone: string;
  chapterId: string;
  delta: number;
}

export interface WritingSessionRecord {
  id: string;
  status: WritingSessionStatus;
  startedAt: number;
  endedAt?: number;
  elapsedMs: number;
  checkpointAt: number;
  targetDurationMs?: number;
  timeZone: string;
  deltas: WritingWordDelta[];
}

export interface WritingStudioData {
  dailyWordGoal?: number;
  sessions: WritingSessionRecord[];
}

export interface WritingStudioPreferences {
  width: 'narrow' | 'normal' | 'wide';
  typewriter: boolean;
  activeParagraph: boolean;
  toolbarVisible: boolean;
  dockMinimized: boolean;
}

export const DEFAULT_WRITING_STUDIO_PREFERENCES: WritingStudioPreferences = {
  width: 'normal', typewriter: false, activeParagraph: false, toolbarVisible: false, dockMinimized: false,
};

export function localDayKey(at: number, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(at));
  const pick = (type: string) => parts.find((part) => part.type === type)?.value || '00';
  return `${pick('year')}-${pick('month')}-${pick('day')}`;
}

export function makeWritingDelta(id: string, chapterId: string, delta: number, at = Date.now(), timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'): WritingWordDelta {
  return { id, chapterId, delta: Math.trunc(delta), at, timeZone, dayKey: localDayKey(at, timeZone) };
}

export function confirmedSessionWords(session: WritingSessionRecord): number {
  return session.deltas.reduce((sum, item) => sum + item.delta, 0);
}

export function activeSessionMilliseconds(session: WritingSessionRecord, now = Date.now()): number {
  const liveSegment = session.status === 'running' ? Math.max(0, now - session.checkpointAt) : 0;
  return Math.max(0, Math.trunc(session.elapsedMs + liveSegment));
}

export function dailySessionWords(sessions: WritingSessionRecord[], dayKey: string): number {
  return sessions.reduce((sum, session) => sum + session.deltas.reduce((dayTotal, item) => dayTotal + (item.dayKey === dayKey ? item.delta : 0), 0), 0);
}

export function validateWritingStudioData(value: unknown): WritingStudioData | undefined {
  if (value === undefined) return undefined;
  if (!value || typeof value !== 'object') throw new Error('book-writing-studio-invalid');
  const data = value as Partial<WritingStudioData>;
  if (data.dailyWordGoal !== undefined && (!Number.isSafeInteger(data.dailyWordGoal) || data.dailyWordGoal < 1 || data.dailyWordGoal > 10_000_000)) throw new Error('book-writing-goal-invalid');
  if (!Array.isArray(data.sessions) || data.sessions.length > 10_000) throw new Error('book-writing-sessions-invalid');
  const seenSessions = new Set<string>();
  const sessions = data.sessions.map((session) => {
    if (!session || typeof session !== 'object' || typeof session.id !== 'string' || !session.id || session.id.length > 160 || seenSessions.has(session.id) || !['running', 'paused', 'finished', 'interrupted'].includes(session.status) || !Number.isFinite(session.startedAt) || session.startedAt < 0 || !Number.isSafeInteger(session.elapsedMs) || session.elapsedMs < 0 || session.elapsedMs > 366 * 24 * 60 * 60 * 1000 || !Number.isFinite(session.checkpointAt) || typeof session.timeZone !== 'string' || session.timeZone.length > 100 || !Array.isArray(session.deltas) || session.deltas.length > 1_000_000 || session.targetDurationMs !== undefined && (!Number.isSafeInteger(session.targetDurationMs) || session.targetDurationMs < 1 || session.targetDurationMs > 24 * 60 * 60 * 1000) || session.endedAt !== undefined && (!Number.isFinite(session.endedAt) || session.endedAt < session.startedAt)) throw new Error('book-writing-session-invalid');
    seenSessions.add(session.id);
    if (session.status === 'finished' && session.endedAt === undefined) throw new Error('book-writing-session-invalid');
    const seenDeltas = new Set<string>();
    const deltas = session.deltas.map((item) => {
      if (!item || typeof item.id !== 'string' || !item.id || item.id.length > 160 || seenDeltas.has(item.id) || !Number.isFinite(item.at) || item.at < session.startedAt || !Number.isSafeInteger(item.delta) || Math.abs(item.delta) > 1_000_000 || typeof item.dayKey !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(item.dayKey) || typeof item.timeZone !== 'string' || item.timeZone.length > 100 || typeof item.chapterId !== 'string' || !item.chapterId || item.chapterId.length > 160) throw new Error('book-writing-delta-invalid');
      seenDeltas.add(item.id);
      return { ...item };
    });
    return { ...session, deltas };
  });
  return { ...(data.dailyWordGoal === undefined ? {} : { dailyWordGoal: data.dailyWordGoal }), sessions };
}

export interface WritingSessionLockHandle { release(): void }

/** One browser-origin lock for every Electron renderer sharing the profile. */
export async function acquireWritingSessionLock(): Promise<WritingSessionLockHandle | null> {
  if (typeof navigator === 'undefined' || !navigator.locks?.request) return null;
  let releaseHeld: (() => void) | undefined;
  let resolveAcquired!: (value: WritingSessionLockHandle | null) => void;
  const acquired = new Promise<WritingSessionLockHandle | null>((resolve) => { resolveAcquired = resolve; });
  const held = new Promise<void>((resolve) => { releaseHeld = resolve; });
  void navigator.locks.request('sapira-books-writing-session', { mode: 'exclusive', ifAvailable: true }, async (lock) => {
    if (!lock) { resolveAcquired(null); return; }
    let released = false;
    resolveAcquired({ release: () => { if (!released) { released = true; releaseHeld?.(); } } });
    await held;
  }).catch(() => resolveAcquired(null));
  return acquired;
}

export async function writingSessionLockIsHeld(): Promise<boolean | null> {
  if (typeof navigator === 'undefined') return null;
  const locks = navigator.locks;
  const query = locks?.query;
  if (!locks || !query) return null;
  try { const state = await query.call(locks); return state?.held?.some((lock) => lock.name === 'sapira-books-writing-session') ?? false; }
  catch { return null; }
}
