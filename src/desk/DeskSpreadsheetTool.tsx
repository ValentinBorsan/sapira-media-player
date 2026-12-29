import type { WorkbookStatus } from './useWorkbookDraft';
import { useMemo, useRef, useState } from 'react';
import {
  ArrowDownAZ,
  ArrowUpZA,
  Columns3,
  Download,
  FilePlus2,
  FileSpreadsheet,
  Rows3,
  Search,
} from 'lucide-react';
import { SapiraNoticeBus } from '../components/SapiraNoticeHost';
import { tr, type SapiraLanguage } from '../utils/i18n';
import {
  colIndexToLetter,
  evaluateCell,
  exportSheetToCsvBlob,
  parseSpreadsheetFile,
  remapFormulaRowReferences,
  type ParsedWorkbook,
} from '../utils/spreadsheetEngine';
import { downloadOfficeBlob } from '../utils/officeWriter';
import { downloadPdfBlob, textToPdfBlob } from '../utils/sapiraWorkPdf';

interface DeskSpreadsheetToolProps {
  lang: SapiraLanguage;
  workbook: ParsedWorkbook | null;
  onWorkbookChange: (wb: ParsedWorkbook) => void;
  onReplace: (wb: ParsedWorkbook) => boolean;
  status: WorkbookStatus;
  autoSave: boolean;
  onRemember?: (name: string, kind: 'XLSX' | 'ODS' | 'CSV' | 'PDF') => void;
}

function createBlankWorkbook(lang: SapiraLanguage): ParsedWorkbook {
  const rows: string[][] = Array.from({ length: 12 }, () => ['', '', '', '', '', '']);
  return {
    title: tr(lang, { ro: 'Tabel nou', en: 'New Spreadsheet', it: 'Nuovo foglio' }),
    kind: 'CSV',
    sheets: [{ name: 'Sheet 1', rows }],
  };
}

export function DeskSpreadsheetTool({
  lang,
  workbook,
  onWorkbookChange, onReplace, status, autoSave,
  onRemember,
}: DeskSpreadsheetToolProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [selectedCell, setSelectedCell] = useState<{ r: number; c: number }>({ r: 0, c: 0 });
  const [filterQuery, setFilterQuery] = useState('');
  const [busy, setBusy] = useState(false);

  const activeWorkbook = workbook ?? createBlankWorkbook(lang);
  const sheet = activeWorkbook.sheets[Math.min(activeSheetIdx, activeWorkbook.sheets.length - 1)] ?? activeWorkbook.sheets[0];

  const handleOpenFile = async (file: File) => {
    setBusy(true);
    try {
      const parsed = await parseSpreadsheetFile(file);
      if (!onReplace(parsed)) return;
      onRemember?.(file.name, parsed.kind === 'TSV' ? 'CSV' : parsed.kind);
      SapiraNoticeBus.show(
        tr(lang, {
          ro: `Deschis ${file.name} (${parsed.sheets.length} foi).`,
          en: `Opened ${file.name} (${parsed.sheets.length} sheets).`,
          it: `Aperto ${file.name} (${parsed.sheets.length} fogli).`,
        }),
        'success'
      );
    } catch {
      SapiraNoticeBus.show(
        tr(lang, {
          ro: 'Nu s-a putut citi fișierul tabelar. Folosește .xlsx, .ods, .csv sau .tsv.',
          en: 'Could not read spreadsheet. Use .xlsx, .ods, .csv, or .tsv.',
          it: 'Impossibile leggere il foglio. Usa .xlsx, .ods, .csv o .tsv.',
        }),
        'warning'
      );
    } finally {
      setBusy(false);
    }
  };

  const updateCell = (r: number, c: number, value: string) => {
    const nextSheets = activeWorkbook.sheets.map((sh, idx) => {
      if (idx !== activeSheetIdx) return sh;
      const nextRows = sh.rows.map((row, ri) => (ri === r ? row.map((cell, ci) => (ci === c ? value : cell)) : row));
      return { ...sh, rows: nextRows };
    });
    onWorkbookChange({ ...activeWorkbook, sheets: nextSheets });
  };

  const addRow = () => {
    const colCount = sheet.rows[0]?.length || 6;
    const nextSheets = activeWorkbook.sheets.map((sh, idx) =>
      idx === activeSheetIdx ? { ...sh, rows: [...sh.rows, new Array<string>(colCount).fill('')] } : sh
    );
    onWorkbookChange({ ...activeWorkbook, sheets: nextSheets });
  };

  const addColumn = () => {
    const nextSheets = activeWorkbook.sheets.map((sh, idx) =>
      idx === activeSheetIdx ? { ...sh, rows: sh.rows.map((row) => [...row, '']) } : sh
    );
    onWorkbookChange({ ...activeWorkbook, sheets: nextSheets });
  };

  const sortBySelectedColumn = (dir: 'asc' | 'desc') => {
    const col = selectedCell.c;
    if (sheet.rows.length <= 2) return;
    const header = sheet.rows[0];
    const dataRows = sheet.rows.slice(1).map((row, index) => ({ row, oldRow: index + 2 })).filter(({ row }) => row.some((value) => value.trim() !== ''));
    const emptyRows = sheet.rows.slice(1).map((row, index) => ({ row, oldRow: index + 2 })).filter(({ row }) => row.every((value) => value.trim() === ''));
    dataRows.sort(({ row: a }, { row: b }) => {
      const va = evaluateCell(a[col] || '', sheet.rows);
      const vb = evaluateCell(b[col] || '', sheet.rows);
      const na = Number(va.replace(',', '.'));
      const nb = Number(vb.replace(',', '.'));
      const cmp = Number.isFinite(na) && Number.isFinite(nb) && va !== '' && vb !== ''
        ? na - nb
        : va.localeCompare(vb, lang);
      return dir === 'asc' ? cmp : -cmp;
    });
    const rowMap = new Map<number, number>();
    dataRows.forEach((entry, index) => rowMap.set(entry.oldRow, index + 2));
    emptyRows.forEach((entry, index) => rowMap.set(entry.oldRow, dataRows.length + index + 2));
    const reorderedRows = [header, ...dataRows.map(({ row }) => row), ...emptyRows.map(({ row }) => row)];
    const remappedRows = reorderedRows.map((row) => row.map((cell) => remapFormulaRowReferences(cell, rowMap)));
    if (remappedRows.some((row) => row.some((value) => value === null))) {
      SapiraNoticeBus.show(
        tr(lang, { ro: 'Sortarea a fost oprită: motorul nu poate păstra sigur un interval de formulă care nu mai este continuu.', en: 'Sort was cancelled because a formula range would no longer be contiguous.', it: 'Ordinamento annullato: un intervallo di formula non resterebbe continuo.' }),
        'warning'
      );
      return;
    }
    const nextSheets = activeWorkbook.sheets.map((sh, idx) =>
      idx === activeSheetIdx ? { ...sh, rows: remappedRows as string[][] } : sh
    );
    onWorkbookChange({ ...activeWorkbook, sheets: nextSheets });
  };

  const visibleRowIndices = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    if (!q) return sheet.rows.map((_, idx) => idx);
    return sheet.rows
      .map((row, idx) => ({ row, idx }))
      .filter(({ row, idx }) => idx === 0 || row.some((cell) => cell.toLowerCase().includes(q)))
      .map(({ idx }) => idx);
  }, [sheet.rows, filterQuery]);

  const handleExportCsv = () => {
    const blob = exportSheetToCsvBlob(sheet.rows);
    const filename = `${activeWorkbook.title || 'Sapira-Table'}.csv`;
    downloadOfficeBlob(blob, filename);
    onRemember?.(filename, 'CSV');
    SapiraNoticeBus.show(tr(lang, { ro: `Exportat ${filename}.`, en: `Exported ${filename}.`, it: `Esportato ${filename}.` }), 'success');
  };

  const handleExportPdf = async () => {
    const lines = sheet.rows
      .filter((r) => r.some((c) => c.trim()))
      .map((r) => r.map((c) => evaluateCell(c, sheet.rows)).join('  |  '))
      .join('\n');
    const blob = await textToPdfBlob(`${activeWorkbook.title} — ${sheet.name}`, lines);
    const filename = `${activeWorkbook.title || 'Sapira-Table'}.pdf`;
    downloadPdfBlob(blob, filename);
    onRemember?.(filename, 'PDF');
    SapiraNoticeBus.show(tr(lang, { ro: `Exportat ${filename}.`, en: `Exported ${filename}.`, it: `Esportato ${filename}.` }), 'success');
  };

  const currentFormulaValue = sheet.rows[selectedCell.r]?.[selectedCell.c] ?? '';
  const currentCellLabel = `${colIndexToLetter(selectedCell.c)}${selectedCell.r + 1}`;
  const currentCellResult = evaluateCell(currentFormulaValue, sheet.rows);
  const currentCellHasFormula = currentFormulaValue.trim().startsWith('=');
  const currentCellHasError = currentCellResult.startsWith('#');

  return (
    <section className="desk-panel-surface desk-data-workspace">
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.ods,.csv,.tsv"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void handleOpenFile(f);
        }}
      />

      <header className="desk-workspace-heading">
        <div>
          <h1>{tr(lang, { ro: 'Spațiu de date', en: 'Data Workspace', it: 'Spazio dati' })}</h1>
          <p>{activeWorkbook.title}</p>
          {status === 'restored' && <small role="status">{tr(lang, {
            ro: 'Tabel recuperat din ciorna locală', en: 'Workbook restored from local draft', it: 'Foglio recuperato dalla bozza locale',
          })}</small>}
          {status === 'saved' && <small role="status">{tr(lang, {
            ro: 'Ciornă locală salvată', en: 'Local draft saved', it: 'Bozza locale salvata',
          })}</small>}
          {status === 'unreadable' && <div role="alert">{tr(lang, {
            ro: 'Ciorna nu poate fi citită. Salvarea automată este suspendată. Modificările rămân doar în memorie.',
            en: 'Unreadable draft. Autosave is paused. Changes remain in memory only.',
            it: 'Bozza non leggibile. Salvataggio sospeso. Modifiche solo in memoria.',
          })}</div>}
          {status === 'memory' && <div role="alert">
            {tr(lang, {
              ro: 'Modificările sunt doar în memorie. Exportă fiecare foaie înainte de închidere.',
              en: 'Changes are only in memory. Export each sheet before closing.',
              it: 'Modifiche solo in memoria. Esporta ogni foglio prima di chiudere.',
            })}
            {autoSave && <button className="sp-btn is-sm" onClick={() => onWorkbookChange(activeWorkbook)}>
              {tr(lang, { ro: 'Salvează ciorna', en: 'Save draft', it: 'Salva bozza' })}
            </button>}
          </div>}
        </div>
        {workbook && <span className="desk-workspace-kind">{activeWorkbook.kind}</span>}
      </header>

      <div className="sp-work-tool-bar">
        <button type="button" className="sp-btn is-primary" disabled={busy} onClick={() => fileInputRef.current?.click()}>
          <FileSpreadsheet size={14} />
          <span>{tr(lang, { ro: 'Deschide .xlsx / .ods / .csv', en: 'Open .xlsx / .ods / .csv', it: 'Apri .xlsx / .ods / .csv' })}</span>
        </button>
        <button type="button" className="sp-btn" onClick={() => onReplace(createBlankWorkbook(lang))}>
          <FilePlus2 size={14} />
          <span>{tr(lang, { ro: 'Tabel nou', en: 'New table', it: 'Nuova tabella' })}</span>
        </button>
        <button type="button" className="sp-btn is-sm" onClick={addRow} title={tr(lang, { ro: 'Adaugă rând', en: 'Add row', it: 'Aggiungi riga' })}>
          <Rows3 size={13} />
          <span>+ {tr(lang, { ro: 'Rând', en: 'Row', it: 'Riga' })}</span>
        </button>
        <button type="button" className="sp-btn is-sm" onClick={addColumn} title={tr(lang, { ro: 'Adaugă coloană', en: 'Add column', it: 'Aggiungi colonna' })}>
          <Columns3 size={13} />
          <span>+ {tr(lang, { ro: 'Coloană', en: 'Col', it: 'Col' })}</span>
        </button>
        <button type="button" className="sp-btn is-sm" onClick={() => sortBySelectedColumn('asc')} title="Sort A→Z">
          <ArrowDownAZ size={13} />
        </button>
        <button type="button" className="sp-btn is-sm" onClick={() => sortBySelectedColumn('desc')} title="Sort Z→A">
          <ArrowUpZA size={13} />
        </button>
        <details className="desk-sheet-export">
          <summary className="sp-btn is-sm">
            <Download size={13} />
            <span>{tr(lang, { ro: 'Exportă', en: 'Export', it: 'Esporta' })}</span>
          </summary>
          <div className="desk-sheet-export-menu">
            <button type="button" onClick={handleExportCsv}>CSV · {tr(lang, { ro: 'valori calculate', en: 'calculated values', it: 'valori calcolati' })}</button>
            <button type="button" onClick={() => void handleExportPdf()}>PDF</button>
          </div>
        </details>
      </div>

      {/* Formula Bar & Quick Search */}
      <div className="desk-sheet-formulabar">
        <span className="desk-sheet-ref">{currentCellLabel}</span>
        <input
          type="text"
          className="sp-input"
          value={currentFormulaValue}
          onChange={(e) => updateCell(selectedCell.r, selectedCell.c, e.target.value)}
          placeholder={tr(lang, {
            ro: 'Valoare sau formulă (=SUM(D2:D5), =AVERAGE(B2:B10), =B2*C2)',
            en: 'Value or formula (=SUM(D2:D5), =AVERAGE(B2:B10), =B2*C2)',
            it: 'Valore o formula (=SUM(D2:D5), =AVERAGE(B2:B10), =B2*C2)',
          })}
        />
        {currentCellHasFormula && (
          <output
            className={`desk-sheet-result ${currentCellHasError ? 'is-error' : ''}`}
            aria-live="polite"
            aria-label={tr(lang, { ro: 'Rezultatul calculat', en: 'Calculated result', it: 'Risultato calcolato' })}
          >
            {currentCellResult}
          </output>
        )}
        <div className="desk-sheet-search">
          <Search size={13} />
          <input
            type="search"
            className="sp-input"
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            placeholder={tr(lang, { ro: 'Filtrează rânduri…', en: 'Filter rows…', it: 'Filtra righe…' })}
          />
        </div>
      </div>

      {/* Multi-Sheet Tabs */}
      {activeWorkbook.sheets.length > 1 && (
        <div className="desk-sheet-tabs">
          {activeWorkbook.sheets.map((sh, idx) => (
            <button
              key={sh.name + idx}
              type="button"
              className={`sp-btn is-sm ${idx === activeSheetIdx ? 'is-selected' : ''}`}
              onClick={() => setActiveSheetIdx(idx)}
            >
              {sh.name}
            </button>
          ))}
        </div>
      )}

      {/* Editable Grid */}
      <div className="desk-sheet-wrap">
        <table className="desk-sheet-table">
          <thead>
            <tr>
              <th className="desk-sheet-corner">#</th>
              {(sheet.rows[0] || []).map((_, cIdx) => (
                <th key={cIdx}>{colIndexToLetter(cIdx)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibleRowIndices.slice(0, 200).map((rIdx) => {
              const row = sheet.rows[rIdx];
              return (
                <tr key={rIdx}>
                  <td className="desk-sheet-rowhead">{rIdx + 1}</td>
                  {row.map((cell, cIdx) => {
                    const isSelected = selectedCell.r === rIdx && selectedCell.c === cIdx;
                    const displayValue = isSelected ? cell : evaluateCell(cell, sheet.rows);
                    return (
                      <td
                        key={cIdx}
                        className={[
                          isSelected ? 'is-selected' : '',
                          displayValue.startsWith('#') ? 'is-error' : '',
                          displayValue.trim() !== '' && Number.isFinite(Number(displayValue.replace(',', '.'))) ? 'is-numeric' : '',
                        ].filter(Boolean).join(' ')}
                      >
                        <input
                          type="text"
                          value={displayValue}
                          onFocus={() => setSelectedCell({ r: rIdx, c: cIdx })}
                          onChange={(e) => updateCell(rIdx, cIdx, e.target.value)}
                          aria-invalid={displayValue.startsWith('#')}
                          title={displayValue.startsWith('#') ? displayValue : undefined}
                        />
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
