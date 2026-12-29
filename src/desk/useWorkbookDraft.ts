import { useEffect, useRef, useState } from 'react';
import { tr, type SapiraLanguage } from '../utils/i18n';
import type { ParsedWorkbook } from '../utils/spreadsheetEngine';
import { SapiraNoticeBus } from '../components/SapiraNoticeHost';

const key = 'sapira.desk.workbook.draft.v1';
export type WorkbookStatus = 'clean' | 'restored' | 'saved' | 'memory' | 'unreadable';

function recover(): { workbook: ParsedWorkbook | null; status: WorkbookStatus } {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return { workbook: null, status: 'clean' };
    const book: ParsedWorkbook = JSON.parse(raw);
    if (typeof book.title !== 'string' || !['XLSX','ODS','CSV','TSV'].includes(book.kind) ||
        !Array.isArray(book.sheets) || !book.sheets.length ||
        !book.sheets.every(sheet => typeof sheet.name === 'string' && Array.isArray(sheet.rows) &&
          sheet.rows.every(row => Array.isArray(row) && row.every(cell => typeof cell === 'string')))) {
      throw Error('Invalid workbook draft');
    }
    return { workbook: book, status: 'restored' };
  } catch {
    return { workbook: null, status: 'unreadable' };
  }
}

export function useWorkbookDraft(lang: SapiraLanguage, autoSave: boolean) {
  const [{workbook, status}, setState] = useState(recover);
  const [session, setSession] = useState(0);
  // A file parse can finish after another edit. Check the latest state at replacement.
  const current = useRef(status);
  const unsafe = status === 'memory' || (status === 'unreadable' && !!workbook);
  useEffect(() => {
    if (!unsafe) return;
    const guard = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [unsafe]);

  function edit(book: ParsedWorkbook) {
    if (current.current !== 'unreadable') {
      current.current = 'memory';
      if (autoSave) {
        try {
          localStorage.setItem(key, JSON.stringify(book));
          current.current = 'saved';
        } catch { /* Keep the last valid recovery copy and guard closing. */ }
      }
    }
    setState({ workbook: book, status: current.current });
  }

  function replace(book: ParsedWorkbook) {
    if (current.current !== 'clean') {
      if (!window.confirm(tr(lang, {
        ro: 'Înlocuiești tabelul și ștergi ciorna lui locală? Anulează pentru a reveni la tabel.',
        en: 'Replace the workbook and delete its local draft? Cancel to return to the workbook.',
        it: 'Sostituire il foglio ed eliminare la bozza locale? Annulla per tornare al foglio.',
      }))) return false;
      try { localStorage.removeItem(key); }
      catch {
        SapiraNoticeBus.show(tr(lang, {
          ro: 'Ciorna tabelului nu a putut fi ștearsă.',
          en: 'Could not delete the workbook draft.',
          it: 'Impossibile eliminare la bozza del foglio.',
        }), 'warning');
        return false;
      }
    }
    current.current = 'clean';
    setState({ workbook: book, status: 'clean' });
    setSession(n => n + 1);
    return true;
  }
  return { workbook, status, edit, replace, session };
}
