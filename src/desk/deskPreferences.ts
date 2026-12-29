export type DeskPaperPref = 'white' | 'sepia' | 'night' | 'auto';
export type DeskRulerUnit = 'cm' | 'in';
export type DeskExportPref = 'DOCX' | 'ODT' | 'RTF' | 'MD';

export interface DeskPreferences {
  defaultFont: string;
  defaultPaper: DeskPaperPref;
  rulerUnit: DeskRulerUnit;
  showRulers: boolean;
  defaultExportFormat: DeskExportPref;
  spellCheck: boolean;
  autoSaveDraft: boolean;
  commandPaletteHistory: boolean;
}

const DESK_PREFS_KEY = 'sapira.desk.prefs.v1';

export const DEFAULT_DESK_PREFS: DeskPreferences = {
  defaultFont: "Georgia, 'Times New Roman', serif",
  defaultPaper: 'white',
  rulerUnit: 'cm',
  showRulers: true,
  defaultExportFormat: 'DOCX',
  spellCheck: true,
  autoSaveDraft: true,
  commandPaletteHistory: true,
};

export function loadDeskPreferences(): DeskPreferences {
  try {
    const raw = localStorage.getItem(DESK_PREFS_KEY);
    if (!raw) return DEFAULT_DESK_PREFS;
    const parsed = JSON.parse(raw) as Partial<DeskPreferences>;
    return {
      ...DEFAULT_DESK_PREFS,
      ...parsed,
    };
  } catch {
    return DEFAULT_DESK_PREFS;
  }
}

export function saveDeskPreferences(prefs: DeskPreferences): void {
  try {
    localStorage.setItem(DESK_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
}
