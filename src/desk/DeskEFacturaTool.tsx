import { useRef, useState } from 'react';
import { Download, FileCode2, Printer } from 'lucide-react';
import { SapiraNoticeBus } from '../components/SapiraNoticeHost';
import { tr, type SapiraLanguage } from '../utils/i18n';
import { parseEFacturaXml, type ParsedEFactura } from '../utils/eFacturaParser';
import { downloadOfficeBlob, printEditorHtml } from '../utils/officeWriter';

interface DeskEFacturaToolProps {
  lang: SapiraLanguage;
  invoice: ParsedEFactura | null;
  onInvoiceChange: (inv: ParsedEFactura | null) => void;
  sourceName?: string;
  onSourceNameChange?: (name: string) => void;
  onRemember?: (name: string) => void;
}

function escapeHtml(s: string): string {
  return (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const localeFor: Record<SapiraLanguage, string> = {
  ro: 'ro-RO', en: 'en-GB', it: 'it-IT', fr: 'fr-FR', es: 'es-ES', de: 'de-DE', ar: 'ar',
};

function displayNumber(raw: string, lang: SapiraLanguage): string {
  const value = Number(raw);
  if (!raw || !Number.isFinite(value)) return raw;
  const decimals = (raw.split('.')[1] || '').length;
  return new Intl.NumberFormat(localeFor[lang], { minimumFractionDigits: decimals, maximumFractionDigits: Math.max(decimals, 2) }).format(value);
}

function displayDate(raw: string, lang: SapiraLanguage): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!match) return raw;
  return new Intl.DateTimeFormat(localeFor[lang], { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))));
}

function displayUnit(raw: string, lang: SapiraLanguage): string {
  if (raw !== 'C62') return raw;
  return tr(lang, { ro: 'buc.', en: 'units', it: 'unità' });
}

function invoiceToHtml(inv: ParsedEFactura, lang: SapiraLanguage): string {
  const rows = inv.lines
    .map(
      (l) => `<tr>
        <td>${l.index}</td>
        <td>${escapeHtml(l.name)}</td>
        <td style="text-align:right">${escapeHtml(displayNumber(l.quantity, lang))} ${escapeHtml(displayUnit(l.unit, lang))}</td>
        <td style="text-align:right">${escapeHtml(displayNumber(l.unitPrice, lang))}</td>
        <td style="text-align:right">${escapeHtml(displayNumber(l.vatPercent, lang))}%</td>
        <td style="text-align:right"><strong>${escapeHtml(displayNumber(l.lineTotal, lang))}</strong></td>
      </tr>`
    )
    .join('');

  return `
    <style>
      .invoice-paper { background:#fff; color:#202020; font:11pt/1.45 Arial,sans-serif; }
      .invoice-paper h1 { color:#202020; font:24pt/1.15 Georgia,serif; border-bottom:2px solid #b51647; padding-bottom:10pt; }
      .invoice-paper .invoice-meta, .invoice-paper .invoice-parties { color:#555; }
      .invoice-paper .invoice-parties { display:flex; gap:16pt; margin:18pt 0; }
      .invoice-paper .invoice-party { flex:1; border:1px solid #ddd; padding:12pt; }
      .invoice-paper .invoice-lines { margin:16pt 0; }
      .invoice-paper .invoice-lines th { background:#f4f2ed; color:#202020; }
      .invoice-paper .invoice-lines td { background:#fff; color:#202020; }
      .invoice-paper .invoice-lines tbody tr:nth-child(even) td { background:#fafafa; }
      .invoice-paper th,.invoice-paper td { border:1px solid #ddd; padding:7pt; }
      .invoice-paper .invoice-total { text-align:right; color:#202020; }
      .invoice-paper .invoice-grand { color:#b51647; font-size:13pt; }
      .invoice-paper .invoice-notes { border-top:1px solid #ddd; margin-top:18pt; padding-top:8pt; color:#555; }
      @media print { .invoice-paper { print-color-adjust:exact; -webkit-print-color-adjust:exact; } .invoice-paper .invoice-lines { break-inside:auto; } .invoice-paper tr { break-inside:avoid; } }
    </style>
    <main class="invoice-paper">
    <h1>${tr(lang, { ro: 'Factură electronică', en: 'Electronic Invoice', it: 'Fattura Elettronica' })} #${escapeHtml(inv.invoiceId)}</h1>
    <p class="invoice-meta"><strong>${tr(lang, { ro: 'Data emiterii:', en: 'Issue Date:', it: 'Data emissione:' })}</strong> ${escapeHtml(displayDate(inv.issueDate, lang))}
    ${inv.dueDate ? ` · <strong>${tr(lang, { ro: 'Scadență:', en: 'Due Date:', it: 'Scadenza:' })}</strong> ${escapeHtml(displayDate(inv.dueDate, lang))}` : ''}
    · <strong>${tr(lang, { ro: 'Monedă:', en: 'Currency:', it: 'Valuta:' })}</strong> ${escapeHtml(inv.currency)}</p>
    <table><tbody>
      <tr>
        <td class="invoice-party" style="width:50%;vertical-align:top">
          <strong>${tr(lang, { ro: 'FURNIZOR', en: 'SUPPLIER', it: 'FORNITORE' })}</strong><br/>
          <strong>${escapeHtml(inv.supplier.name)}</strong><br/>
          ${inv.supplier.taxId ? `CUI / VAT: ${escapeHtml(inv.supplier.taxId)}<br/>` : ''}
          ${inv.supplier.regNo ? `${tr(lang, { ro: 'Identificator juridic:', en: 'Legal identifier:', it: 'Identificativo giuridico:' })} ${escapeHtml(inv.supplier.regNo)}<br/>` : ''}
          ${escapeHtml(inv.supplier.address)}
          ${inv.supplier.iban ? `<br/>IBAN: ${escapeHtml(inv.supplier.iban)}` : ''}
        </td>
        <td class="invoice-party" style="width:50%;vertical-align:top">
          <strong>${tr(lang, { ro: 'CLIENT', en: 'CUSTOMER', it: 'CLIENTE' })}</strong><br/>
          <strong>${escapeHtml(inv.customer.name)}</strong><br/>
          ${inv.customer.taxId ? `CUI / VAT: ${escapeHtml(inv.customer.taxId)}<br/>` : ''}
          ${inv.customer.regNo ? `${tr(lang, { ro: 'Identificator juridic:', en: 'Legal identifier:', it: 'Identificativo giuridico:' })} ${escapeHtml(inv.customer.regNo)}<br/>` : ''}
          ${escapeHtml(inv.customer.address)}
        </td>
      </tr>
    </tbody></table>
    <table class="invoice-lines">
      <thead><tr>
        <th>#</th>
        <th>${tr(lang, { ro: 'Descriere', en: 'Description', it: 'Descrizione' })}</th>
        <th>${tr(lang, { ro: 'Cant.', en: 'Qty', it: 'Qtà' })}</th>
        <th>${tr(lang, { ro: 'Preț unitar', en: 'Unit Price', it: 'Prezzo' })}</th>
        <th>TVA</th>
        <th>${tr(lang, { ro: 'Valoare', en: 'Amount', it: 'Importo' })}</th>
      </tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <p class="invoice-total">
      ${inv.subtotal ? `${tr(lang, { ro: 'Bază impozabilă:', en: 'Subtotal:', it: 'Imponibile:' })} <strong>${escapeHtml(displayNumber(inv.subtotal, lang))} ${escapeHtml(inv.currency)}</strong><br/>` : ''}
      ${inv.taxTotal ? `TVA: <strong>${escapeHtml(displayNumber(inv.taxTotal, lang))} ${escapeHtml(inv.currency)}</strong><br/>` : ''}
      ${tr(lang, { ro: 'TOTAL DE PLATĂ:', en: 'TOTAL DUE:', it: 'TOTALE DA PAGARE:' })} <strong class="invoice-grand">${escapeHtml(displayNumber(inv.payableTotal, lang))} ${escapeHtml(inv.currency)}</strong>
    </p>
    ${inv.notes.length ? `<section class="invoice-notes"><h2>${tr(lang, { ro: 'Note', en: 'Notes', it: 'Note' })}</h2>${inv.notes.map((note) => `<p>${escapeHtml(note)}</p>`).join('')}</section>` : ''}
    </main>
  `;
}

export function DeskEFacturaTool({ lang, invoice, onInvoiceChange, sourceName, onSourceNameChange, onRemember }: DeskEFacturaToolProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [fileError, setFileError] = useState('');

  const handlePick = async (file: File) => {
    setBusy(true);
    setFileError('');
    try {
      const parsed = await parseEFacturaXml(file);
      onInvoiceChange(parsed);
      onSourceNameChange?.(file.name);
      onRemember?.(file.name);
      SapiraNoticeBus.show(
        tr(lang, {
          ro: `Factură #${parsed.invoiceId} încărcată (${parsed.standard}).`,
          en: `Loaded invoice #${parsed.invoiceId} (${parsed.standard}).`,
          it: `Fattura #${parsed.invoiceId} caricata (${parsed.standard}).`,
        }),
        'success'
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      setFileError(message === 'Unsupported XML invoice'
        ? tr(lang, { ro: 'Format XML nesuportat. Sunt acceptate UBL e-Factura și FatturaPA.', en: 'Unsupported XML format. UBL e-Invoice and FatturaPA are supported.', it: 'Formato XML non supportato. Sono supportati UBL e FatturaPA.' })
        : tr(lang, { ro: 'Fișier XML invalid sau incomplet. Verifică sursa și încearcă din nou.', en: 'Invalid or incomplete XML file. Check the source and try again.', it: 'File XML non valido o incompleto. Controlla il file e riprova.' }));
      SapiraNoticeBus.show(
        tr(lang, {
          ro: 'XML-ul nu a putut fi interpretat ca e-Factura UBL sau FatturaPA.',
          en: 'Could not interpret this XML as a UBL e-Invoice or FatturaPA.',
          it: 'Impossibile interpretare l’XML come fattura UBL o FatturaPA.',
        }),
        'warning'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleExportCsv = () => {
    if (!invoice) return;
    const header = ['#', 'Description', 'Qty', 'Unit', 'UnitPrice', 'VAT%', 'LineTotal'].join(',');
    const rows = invoice.lines.map((l) =>
      [
        l.index,
        `"${l.name.replace(/"/g, '""')}"`,
        l.quantity,
        l.unit,
        l.unitPrice,
        l.vatPercent,
        l.lineTotal,
      ].join(',')
    );
    const blob = new Blob(['\uFEFF' + [header, ...rows].join('\r\n')], { type: 'text/csv;charset=utf-8' });
    downloadOfficeBlob(blob, `eFactura-${invoice.invoiceId || 'export'}.csv`);
  };

  return (
    <section className="desk-panel-surface">
      <input
        ref={inputRef}
        type="file"
        accept=".xml,application/xml,text/xml"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void handlePick(f);
        }}
      />

      <header className="desk-workspace-heading">
        <div>
          <h1>{tr(lang, { ro: 'Studio e-Factura', en: 'Invoice Studio', it: 'Studio Fattura' })}</h1>
          <p>{tr(lang, { ro: 'Previzualizare locală a XML-urilor UBL și FatturaPA.', en: 'Local preview for UBL and FatturaPA XML files.', it: 'Anteprima locale di XML UBL e FatturaPA.' })}</p>
        </div>
        {invoice && <span className="desk-workspace-kind">{invoice.standard}</span>}
      </header>

      <div className="sp-work-tool-bar">
        <button type="button" className="sp-btn is-primary" disabled={busy} onClick={() => inputRef.current?.click()}>
          <FileCode2 size={14} />
          <span>{tr(lang, { ro: 'Deschide e-Factura (.xml)', en: 'Open e-Invoice (.xml)', it: 'Apri FatturaPA / UBL (.xml)' })}</span>
        </button>
        {invoice && (
          <>
            <button
              type="button"
              className="sp-btn is-primary"
              onClick={() => printEditorHtml(invoiceToHtml(invoice, lang), `eFactura-${invoice.invoiceId}`)}
            >
              <Printer size={14} />
              <span>{tr(lang, { ro: 'Tipărește / Salvează PDF', en: 'Print / Save PDF', it: 'Stampa / Salva PDF' })}</span>
            </button>
            <button type="button" className="sp-btn" onClick={handleExportCsv}>
              <Download size={14} />
              <span>CSV</span>
            </button>
          </>
        )}
        {busy && <span className="desk-invoice-status" role="status">{tr(lang, { ro: 'Se citește XML-ul…', en: 'Reading XML…', it: 'Lettura XML…' })}</span>}
        {fileError && invoice && <span className="desk-invoice-error" role="alert">{fileError}</span>}
      </div>

      {!invoice ? (
        <div
          className="sp-work-empty desk-invoice-empty"
        >
          <FileCode2 size={32} />
          <p>
            {tr(lang, {
              ro: 'Încarcă orice fișier XML ANAF e-Factura (UBL 2.1) sau FatturaPA pentru vizualizare curată și export PDF — 100% offline.',
              en: 'Open any UBL 2.1 e-Invoice or Italian FatturaPA XML file for a clean offline invoice view and PDF print.',
              it: 'Apri qualsiasi file XML FatturaPA o UBL 2.1 per visualizzazione pulita e stampa PDF 100% offline.',
            })}
          </p>
          {fileError && <p className="desk-invoice-error" role="alert">{fileError}</p>}
          <button type="button" className="sp-btn is-primary" onClick={() => inputRef.current?.click()} disabled={busy}>
            {tr(lang, { ro: 'Deschide XML', en: 'Open XML', it: 'Apri XML' })}
          </button>
        </div>
      ) : (
        <div className="desk-invoice-layout">
          <aside className="desk-invoice-sidebar" aria-label={tr(lang, { ro: 'Date factură', en: 'Invoice details', it: 'Dettagli fattura' })}>
            <small>{tr(lang, { ro: 'Fișier local', en: 'Local file', it: 'File locale' })}</small>
            <strong className="desk-invoice-source" title={sourceName}>{sourceName || tr(lang, { ro: 'Nume indisponibil', en: 'Name unavailable', it: 'Nome non disponibile' })}</strong>
            <span className="desk-workspace-kind">{invoice.standard}</span>
            <dl>
              <div><dt>{tr(lang, { ro: 'Număr', en: 'Number', it: 'Numero' })}</dt><dd>{invoice.invoiceId || '—'}</dd></div>
              <div><dt>{tr(lang, { ro: 'Data emiterii', en: 'Issue date', it: 'Data emissione' })}</dt><dd>{displayDate(invoice.issueDate, lang) || '—'}</dd></div>
              <div><dt>{tr(lang, { ro: 'Scadență', en: 'Due date', it: 'Scadenza' })}</dt><dd>{displayDate(invoice.dueDate, lang) || '—'}</dd></div>
              <div><dt>{tr(lang, { ro: 'Monedă', en: 'Currency', it: 'Valuta' })}</dt><dd>{invoice.currency || '—'}</dd></div>
            </dl>
            <div className="desk-invoice-sidebar-party">
              <small>{tr(lang, { ro: 'Furnizor', en: 'Supplier', it: 'Fornitore' })}</small>
              <strong>{invoice.supplier.name || '—'}</strong>
              <span>{invoice.supplier.taxId ? `CUI / VAT: ${invoice.supplier.taxId}` : '—'}</span>
              {invoice.supplier.regNo && <span>{tr(lang, { ro: 'Identificator juridic', en: 'Legal identifier', it: 'Identificativo giuridico' })}: {invoice.supplier.regNo}</span>}
            </div>
            <div className="desk-invoice-sidebar-party">
              <small>{tr(lang, { ro: 'Client', en: 'Customer', it: 'Cliente' })}</small>
              <strong>{invoice.customer.name || '—'}</strong>
              <span>{invoice.customer.taxId ? `CUI / VAT: ${invoice.customer.taxId}` : '—'}</span>
              {invoice.customer.regNo && <span>{tr(lang, { ro: 'Identificator juridic', en: 'Legal identifier', it: 'Identificativo giuridico' })}: {invoice.customer.regNo}</span>}
            </div>
          </aside>
          <div className="desk-invoice-sheet">
          <div className="desk-invoice-header">
            <div>
              <h2>{tr(lang, { ro: 'Factură', en: 'Invoice', it: 'Fattura' })} #{invoice.invoiceId || '—'}</h2>
            </div>
            <div className="desk-invoice-dates">
              <span>{tr(lang, { ro: 'Emisă:', en: 'Issued:', it: 'Emessa:' })} <strong>{displayDate(invoice.issueDate, lang) || '—'}</strong></span>
              {invoice.dueDate && (
                <span>{tr(lang, { ro: 'Scadență:', en: 'Due:', it: 'Scadenza:' })} <strong>{displayDate(invoice.dueDate, lang)}</strong></span>
              )}
              <span>{tr(lang, { ro: 'Monedă:', en: 'Currency:', it: 'Valuta:' })} <strong>{invoice.currency}</strong></span>
            </div>
          </div>

          <div className="desk-invoice-parties">
            <div className="desk-invoice-party">
              <small>{tr(lang, { ro: 'Furnizor', en: 'Supplier', it: 'Fornitore' })}</small>
              <strong>{invoice.supplier.name || '—'}</strong>
              {invoice.supplier.taxId && <span>CUI / VAT: {invoice.supplier.taxId}</span>}
              {invoice.supplier.regNo && <span>{tr(lang, { ro: 'Identificator juridic:', en: 'Legal identifier:', it: 'Identificativo giuridico:' })} {invoice.supplier.regNo}</span>}
              {invoice.supplier.address && <span>{invoice.supplier.address}</span>}
              {invoice.supplier.iban && <span>IBAN: {invoice.supplier.iban}</span>}
            </div>
            <div className="desk-invoice-party">
              <small>{tr(lang, { ro: 'Client', en: 'Customer', it: 'Cliente' })}</small>
              <strong>{invoice.customer.name || '—'}</strong>
              {invoice.customer.taxId && <span>CUI / VAT: {invoice.customer.taxId}</span>}
              {invoice.customer.regNo && <span>{tr(lang, { ro: 'Identificator juridic:', en: 'Legal identifier:', it: 'Identificativo giuridico:' })} {invoice.customer.regNo}</span>}
              {invoice.customer.address && <span>{invoice.customer.address}</span>}
            </div>
          </div>

          <div className="desk-sheet-wrap">
            <table className="desk-invoice-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>{tr(lang, { ro: 'Produs / Serviciu', en: 'Description', it: 'Descrizione' })}</th>
                  <th>{tr(lang, { ro: 'Cant.', en: 'Qty', it: 'Qtà' })}</th>
                  <th>{tr(lang, { ro: 'Preț unitar', en: 'Unit Price', it: 'Prezzo' })}</th>
                  <th>TVA</th>
                  <th>{tr(lang, { ro: 'Valoare', en: 'Amount', it: 'Importo' })}</th>
                </tr>
              </thead>
              <tbody>
                {invoice.lines.map((line) => (
                  <tr key={line.index}>
                    <td>{line.index}</td>
                    <td>{line.name}</td>
                    <td title={`${line.quantity} ${line.unit}`}>{displayNumber(line.quantity, lang)} {displayUnit(line.unit, lang)}</td>
                    <td title={line.unitPrice}>{displayNumber(line.unitPrice, lang)}</td>
                    <td title={line.vatPercent}>{line.vatPercent !== '' ? `${displayNumber(line.vatPercent, lang)}%` : '—'}</td>
                    <td title={line.lineTotal}><strong>{displayNumber(line.lineTotal, lang)}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="desk-invoice-totals">
            {invoice.subtotal && (
              <div>
                <span>{tr(lang, { ro: 'Bază impozabilă', en: 'Subtotal', it: 'Imponibile' })}</span>
                <strong title={invoice.subtotal}>{displayNumber(invoice.subtotal, lang)}{invoice.currency ? ` ${invoice.currency}` : ''}</strong>
              </div>
            )}
            {invoice.taxTotal && (
              <div>
                <span>TVA</span>
                <strong title={invoice.taxTotal}>{displayNumber(invoice.taxTotal, lang)}{invoice.currency ? ` ${invoice.currency}` : ''}</strong>
              </div>
            )}
            <div className="is-grand">
              <span>{tr(lang, { ro: 'Total de plată', en: 'Total Due', it: 'Totale da pagare' })}</span>
              <strong title={invoice.payableTotal}>{displayNumber(invoice.payableTotal, lang) || '—'}{invoice.currency ? ` ${invoice.currency}` : ''}</strong>
            </div>
          </div>
          {invoice.notes.length > 0 && (
            <section className="desk-invoice-notes">
              <h3>{tr(lang, { ro: 'Note', en: 'Notes', it: 'Note' })}</h3>
              {invoice.notes.map((note, index) => <p key={`${index}-${note}`}>{note}</p>)}
            </section>
          )}
          </div>
        </div>
      )}
    </section>
  );
}
