export interface MuseumProgressState {
  seenIntro: boolean;
  consultedIds: string[];
  restoredIds: string[];
  easyReading: boolean;
  trixelMode: boolean;
  certificateEarned: boolean;
}

const STORAGE_KEY = "musee_2006_2046_progress_v1";

function createDefaultState(): MuseumProgressState {
  return {
    seenIntro: false,
    consultedIds: [],
    restoredIds: [],
    easyReading: false,
    trixelMode: true,
    certificateEarned: false,
  };
}

function sanitizeIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return Array.from(new Set(value.filter((item): item is string => typeof item === "string")));
}

/** Loads persisted progress and accessibility preferences from localStorage. */
export function loadProgress(): MuseumProgressState {
  const defaults = createDefaultState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<MuseumProgressState>;
    return {
      seenIntro: Boolean(parsed.seenIntro),
      consultedIds: sanitizeIds(parsed.consultedIds),
      restoredIds: sanitizeIds(parsed.restoredIds),
      easyReading: Boolean(parsed.easyReading),
      trixelMode: parsed.trixelMode === undefined ? defaults.trixelMode : Boolean(parsed.trixelMode),
      certificateEarned: Boolean(parsed.certificateEarned),
    };
  } catch {
    return defaults;
  }
}

/** Saves the current progress state into localStorage safely. */
export function saveProgress(state: MuseumProgressState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
}

export function markConsulted(state: MuseumProgressState, exhibitId: string): MuseumProgressState {
  if (state.consultedIds.includes(exhibitId)) return state;
  const next: MuseumProgressState = {
    ...state,
    consultedIds: [...state.consultedIds, exhibitId],
  };
  saveProgress(next);
  return next;
}

export function markRestored(
  state: MuseumProgressState,
  exhibitId: string,
  totalFutureCount: number
): MuseumProgressState {
  const consultedIds = state.consultedIds.includes(exhibitId)
    ? state.consultedIds
    : [...state.consultedIds, exhibitId];
  const restoredIds = state.restoredIds.includes(exhibitId)
    ? state.restoredIds
    : [...state.restoredIds, exhibitId];
  const next: MuseumProgressState = {
    ...state,
    consultedIds,
    restoredIds,
    certificateEarned: restoredIds.length >= totalFutureCount,
  };
  saveProgress(next);
  return next;
}

export function setSeenIntro(state: MuseumProgressState, seenIntro: boolean): MuseumProgressState {
  const next: MuseumProgressState = { ...state, seenIntro };
  saveProgress(next);
  return next;
}

export function setEasyReading(state: MuseumProgressState, easyReading: boolean): MuseumProgressState {
  const next: MuseumProgressState = { ...state, easyReading };
  saveProgress(next);
  return next;
}

export function setTrixelMode(state: MuseumProgressState, trixelMode: boolean): MuseumProgressState {
  const next: MuseumProgressState = { ...state, trixelMode };
  saveProgress(next);
  return next;
}

/** Resets museum exploration/restoration progress while keeping accessibility toggles. */
export function resetProgression(state: MuseumProgressState): MuseumProgressState {
  const next: MuseumProgressState = {
    ...createDefaultState(),
    easyReading: state.easyReading,
    trixelMode: state.trixelMode,
  };
  saveProgress(next);
  return next;
}
