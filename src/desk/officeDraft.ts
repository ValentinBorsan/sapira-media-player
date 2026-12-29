import type { OfficeDocKind } from '../utils/officeParser';
import { tr, type SapiraLanguage } from '../utils/i18n';

export const OFFICE_DRAFT_KEY = 'sapira.desk.editor.draft.v1';

export interface OfficeDraft {
  title: string;
  kind: OfficeDocKind;
  html: string;
  updatedAt: number;
}

export function readOfficeDraft(): OfficeDraft | null {
  const raw = localStorage.getItem(OFFICE_DRAFT_KEY);
  if (raw === null) return null;
  const draft = JSON.parse(raw);
  if (typeof draft?.title !== 'string' || typeof draft.html !== 'string' ||
      !['DOCX','ODT','RTF','MD','TXT','HTML'].includes(draft.kind)) {
    throw new Error('Invalid editor draft');
  }
  return draft;
}

export function confirmOfficeReplacement(lang: SapiraLanguage) {
  return window.confirm(tr(lang, {
    ro: 'Înlocuiești documentul și renunți la ciorna curentă? Anulează pentru a o exporta mai întâi.',
    en: 'Replace the document and discard the current draft? Cancel to export it first.',
    it: 'Sostituire il documento ed eliminare la bozza corrente? Annulla per esportarla prima.',
  }));
}
