import { DeskAppearance } from './DeskAppearance';
import { useEffect, useState } from 'react';
import { Palette, Ruler, ShieldCheck, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { SapiraNoticeBus } from '../components/SapiraNoticeHost';
import {
  SAPIRA_LANGUAGES,
  tr,
  type SapiraLanguage,
} from '../utils/i18n';
import type { SapiraSettings } from '../utils/settings';
import type { DeskExportPref, DeskPaperPref, DeskPreferences, DeskRulerUnit } from './deskPreferences';

interface DeskSettingsModalProps {
  open: boolean;
  settings: Pick<SapiraSettings,'interfaceMode'|'language'>;
  prefs: DeskPreferences;
  onSetMode: (mode: SapiraSettings['interfaceMode']) => void;
  onSetLanguage: (language: SapiraLanguage) => void;
  onUpdatePref: <K extends keyof DeskPreferences>(key: K, value: DeskPreferences[K]) => void;
  onClearRecents: () => void;
  onClearDraft: () => boolean;
  onClearPaletteHistory?: () => void;
  onClose: () => void;
}

type SettingsTab = 'appearance' | 'editor' | 'privacy';

const FONT_CHOICES = [
  { label: 'Instrument Serif (Sapira)', value: "'Instrument Serif', Georgia, serif" },
  { label: 'Plus Jakarta Sans (Sapira)', value: "'Plus Jakarta Sans', system-ui, sans-serif" },
  { label: 'Outfit Sans (Sapira)', value: "'Outfit', system-ui, sans-serif" },
  { label: 'JetBrains Mono (Sapira)', value: "'JetBrains Mono', ui-monospace, monospace" },
  { label: 'Georgia (Editorial)', value: "Georgia, 'Times New Roman', serif" },
  { label: 'Palatino (Literar)', value: "'Palatino Linotype', 'Book Antiqua', Palatino, serif" },
  { label: 'Baskerville (Clasic)', value: "Baskerville, 'Baskerville Old Face', Georgia, serif" },
  { label: 'Times New Roman (Formal)', value: "'Times New Roman', Times, serif" },
  { label: 'Helvetica Neue (Business)', value: "'Helvetica Neue', Arial, sans-serif" },
];

export function DeskSettingsModal({
  open,
  settings,
  prefs,
  onSetMode,
  onSetLanguage,
  onUpdatePref,
  onClearRecents,
  onClearDraft,
  onClearPaletteHistory,
  onClose,
}: DeskSettingsModalProps) {
  const [identity, setIdentity] = useState<{ standaloneDesk: boolean; version: string } | null>(null);
  useEffect(() => {
    if (open) void window.sapira?.getAppIdentity?.().then(setIdentity).catch(() => setIdentity(null));
  }, [open]);
  const [tab, setTab] = useState<SettingsTab>('appearance');
  const lang: SapiraLanguage = settings.language;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="desk-modal-backdrop" role="dialog" aria-modal="true" aria-label={tr(lang,{ro:'Setări Sapira Desk',en:'Sapira Desk Settings',it:'Impostazioni Sapira Desk'})} onMouseDown={onClose}>
      <div className="desk-settings-modal" onMouseDown={(e) => e.stopPropagation()}>
        <header className="desk-settings-head">
          <div className="desk-settings-title">
            <SlidersHorizontal size={17} />
            <h2>{tr(lang, { ro: 'Setări Sapira Desk', en: 'Sapira Desk Settings', it: 'Impostazioni Sapira Desk' })}</h2>
          </div>
          <button type="button" className="sp-close" onClick={onClose} aria-label={tr(lang,{ro:'Închide',it:'Chiudi',en:'Close'})}>
            <X size={16} />
          </button>
        </header>

        <div className="desk-settings-tabs" role="tablist">
          <button type="button" className={`desk-settings-tab ${tab === 'appearance' ? 'is-active' : ''}`} onClick={() => setTab('appearance')}>
            <Palette size={14} />
            <span>{tr(lang, { ro: 'Aspect & Limbă', en: 'Appearance & Language', it: 'Aspetto e Lingua' })}</span>
          </button>
          <button type="button" className={`desk-settings-tab ${tab === 'editor' ? 'is-active' : ''}`} onClick={() => setTab('editor')}>
            <Ruler size={14} />
            <span>{tr(lang, { ro: 'Editor & Rigle', en: 'Editor & Rulers', it: 'Editor e Righelli' })}</span>
          </button>
          <button type="button" className={`desk-settings-tab ${tab === 'privacy' ? 'is-active' : ''}`} onClick={() => setTab('privacy')}>
            <ShieldCheck size={14} />
            <span>{tr(lang, { ro: 'Date & Confidențialitate', en: 'Data & Privacy', it: 'Dati e Privacy' })}</span>
          </button>
        </div>

        <div className="desk-settings-body">
          {tab === 'appearance' && (
            <>
              <div className="desk-set-block">
                <strong>{tr(lang,{ro:'Mod interfață',it:'Modalità interfaccia',en:'Interface mode'})}</strong>
                <DeskAppearance mode={settings.interfaceMode} language={lang} onChange={onSetMode}/>
              </div>

              <div className="desk-set-row">
                <div>
                  <strong>{tr(lang, { ro: 'Limbă interfață', en: 'Interface Language', it: 'Lingua interfaccia' })}</strong>
                  <small>{tr(lang, { ro: 'Include suport complet RTL pentru limba arabă.', en: 'Includes full RTL support for Arabic.', it: 'Include supporto completo RTL per l’arabo.' })}</small>
                </div>
                <select
                  className="desk-select"
                  value={settings.language}
                  onChange={(e) => onSetLanguage(e.target.value as SapiraLanguage)}
                >
                  {SAPIRA_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>{l.label}</option>
                  ))}
                </select>
              </div>
            </>
          )}

          {tab === 'editor' && (
            <>
              <div className="desk-set-row">
                <div>
                  <strong>{tr(lang, { ro: 'Rigle orizontale și verticale', en: 'Horizontal & Vertical Rulers', it: 'Righelli orizzontali e verticali' })}</strong>
                  <small>{tr(lang, { ro: 'Afișează riglele cu mânere de margini în modul Pagină A4.', en: 'Show interactive margin rulers in A4 Page View.', it: 'Mostra i righelli interattivi nella vista Pagina A4.' })}</small>
                </div>
                <button
                  type="button"
                  className={`desk-switch ${prefs.showRulers ? 'is-on' : ''}`}
                  aria-pressed={prefs.showRulers}
                  onClick={() => onUpdatePref('showRulers', !prefs.showRulers)}
                >
                  <span />
                </button>
              </div>

              <div className="desk-set-row">
                <div>
                  <strong>{tr(lang, { ro: 'Unitate de măsură rigle', en: 'Ruler Unit', it: 'Unità righello' })}</strong>
                  <small>{tr(lang, { ro: 'Centimetri (standard european A4) sau Inci.', en: 'Centimeters (European A4) or Inches.', it: 'Centimetri (standard A4) o Pollici.' })}</small>
                </div>
                <div className="desk-seg-control">
                  {(['cm', 'in'] as DeskRulerUnit[]).map((u) => (
                    <button
                      key={u}
                      type="button"
                      className={prefs.rulerUnit === u ? 'is-active' : ''}
                      onClick={() => onUpdatePref('rulerUnit', u)}
                    >
                      {u}
                    </button>
                  ))}
                </div>
              </div>

              <div className="desk-set-row">
                <div>
                  <strong>{tr(lang, { ro: 'Font implicit documente', en: 'Default Document Font', it: 'Font predefinito' })}</strong>
                  <small>{tr(lang, { ro: 'Folosit pentru documentele noi.', en: 'Used for newly created documents.', it: 'Usato per i nuovi documenti.' })}</small>
                </div>
                <select
                  className="desk-select"
                  value={prefs.defaultFont}
                  onChange={(e) => onUpdatePref('defaultFont', e.target.value)}
                >
                  {FONT_CHOICES.map((f) => (
                    <option key={f.value} value={f.value}>{f.label}</option>
                  ))}
                </select>
              </div>

              <div className="desk-set-row">
                <div>
                  <strong>{tr(lang, { ro: 'Hârtie implicită', en: 'Default Paper Theme', it: 'Tema carta predefinito' })}</strong>
                </div>
                <select
                  className="desk-select"
                  value={prefs.defaultPaper}
                  onChange={(e) => onUpdatePref('defaultPaper', e.target.value as DeskPaperPref)}
                >
                  <option value="white">{tr(lang, { ro: 'Alb', en: 'White', it: 'Bianco' })}</option>
                  <option value="sepia">Sepia</option>
                  <option value="night">{tr(lang, { ro: 'Noapte', en: 'Night', it: 'Notte' })}</option>
                  <option value="auto">Auto</option>
                </select>
              </div>

              <div className="desk-set-row">
                <div>
                  <strong>{tr(lang, { ro: 'Format salvare rapidă (Ctrl+S)', en: 'Quick Save Format (Ctrl+S)', it: 'Formato salvataggio rapido (Ctrl+S)' })}</strong>
                </div>
                <div className="desk-seg-control">
                  {(['DOCX', 'ODT', 'RTF', 'MD'] as DeskExportPref[]).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      className={prefs.defaultExportFormat === fmt ? 'is-active' : ''}
                      onClick={() => onUpdatePref('defaultExportFormat', fmt)}
                    >
                      .{fmt.toLowerCase()}
                    </button>
                  ))}
                </div>
              </div>

              <div className="desk-set-row">
                <div>
                  <strong>{tr(lang, { ro: 'Verificare ortografică', en: 'Spellcheck', it: 'Controllo ortografico' })}</strong>
                </div>
                <button
                  type="button"
                  className={`desk-switch ${prefs.spellCheck ? 'is-on' : ''}`}
                  aria-pressed={prefs.spellCheck}
                  onClick={() => onUpdatePref('spellCheck', !prefs.spellCheck)}
                >
                  <span />
                </button>
              </div>

              <div className="desk-set-row">
                <div>
                  <strong>{tr(lang, { ro: 'Auto-salvare ciornă locală', en: 'Auto-save local draft', it: 'Salvataggio automatico bozza locale' })}</strong>
                  <small>{tr(lang, { ro: 'Câte o ciornă pentru Documente și Tabele. Tabel nou permite ștergerea ciornei tabelului.', en: 'One draft each for Documents and Sheets. Use New table to discard the workbook draft.', it: 'Una bozza per Documenti e una per Fogli. Usa Nuova tabella per eliminare la bozza del foglio.' })}</small>
                </div>
                <button
                  type="button"
                  className={`desk-switch ${prefs.autoSaveDraft ? 'is-on' : ''}`}
                  aria-pressed={prefs.autoSaveDraft}
                  onClick={() => onUpdatePref('autoSaveDraft', !prefs.autoSaveDraft)}
                >
                  <span />
                </button>
              </div>

              <div className="desk-set-row">
                <div>
                  <strong>{tr(lang, { ro: 'Istoric paletă de comenzi', en: 'Command Palette history', it: 'Cronologia tavolozza comandi' })}</strong>
                  <small>{tr(lang, { ro: 'Păstrează local ultimele comenzi folosite (fără conținut din documente).', en: 'Keeps recent command IDs locally (no document content stored).', it: 'Memorizza localmente gli ultimi comandi usati (senza contenuti dei documenti).' })}</small>
                </div>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  {onClearPaletteHistory && (
                    <button type="button" className="sp-btn is-sm" onClick={onClearPaletteHistory}>
                      {tr(lang, { ro: 'Șterge', en: 'Clear', it: 'Cancella' })}
                    </button>
                  )}
                  <button
                    type="button"
                    className={`desk-switch ${prefs.commandPaletteHistory ? 'is-on' : ''}`}
                    aria-pressed={prefs.commandPaletteHistory}
                    onClick={() => {
                      const nextVal = !prefs.commandPaletteHistory;
                      onUpdatePref('commandPaletteHistory', nextVal);
                      if (!nextVal) onClearPaletteHistory?.();
                    }}
                  >
                    <span />
                  </button>
                </div>
              </div>
            </>
          )}

          {tab === 'privacy' && (
            <>
              <div className="desk-about-suite-card">
                <img src="./sapira-suite-logo.png" alt="Sapira Suite" className="desk-suite-logo" />
                <div>
                  <strong>Sapira Suite · Sapira Desk{identity && ' · ' + identity.version}</strong>
                  <small style={{ display: 'block', color: 'var(--sp-muted)' }}>
                    {tr(lang, {
                      ro: 'Creat de Sapira Dev · Dezvoltator Valentin Borșan',
                      en: 'Created by Sapira Dev · Developer Valentin Borșan',
                      it: 'Creato da Sapira Dev · Sviluppatore Valentin Borșan',
                    })}
                  </small>
                </div>
              </div>

              {identity && <p className="desk-privacy-copy">
                {identity.standaloneDesk ? tr(lang, {
                  ro: 'Profil separat Sapira Desk. Pentru a aduce o carte din Player, exportă proiectul .spb din biblioteca veche și alege Importă .spb în Cărți. Ciornele și sesiunile Scan rămân în profilul inițial.',
                  en: 'Separate Sapira Desk profile. To transfer a book from Player, export its .spb project from the old library and choose Import .spb in Books. Drafts and Scan sessions stay in their original profile.',
                  it: 'Profilo separato Sapira Desk. Per trasferire un libro da Player, esporta il progetto .spb dalla vecchia libreria e scegli Importa .spb in Libri. Bozze e sessioni Scan restano nel profilo originale.',
                }) : tr(lang, {
                  ro: 'Profil Sapira Media Player. Exportă cărțile ca .spb pentru a le transfera în aplicația Sapira Desk.',
                  en: 'Sapira Media Player profile. Export books as .spb to transfer them to Sapira Desk.',
                  it: 'Profilo Sapira Media Player. Esporta i libri come .spb per trasferirli in Sapira Desk.',
                })}
              </p>}

              <p className="desk-privacy-copy">
                <ShieldCheck size={14} style={{ verticalAlign: 'middle', marginRight: 6, color: 'var(--sp-on)' }} />
                {tr(lang, {
                  ro: 'Toate documentele (PDF, EPUB, DOCX, ODT, RTF, XLSX, ODS, e-Factura XML) sunt procesate 100% local pe calculatorul tău. Sapira Desk nu trimite fișiere în cloud, nu colectează telemetrie și nu necesită cont.',
                  en: 'All documents (PDF, EPUB, DOCX, ODT, RTF, XLSX, ODS, e-Invoice XML) are processed 100% locally on your computer. Sapira Desk never uploads files, collects zero telemetry, and requires no account.',
                  it: 'Tutti i documenti (PDF, EPUB, DOCX, ODT, RTF, XLSX, ODS, FatturaPA XML) vengono elaborati al 100% in locale. Zero cloud, zero telemetria, nessun account richiesto.',
                })}
              </p>

              <div className="desk-set-row">
                <div>
                  <strong>{tr(lang, { ro: 'Documente recente', en: 'Recent Documents', it: 'Documenti recenti' })}</strong>
                  <small>{tr(lang, { ro: 'Șterge lista de fișiere deschise recent.', en: 'Clear the recently opened files list.', it: 'Cancella l’elenco dei file recenti.' })}</small>
                </div>
                <button
                  type="button"
                  className="sp-btn is-sm"
                  onClick={() => {
                    onClearRecents();
                    SapiraNoticeBus.show(tr(lang, { ro: 'Lista de recente a fost curățată.', en: 'Recent list cleared.', it: 'Elenco recenti svuotato.' }), 'success');
                  }}
                >
                  <Trash2 size={13} />
                  <span>{tr(lang, { ro: 'Curăță', en: 'Clear', it: 'Pulisci' })}</span>
                </button>
              </div>

              <div className="desk-set-row">
                <div>
                  <strong>{tr(lang, { ro: 'Ciornă salvată local', en: 'Saved Local Draft', it: 'Bozza salvata localmente' })}</strong>
                  <small>{tr(lang, { ro: 'Elimină ciorna auto-salvată din editor.', en: 'Remove the auto-saved editor draft.', it: 'Rimuovi la bozza salvata automaticamente.' })}</small>
                </div>
                <button
                  type="button"
                  className="sp-btn is-sm"
                  onClick={() => {
                    if (!window.confirm(tr(lang, {
                      ro: 'Ștergi ciorna locală? Documentul deschis rămâne în memorie.',
                      en: 'Delete the local draft? The open document stays in memory.',
                      it: 'Eliminare la bozza locale? Il documento aperto resta in memoria.',
                    })) || !onClearDraft()) return;
                    SapiraNoticeBus.show(tr(lang, { ro: 'Ciorna locală a fost ștearsă.', en: 'Local draft cleared.', it: 'Bozza locale eliminata.' }), 'success');
                  }}
                >
                  <Trash2 size={13} />
                  <span>{tr(lang, { ro: 'Șterge', en: 'Delete', it: 'Elimina' })}</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
