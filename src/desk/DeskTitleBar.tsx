import { DeskAppearance } from './DeskAppearance';
import { subscribeDeskMenuCommand } from './deskMenuBridge';
import { memo, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Library,
  Check,
  ChevronDown,
  ChevronRight,
  Globe,
  Info,
  Keyboard,
  LayoutGrid,
  Printer,
  ScanLine,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Moon,
  Type,
  X,
} from 'lucide-react';
import {
  SAPIRA_LANGUAGES,
  tr,
  type SapiraInterfaceMode,
  type SapiraLanguage,
} from '../utils/i18n';

export type DeskSection = 'home' | 'office' | 'books' | 'presentations' | 'scan' | 'print' | 'design' | 'sheets' | 'invoice' | 'tools' | 'compare';

interface DeskTitleBarProps {
  section: DeskSection;
  onSelectSection: (section: DeskSection) => void;
  language: SapiraLanguage;
  interfaceMode: SapiraInterfaceMode;
  onOpenPdf?: () => void;
  onOpenEpub?: () => void;
  onOpenSettings: () => void;
  onOpenFontStudio: () => void;
  onOpenCommandPalette?: () => void;
  onSetMode: (mode: SapiraInterfaceMode) => void;
  onSetLanguage: (lang: SapiraLanguage) => void;
}

export const DeskTitleBar = memo(function DeskTitleBar({
  section,
  onSelectSection,
  language,
  interfaceMode,
  onOpenSettings,
  onOpenFontStudio,
  onOpenCommandPalette,
  onSetMode,
  onSetLanguage,
}: DeskTitleBarProps) {
  const [studioOpen, setStudioOpen] = useState(false);
  const [studioView, setStudioView] = useState<'main' | 'language' | 'shortcuts' | 'about'>('main');
  const studioRef = useRef<HTMLDivElement | null>(null);
  const isMac = typeof window !== 'undefined' && window.sapira?.platform === 'darwin';

  const trigger = useRef<HTMLButtonElement>(null);
  const closeStudio = () => {
    setStudioOpen(false);
    setStudioView('main');
    trigger.current?.focus({preventScroll:true});
  };
  const currentLangObj = SAPIRA_LANGUAGES.find((l) => l.code === language) ?? SAPIRA_LANGUAGES[0];

  useEffect(() => subscribeDeskMenuCommand((cmd) => {
    if (cmd === 'app.about') {
      setStudioView('about');
      setStudioOpen(true);
    } else if (cmd === 'help.shortcuts') {
      setStudioView('shortcuts');
      setStudioOpen(true);
    }
  }), []);

  useEffect(() => {
    if (!studioOpen) return;
    const onDown = (e: MouseEvent) => {
      if (studioRef.current && !studioRef.current.contains(e.target as Node)) {
        closeStudio();
        // Preserve the click target when focus moves to another control.
        requestAnimationFrame(() => {
          if (document.activeElement === document.body) trigger.current?.focus({preventScroll:true});
        });
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeStudio();
      }
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [studioOpen]);

  return (
    <header className={`titlebar desk-player-titlebar ${isMac ? 'is-mac' : ''}`}>
      <div className="titlebar-left">
        <div className="titlebar-brand">
          <img
            className="titlebar-logo-img desk-logo-img"
            src="./desk/brand/sapira-desk-icon.svg"
            alt="Sapira Desk"
          />
          <div className="brand-copy">
            <span className="brand-text">SAPIRA</span>
            <span className="brand-sub">DESK</span>
          </div>
        </div>

        <div className="sh-modes" role="tablist" aria-label="Sapira Desk">
          <button
            type="button"
            className={`sh-mode-btn ${section === 'home' ? 'active' : ''}`}
            aria-pressed={section === 'home'}
            onClick={() => onSelectSection('home')}
          >
            {tr(language, { ro: 'Birou', en: 'Desk', it: 'Scrivania' })}
          </button>
          <button
            type="button"
            className={`sh-mode-btn ${section === 'office' ? 'active' : ''}`}
            aria-pressed={section === 'office'}
            onClick={() => onSelectSection('office')}
          >
            {tr(language, { ro: 'Documente', en: 'Docs', it: 'Documenti' })}
          </button>
          <button
            type="button"
            className={`sh-mode-btn ${section === 'books' ? 'active' : ''}`}
            aria-pressed={section === 'books'}
            onClick={() => onSelectSection('books')}
          >
            <Library size={13} />
            {tr(language, { ro: 'Cărți', en: 'Books', it: 'Libri' })}
          </button>
          <button
            type="button"
            className={`sh-mode-btn ${section === 'sheets' ? 'active' : ''}`}
            aria-pressed={section === 'sheets'}
            onClick={() => onSelectSection('sheets')}
          >
            {tr(language, { ro: 'Tabele', en: 'Sheets', it: 'Fogli' })}
          </button>
          <button
            type="button"
            className={`sh-mode-btn ${section === 'presentations' ? 'active' : ''}`}
            aria-pressed={section === 'presentations'}
            onClick={() => onSelectSection('presentations')}
          >
            {tr(language, { ro: 'Prezentări', en: 'Slides', it: 'Slide' })}
          </button>
          <button
            type="button"
            className={`sh-mode-btn ${section === 'design' ? 'active' : ''}`}
            aria-pressed={section === 'design'}
            onClick={() => onSelectSection('design')}
          >
            Design
          </button>
          <button
            type="button"
            className={`sh-mode-btn ${section === 'print' ? 'active' : ''}`}
            aria-pressed={section === 'print'}
            onClick={() => onSelectSection('print')}
          >
            Print
          </button>
          <button
            type="button"
            className={`sh-mode-btn ${section === 'invoice' ? 'active' : ''}`}
            aria-pressed={section === 'invoice'}
            onClick={() => onSelectSection('invoice')}
          >
            e-Factura
          </button>
          <button
            type="button"
            className={`sh-mode-btn ${section === 'tools' || section === 'compare' ? 'active' : ''}`}
            aria-pressed={section === 'tools' || section === 'compare'}
            onClick={() => onSelectSection('tools')}
          >
            {tr(language, { ro: 'Unelte', en: 'Tools', it: 'Strumenti' })}
          </button>
        </div>
      </div>

      <div className="titlebar-right">
        <div className="titlebar-actions">
          <div className="header-popover-wrap" ref={studioRef}>
            <button
              type="button"
              className={`nav-pill-btn ${studioOpen ? 'active' : ''}`}
              aria-expanded={studioOpen}
              ref={trigger} aria-haspopup="dialog"
              onClick={() => {
                setStudioView('main');
                setStudioOpen((v) => !v);
              }}
            >
              <Sparkles size={14} />
              <span className="nav-pill-label">Studio</span>
              <ChevronDown size={12} />
            </button>

            {studioOpen && (
              <div className="sp-popover desk-studio-popover" role="dialog" aria-label="Sapira Desk Studio">
                <div className="desk-studio-head">
                  <div className="desk-studio-head-left">
                    {studioView !== 'main' && (
                      <button
                        type="button"
                        className="desk-tb-btn"
                        onClick={() => setStudioView('main')}
                        aria-label={tr(language, { ro: 'Înapoi', en: 'Back', it: 'Indietro' })}
                      >
                        <ArrowLeft size={14} />
                      </button>
                    )}
                    <div>
                      <h2>
                        {studioView === 'language'
                            ? tr(language, { ro: 'Limbă', en: 'Language', it: 'Lingua' })
                            : studioView === 'shortcuts'
                              ? tr(language, { ro: 'Scurtături tastatură', en: 'Desk keyboard shortcuts', it: 'Scorciatoie' })
                              : studioView === 'about'
                                ? 'Sapira Suite'
                                : 'Sapira Desk Studio'}
                      </h2>
                      {studioView === 'main' && (
                        <small>{tr(language, { ro: '100% Local · Fără cloud', en: '100% Local · Zero cloud', it: '100% Locale · Zero cloud' })}</small>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="sp-close"
                    aria-label={tr(language,{ro:'Închide',en:'Close',it:'Chiudi'})}
                    onClick={closeStudio}
                  >
                    <X size={15} />
                  </button>
                </div>

                {studioView === 'main' ? (
                  <div className="desk-studio-list">
                    {onOpenCommandPalette && (
                      <button
                        type="button"
                        className="desk-studio-row"
                        title={tr(language, { ro: 'Paletă de comenzi', en: 'Command Palette', it: 'Tavolozza comandi' })}
                        onClick={() => { setStudioOpen(false); onOpenCommandPalette(); }}
                      >
                        <span className="desk-studio-row-left">
                          <span className="desk-studio-ico"><Keyboard size={14} /></span>
                          <span>{tr(language, { ro: 'Paletă de comenzi…', en: 'Command Palette…', it: 'Tavolozza comandi…' })}</span>
                        </span>
                        <span className="desk-studio-row-right">
                          <small>{isMac ? '⇧⌘P' : 'Ctrl+Shift+P'}</small>
                        </span>
                      </button>
                    )}

                    <button type="button" className="desk-studio-row" onClick={() => { onSelectSection('scan'); setStudioOpen(false); }}>
                      <span className="desk-studio-row-left">
                        <span className="desk-studio-ico"><ScanLine size={14} /></span>
                        <span>{tr(language, { ro: 'Scan & OCR Studio', en: 'Scan & OCR Studio', it: 'Scan & OCR Studio' })}</span>
                      </span>
                      <span className="desk-studio-row-right">
                        <ChevronRight size={13} />
                      </span>
                    </button>

                    <button type="button" className="desk-studio-row" onClick={() => { onSelectSection('print'); setStudioOpen(false); }}>
                      <span className="desk-studio-row-left">
                        <span className="desk-studio-ico"><Printer size={14} /></span>
                        <span>Print Studio</span>
                      </span>
                      <span className="desk-studio-row-right">
                        <ChevronRight size={13} />
                      </span>
                    </button>

                    <button type="button" className="desk-studio-row" onClick={() => { onSelectSection('design'); setStudioOpen(false); }}>
                      <span className="desk-studio-row-left">
                        <span className="desk-studio-ico"><LayoutGrid size={14} /></span>
                        <span>Design Studio</span>
                      </span>
                      <span className="desk-studio-row-right">
                        <ChevronRight size={13} />
                      </span>
                    </button>

                    <div className="desk-studio-group-label">
                      {tr(language, { ro: 'Aspect & Preferințe', en: 'Appearance & Preferences', it: 'Aspetto e preferenze' })}
                    </div>

                    <DeskAppearance mode={interfaceMode} language={language} onChange={onSetMode}/>

                    <button type="button" className="desk-studio-row" onClick={() => setStudioView('language')}>
                      <span className="desk-studio-row-left">
                        <span className="desk-studio-ico"><Globe size={14} /></span>
                        <span>{tr(language, { ro: 'Limbă', en: 'Language', it: 'Lingua' })}</span>
                      </span>
                      <span className="desk-studio-row-right">
                        <span>{currentLangObj.label}</span>
                        <ChevronRight size={13} />
                      </span>
                    </button>

                    <div className="desk-studio-divider" />

                    <button type="button" className="desk-studio-row" onClick={() => { setStudioOpen(false); onOpenFontStudio(); }}>
                      <span className="desk-studio-row-left">
                        <span className="desk-studio-ico"><Type size={14} /></span>
                        <span>{tr(language, { ro: 'Font Studio', en: 'Font Studio', it: 'Font Studio' })}</span>
                      </span>
                      <ChevronRight size={13} />
                    </button>

                    <button
                      type="button"
                      className="desk-studio-row is-featured"
                      onClick={() => {
                        setStudioOpen(false);
                        onOpenSettings();
                      }}
                    >
                      <span className="desk-studio-row-left">
                        <span className="desk-studio-ico"><SlidersHorizontal size={14} /></span>
                        <span>{tr(language, { ro: 'Setări Sapira Desk…', en: 'Sapira Desk Settings…', it: 'Impostazioni Sapira Desk…' })}</span>
                      </span>
                      <ChevronRight size={13} />
                    </button>

                    <button type="button" className="desk-studio-row" onClick={() => setStudioView('shortcuts')}>
                      <span className="desk-studio-row-left">
                        <span className="desk-studio-ico"><Keyboard size={14} /></span>
                        <span>{tr(language, { ro: 'Scurtături tastatură', en: 'Desk keyboard shortcuts', it: 'Scorciatoie tastiera' })}</span>
                      </span>
                      <ChevronRight size={13} />
                    </button>

                    <button type="button" className="desk-studio-row" onClick={() => setStudioView('about')}>
                      <span className="desk-studio-row-left">
                        <span className="desk-studio-ico"><Info size={14} /></span>
                        <span>{tr(language, { ro: 'Despre & Confidențialitate', en: 'About & Privacy', it: 'Info e Privacy' })}</span>
                      </span>
                      <ChevronRight size={13} />
                    </button>
                  </div>
                ) : studioView === 'language' ? (
                  <div className="desk-studio-list">
                    {SAPIRA_LANGUAGES.map((l) => (
                      <button
                        key={l.code}
                        type="button"
                        className={`desk-studio-row ${language === l.code ? 'is-selected' : ''}`}
                        onClick={() => onSetLanguage(l.code)}
                      >
                        <span>{l.label}</span>
                        {language === l.code && <Check size={14} />}
                      </button>
                    ))}
                  </div>
                ) : studioView === 'shortcuts' ? (
                  <div className="desk-studio-list">
                    {[
                      [tr(language, { ro: 'Salvare rapidă', en: 'Quick Save', it: 'Salvataggio rapido' }), isMac ? '⌘ S' : 'Ctrl+S'],
                      [tr(language, { ro: 'Căutare & Înlocuire', en: 'Find & Replace', it: 'Trova e sostituisci' }), isMac ? '⌘ F' : 'Ctrl+F'],
                      ['Bold / Italic / Underline', isMac ? '⌘ B / I / U' : 'Ctrl+B / I / U'],
                      ['Undo / Redo', isMac ? '⌘ Z / ⇧⌘Z' : 'Ctrl+Z / Y'],
                      [tr(language, { ro: 'Ieșire Mod Concentrare', en: 'Exit Focus Mode', it: 'Esci da Focus' }), 'Esc'],
                    ].map(([label, key]) => (
                      <div key={label} className="desk-shortcut-row">
                        <span>{label}</span>
                        <kbd>{key}</kbd>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="desk-studio-list" style={{ gap: 10 }}>
                    <div className="desk-about-suite-card">
                      <img src="./sapira-suite-logo.png" alt="Sapira Suite" className="desk-suite-logo" />
                      <div>
                        <strong>Sapira Suite</strong>
                        <small style={{ display: 'block', color: 'var(--sp-muted)' }}>Sapira Player · Sapira Desk</small>
                        <small style={{ display: 'block', color: 'var(--sp-muted)' }}>Sapira Dev · Valentin Borșan</small>
                      </div>
                    </div>
                    <p style={{ margin: 0, fontSize: '0.78rem', lineHeight: 1.5, color: 'var(--sp-muted)' }}>
                      <ShieldCheck size={13} style={{ verticalAlign: 'middle', marginRight: 4, color: 'var(--sp-on)' }} />
                      {tr(language, {
                        ro: 'Sapira Desk procesează 100% local toate documentele PDF, EPUB, Word, ODT, Excel și e-Factura. Zero cloud, zero telemetrie, zero reclame.',
                        en: 'Sapira Desk processes all PDF, EPUB, Word, ODT, Excel, and e-Invoice files 100% locally. Zero cloud, zero telemetry, zero ads.',
                        it: 'Sapira Desk elabora al 100% in locale tutti i file PDF, EPUB, Word, ODT, Excel e FatturaPA. Zero cloud, zero telemetria.',
                      })}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
          <button
            type="button"
            className="nav-pill-btn desk-interface-toggle"
            onMouseDown={event=>event.preventDefault()}
            onClick={()=>onSetMode(interfaceMode==='pure'?'classic':'pure')}
            aria-label={tr(language, {
              ro: `Schimbă interfața în ${interfaceMode === 'pure' ? 'Classic' : 'Pure'}`,
              en: `Switch interface to ${interfaceMode === 'pure' ? 'Classic' : 'Pure'}`,
              it: `Passa all’interfaccia ${interfaceMode === 'pure' ? 'Classic' : 'Pure'}`,
            })}
            title={tr(language, {
              ro: `Interfață ${interfaceMode === 'pure' ? 'Pure' : 'Classic'}`,
              en: `${interfaceMode === 'pure' ? 'Pure' : 'Classic'} interface`,
              it: `Interfaccia ${interfaceMode === 'pure' ? 'Pure' : 'Classic'}`,
            })}
          >
            {interfaceMode==='pure'?<Sun size={16}/>:<Moon size={16}/>}
            <span className="nav-pill-label">{interfaceMode === 'pure' ? 'Pure' : 'Classic'}</span>
          </button>
        </div>

        {!isMac && typeof window !== 'undefined' && window.sapira && (
          <div className="window-controls">
            <button type="button" className="win-btn" onClick={() => window.sapira?.minimize()} aria-label="Minimize">
              &#8212;
            </button>
            <button type="button" className="win-btn" onClick={() => window.sapira?.maximize()} aria-label="Maximize">
              &#9744;
            </button>
            <button type="button" className="win-btn close" onClick={() => window.sapira?.close()} aria-label="Close">
              &#10005;
            </button>
          </div>
        )}
      </div>
    </header>
  );
});
