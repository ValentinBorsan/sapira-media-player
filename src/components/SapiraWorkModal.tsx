import { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Bookmark,
  Briefcase,
  Download,
  Eye,
  FilePlus2,
  FileText,
  Image as ImageIcon,
  Library,
  Mic,
  Presentation,
  SlidersHorizontal,
  Trash2,
  Video,
} from 'lucide-react';
import { PanelModal, PanelTabs, type PanelTabItem } from './SapiraPanelKit';
import { SapiraNoticeBus } from './SapiraNoticeHost';
import { tr, type SapiraLanguage } from '../utils/i18n';
import { downloadPdfBlob, imagesToPdfBlob, textToPdfBlob } from '../utils/sapiraWorkPdf';
import { parseOfficeFile, type ParsedOfficeDoc } from '../utils/officeParser';

type WorkTab = 'home' | 'office' | 'images-pdf' | 'text-pdf';
type PaperMode = 'auto' | 'white' | 'sepia' | 'night';

export interface SapiraWorkModalProps {
  open: boolean;
  language: SapiraLanguage;
  activePdfName?: string | null;
  activeEpubName?: string | null;
  activePptxName?: string | null;
  onOpenPdfReader: () => void;
  onOpenEpubReader: () => void;
  onOpenEbookCatalog?: () => void;
  onOpenPptxViewer?: () => void;
  onOpenAudioLab?: () => void;
  onOpenVoiceMemo?: () => void;
  onOpenVideoRecorder?: () => void;
  onOpenClips?: () => void;
  onPreviewGeneratedPdf?: (name: string, data: Uint8Array) => void;
  onClose: () => void;
}

export function SapiraWorkModal({
  open,
  language,
  activePdfName,
  activeEpubName,
  activePptxName,
  onOpenPdfReader,
  onOpenEpubReader,
  onOpenEbookCatalog,
  onOpenPptxViewer,
  onOpenAudioLab,
  onOpenVoiceMemo,
  onOpenVideoRecorder,
  onOpenClips,
  onPreviewGeneratedPdf,
  onClose,
}: SapiraWorkModalProps) {
  const [tab, setTab] = useState<WorkTab>('home');

  // Images -> PDF state
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedImages, setSelectedImages] = useState<File[]>([]);
  const [imagesBusy, setImagesBusy] = useState(false);
  const [imagesStatus, setImagesStatus] = useState<string>('');
  const [lastImagesPdf, setLastImagesPdf] = useState<{ name: string; bytes: Uint8Array } | null>(null);

  // Text -> PDF state
  const [docTitle, setDocTitle] = useState('');
  const [docBody, setDocBody] = useState('');
  const [textBusy, setTextBusy] = useState(false);
  const [textStatus, setTextStatus] = useState<string>('');
  const [lastTextPdf, setLastTextPdf] = useState<{ name: string; bytes: Uint8Array } | null>(null);

  // Office (.docx / .odt) reader state
  const officeInputRef = useRef<HTMLInputElement | null>(null);
  const [officeDoc, setOfficeDoc] = useState<ParsedOfficeDoc | null>(null);
  const [officeError, setOfficeError] = useState<string>('');
  const [officeQuery, setOfficeQuery] = useState('');
  const [officePaper, setOfficePaper] = useState<PaperMode>('auto');
  const [officeBusy, setOfficeBusy] = useState(false);

  const tabs: ReadonlyArray<PanelTabItem<WorkTab>> = [
    {
      id: 'home',
      label: tr(language, { ro: 'Instrumente', en: 'Workspace', it: 'Strumenti' }),
      icon: <Briefcase size={14} />,
    },
    {
      id: 'office',
      label: tr(language, { ro: 'Word & ODT', en: 'Word & ODT', it: 'Word & ODT' }),
      icon: <FileText size={14} />,
    },
    {
      id: 'images-pdf',
      label: tr(language, { ro: 'Poze → PDF', en: 'Images → PDF', it: 'Foto → PDF' }),
      icon: <ImageIcon size={14} />,
      badge: selectedImages.length > 0 ? selectedImages.length : undefined,
    },
    {
      id: 'text-pdf',
      label: tr(language, { ro: 'Text → PDF', en: 'Text → PDF', it: 'Testo → PDF' }),
      icon: <FileText size={14} />,
    },
  ];

  const handleOpenOfficeFile = async (file: File | null) => {
    if (!file) return;
    setOfficeBusy(true);
    setOfficeError('');
    try {
      const parsed = await parseOfficeFile(file);
      setOfficeDoc(parsed);
      setOfficeQuery('');
      setTab('office');
    } catch (err) {
      const code = (err as Error)?.message;
      setOfficeDoc(null);
      setOfficeError(
        code === 'legacy-doc'
          ? tr(language, {
              ro: 'Fișierele .doc vechi trebuie salvate ca .docx sau .odt.',
              en: 'Old .doc files need to be saved as .docx or .odt.',
              it: 'I vecchi file .doc devono essere salvati come .docx o .odt.',
            })
          : tr(language, {
              ro: 'Documentul nu a putut fi citit. Alege un fișier .docx sau .odt valid.',
              en: 'Could not read document. Choose a valid .docx or .odt file.',
              it: 'Impossibile leggere il documento. Scegli un file .docx o .odt valido.',
            })
      );
    } finally {
      setOfficeBusy(false);
    }
  };

  const handleExportOfficeTxt = () => {
    if (!officeDoc) return;
    const blob = new Blob([`${officeDoc.title}\n\n${officeDoc.plainText}`], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${officeDoc.title.replace(/[^a-zA-Z0-9 _-]+/g, '').trim() || 'Sapira-Document'}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    SapiraNoticeBus.show(
      tr(language, { ro: 'Textul a fost exportat (.txt).', en: 'Text exported (.txt).', it: 'Testo esportato (.txt).' }),
      'success'
    );
  };

  const handleExportOfficePdf = async () => {
    if (!officeDoc || officeBusy) return;
    setOfficeBusy(true);
    try {
      const blob = await textToPdfBlob(officeDoc.title, officeDoc.plainText);
      const name = `${officeDoc.title.replace(/[^a-zA-Z0-9 _-]+/g, '').trim() || 'Sapira-Document'}.pdf`;
      downloadPdfBlob(blob, name);
      SapiraNoticeBus.show(
        tr(language, { ro: `PDF exportat: ${name}`, en: `PDF exported: ${name}`, it: `PDF esportato: ${name}` }),
        'success'
      );
    } finally {
      setOfficeBusy(false);
    }
  };

  const handleAddImages = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const valid = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (valid.length === 0) return;
    setSelectedImages((prev) => [...prev, ...valid]);
    setImagesStatus('');
    setLastImagesPdf(null);
  };

  const moveImage = (index: number, delta: -1 | 1) => {
    setSelectedImages((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const handleExportImagesPdf = async () => {
    if (selectedImages.length === 0 || imagesBusy) return;
    setImagesBusy(true);
    setImagesStatus('');
    try {
      const blob = await imagesToPdfBlob(selectedImages);
      const fileName = `Sapira-Photos-${new Date().toISOString().slice(0, 10)}.pdf`;
      const bytes = new Uint8Array(await blob.arrayBuffer());
      downloadPdfBlob(blob, fileName);
      setLastImagesPdf({ name: fileName, bytes });
      setImagesStatus(
        tr(language, {
          ro: `PDF generat cu ${selectedImages.length} ${selectedImages.length === 1 ? 'pagină' : 'pagini'}.`,
          en: `PDF created with ${selectedImages.length} ${selectedImages.length === 1 ? 'page' : 'pages'}.`,
          it: `PDF creato con ${selectedImages.length} ${selectedImages.length === 1 ? 'pagina' : 'pagine'}.`,
        })
      );
    } catch {
      setImagesStatus(
        tr(language, {
          ro: 'Nu am putut genera PDF-ul din imaginile alese.',
          en: 'Could not generate a PDF from the selected images.',
          it: 'Impossibile generare il PDF dalle immagini selezionate.',
        })
      );
    } finally {
      setImagesBusy(false);
    }
  };

  const handleExportTextPdf = async () => {
    if ((!docTitle.trim() && !docBody.trim()) || textBusy) return;
    setTextBusy(true);
    setTextStatus('');
    try {
      const blob = await textToPdfBlob(docTitle, docBody);
      const slug = (docTitle.trim() || 'Sapira-Document')
        .replace(/[^a-zA-Z0-9\u00C0-\u024F _-]+/g, '')
        .trim()
        .slice(0, 48) || 'Sapira-Document';
      const fileName = `${slug}.pdf`;
      const bytes = new Uint8Array(await blob.arrayBuffer());
      downloadPdfBlob(blob, fileName);
      setLastTextPdf({ name: fileName, bytes });
      setTextStatus(
        tr(language, {
          ro: `Documentul ${fileName} a fost salvat.`,
          en: `Document ${fileName} saved.`,
          it: `Documento ${fileName} salvato.`,
        })
      );
    } catch {
      setTextStatus(
        tr(language, {
          ro: 'Nu am putut genera PDF-ul din text.',
          en: 'Could not generate a PDF from text.',
          it: 'Impossibile generare il PDF dal testo.',
        })
      );
    } finally {
      setTextBusy(false);
    }
  };

  const wordCount = docBody.trim() ? docBody.trim().split(/\s+/).length : 0;

  return (
    <PanelModal
      open={open}
      size="wide"
      title="Sapira Work"
      subtitle={tr(language, {
        ro: 'Cititoare de documente și instrumente locale — 100% offline, direct pe dispozitiv.',
        en: 'Document readers and local tools — 100% offline, right on your device.',
        it: 'Lettori di documenti e strumenti locali — 100% offline, direttamente sul dispositivo.',
      })}
      tabs={
        <PanelTabs
          items={tabs}
          activeId={tab}
          ariaLabel="Sapira Work"
          onSelect={setTab}
        />
      }
      onClose={onClose}
    >
      {tab === 'home' && (
        <div className="sp-work-wrap">
          <section className="sp-work-section">
            <h2 className="sp-work-section-title">
              {tr(language, { ro: 'Cititoare de documente', en: 'Document Readers', it: 'Lettori di documenti' })}
            </h2>
            <div className="sp-work-grid sp-work-grid-readers">
              <div className="sp-work-card is-featured">
                <div className="sp-work-card-head">
                  <span className="sp-work-icon">
                    <FileText size={20} />
                  </span>
                  <div className="sp-work-card-meta">
                    <h3>{tr(language, { ro: 'Cititor PDF', en: 'PDF Reader', it: 'Lettore PDF' })}</h3>
                    <p>
                      {tr(language, {
                        ro: 'Zoom, căutare, miniaturi, tipărire și ascultare audio în paralel.',
                        en: 'Zoom, search, thumbnails, print, and background audio controls.',
                        it: 'Zoom, ricerca, miniature, stampa e controlli audio in sottofondo.',
                      })}
                    </p>
                  </div>
                </div>
                {activePdfName && (
                  <div className="sp-work-active-pill" title={activePdfName}>
                    {tr(language, { ro: 'Deschis:', en: 'Open:', it: 'Aperto:' })} {activePdfName}
                  </div>
                )}
                <div className="sp-work-card-actions">
                  <button
                    type="button"
                    className="sp-btn is-primary"
                    onClick={() => {
                      onClose();
                      onOpenPdfReader();
                    }}
                  >
                    <FileText size={14} />
                    <span>
                      {activePdfName
                        ? tr(language, { ro: 'Continuă PDF', en: 'Resume PDF', it: 'Riprendi PDF' })
                        : tr(language, { ro: 'Deschide PDF', en: 'Open PDF', it: 'Apri PDF' })}
                    </span>
                  </button>
                </div>
              </div>

              <div className="sp-work-card is-featured">
                <div className="sp-work-card-head">
                  <span className="sp-work-icon">
                    <BookOpen size={20} />
                  </span>
                  <div className="sp-work-card-meta">
                    <h3>{tr(language, { ro: 'Cititor EPUB', en: 'EPUB Reader', it: 'Lettore EPUB' })}</h3>
                    <p>
                      {tr(language, {
                        ro: 'Cărți locale, cuprins, semne de carte, teme de hârtie și tipografie.',
                        en: 'Local e-books, table of contents, bookmarks, paper themes, and typography.',
                        it: 'E-book locali, indice, segnalibri, temi carta e tipografia.',
                      })}
                    </p>
                  </div>
                </div>
                {activeEpubName && (
                  <div className="sp-work-active-pill" title={activeEpubName}>
                    {tr(language, { ro: 'Deschis:', en: 'Open:', it: 'Aperto:' })} {activeEpubName}
                  </div>
                )}
                <div className="sp-work-card-actions">
                  <button
                    type="button"
                    className="sp-btn is-primary"
                    onClick={() => {
                      onClose();
                      onOpenEpubReader();
                    }}
                  >
                    <BookOpen size={14} />
                    <span>
                      {activeEpubName
                        ? tr(language, { ro: 'Continuă EPUB', en: 'Resume EPUB', it: 'Riprendi EPUB' })
                        : tr(language, { ro: 'Deschide EPUB', en: 'Open EPUB', it: 'Apri EPUB' })}
                    </span>
                  </button>
                  {onOpenEbookCatalog && (
                    <button
                      type="button"
                      className="sp-btn"
                      onClick={() => {
                        onClose();
                        onOpenEbookCatalog();
                      }}
                    >
                      <Library size={14} />
                      <span>{tr(language, { ro: 'Catalog Cărți', en: 'E-Book Catalog', it: 'Catalogo Libri' })}</span>
                    </button>
                  )}
                </div>
              </div>

              {onOpenPptxViewer && (
                <div className="sp-work-card">
                  <div className="sp-work-card-head">
                    <span className="sp-work-icon">
                      <Presentation size={20} />
                    </span>
                    <div className="sp-work-card-meta">
                      <h3>{tr(language, { ro: 'Prezentări PPTX', en: 'PPTX Presentations', it: 'Presentazioni PPTX' })}</h3>
                      <p>
                        {tr(language, {
                          ro: 'Vizualizare slide-uri PowerPoint offline cu fonturi locale.',
                          en: 'Offline PowerPoint slide viewer with local font support.',
                          it: 'Visualizzatore offline di slide PowerPoint con font locali.',
                        })}
                      </p>
                    </div>
                  </div>
                  {activePptxName && (
                    <div className="sp-work-active-pill" title={activePptxName}>
                      {tr(language, { ro: 'Deschis:', en: 'Open:', it: 'Aperto:' })} {activePptxName}
                    </div>
                  )}
                  <div className="sp-work-card-actions">
                    <button
                      type="button"
                      className="sp-btn"
                      onClick={() => {
                        onClose();
                        onOpenPptxViewer();
                      }}
                    >
                      <Presentation size={14} />
                      <span>{tr(language, { ro: 'Deschide PPTX', en: 'Open PPTX', it: 'Apri PPTX' })}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>

          <section className="sp-work-section">
            <h2 className="sp-work-section-title">
              {tr(language, { ro: 'Creare și utilitare locale', en: 'Create & Local Utilities', it: 'Creazione e utilità locali' })}
            </h2>
            <div className="sp-work-grid">
              <button type="button" className="sp-work-tile" onClick={() => setTab('office')}>
                <span className="sp-work-icon"><FileText size={18} /></span>
                <div className="sp-work-card-meta">
                  <h3>{tr(language, { ro: 'Cititor Word & ODT', en: 'Word & ODT Reader', it: 'Lettore Word & ODT' })}</h3>
                  <p>
                    {tr(language, {
                      ro: 'Citește documente .docx și .odt, caută și exportă în PDF sau TXT.',
                      en: 'Read .docx and .odt documents, search, and export to PDF or TXT.',
                      it: 'Leggi documenti .docx e .odt, cerca ed esporta in PDF o TXT.',
                    })}
                  </p>
                </div>
              </button>

              <button type="button" className="sp-work-tile" onClick={() => setTab('images-pdf')}>
                <span className="sp-work-icon"><ImageIcon size={18} /></span>
                <div className="sp-work-card-meta">
                  <h3>{tr(language, { ro: 'Poze → PDF', en: 'Images → PDF', it: 'Foto → PDF' })}</h3>
                  <p>
                    {tr(language, {
                      ro: 'Combină mai multe imagini într-un document PDF A4.',
                      en: 'Combine multiple images into a clean A4 PDF document.',
                      it: 'Unisci più immagini in un documento PDF A4.',
                    })}
                  </p>
                </div>
              </button>

              <button type="button" className="sp-work-tile" onClick={() => setTab('text-pdf')}>
                <span className="sp-work-icon"><FileText size={18} /></span>
                <div className="sp-work-card-meta">
                  <h3>{tr(language, { ro: 'Text → PDF', en: 'Text → PDF', it: 'Testo → PDF' })}</h3>
                  <p>
                    {tr(language, {
                      ro: 'Scrie o notă sau un document și exportă-l instant în PDF.',
                      en: 'Write notes or a document and export directly to PDF.',
                      it: 'Scrivi appunti o un documento ed esporta subito in PDF.',
                    })}
                  </p>
                </div>
              </button>

              {onOpenAudioLab && (
                <button
                  type="button"
                  className="sp-work-tile"
                  onClick={() => {
                    onClose();
                    onOpenAudioLab();
                  }}
                >
                  <span className="sp-work-icon"><SlidersHorizontal size={18} /></span>
                  <div className="sp-work-card-meta">
                    <h3>Audio Lab</h3>
                    <p>
                      {tr(language, {
                        ro: 'Tăiere, normalizare, conversie și procesare audio locală.',
                        en: 'Trim, normalize, convert, and process local audio files.',
                        it: 'Taglia, normalizza, converti ed elabora file audio locali.',
                      })}
                    </p>
                  </div>
                </button>
              )}

              {onOpenVoiceMemo && (
                <button
                  type="button"
                  className="sp-work-tile"
                  onClick={() => {
                    onClose();
                    onOpenVoiceMemo();
                  }}
                >
                  <span className="sp-work-icon"><Mic size={18} /></span>
                  <div className="sp-work-card-meta">
                    <h3>{tr(language, { ro: 'Dictafon (Voice Memo)', en: 'Voice Recorder', it: 'Registratore Vocale' })}</h3>
                    <p>
                      {tr(language, {
                        ro: 'Înregistrează note vocale direct de pe microfon.',
                        en: 'Record voice notes directly from your microphone.',
                        it: 'Registra note vocali direttamente dal microfono.',
                      })}
                    </p>
                  </div>
                </button>
              )}

              {onOpenVideoRecorder && (
                <button
                  type="button"
                  className="sp-work-tile"
                  onClick={() => {
                    onClose();
                    onOpenVideoRecorder();
                  }}
                >
                  <span className="sp-work-icon"><Video size={18} /></span>
                  <div className="sp-work-card-meta">
                    <h3>{tr(language, { ro: 'Înregistrare Video', en: 'Video Recorder', it: 'Registratore Video' })}</h3>
                    <p>
                      {tr(language, {
                        ro: 'Capturează clipuri din cameră sau din redarea activă.',
                        en: 'Capture clips from camera or active video playback.',
                        it: 'Cattura clip dalla webcam o dalla riproduzione video.',
                      })}
                    </p>
                  </div>
                </button>
              )}

              {onOpenClips && (
                <button
                  type="button"
                  className="sp-work-tile"
                  onClick={() => {
                    onClose();
                    onOpenClips();
                  }}
                >
                  <span className="sp-work-icon"><Bookmark size={18} /></span>
                  <div className="sp-work-card-meta">
                    <h3>{tr(language, { ro: 'Semne și fragmente A–B', en: 'Bookmarks & A–B Clips', it: 'Segnalibri e Clip A–B' })}</h3>
                    <p>
                      {tr(language, {
                        ro: 'Salvează marcaje și bucle precise în audio și video.',
                        en: 'Save timestamps and precise A–B loops in audio and video.',
                        it: 'Salva segnalibri e loop A–B precisi per audio e video.',
                      })}
                    </p>
                  </div>
                </button>
              )}
            </div>
          </section>
        </div>
      )}

      {tab === 'office' && (
        <div className="sp-work-tool">
          <input
            ref={officeInputRef}
            type="file"
            accept=".docx,.odt,.doc,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.oasis.opendocument.text"
            hidden
            onChange={(e) => {
              void handleOpenOfficeFile(e.target.files?.[0] ?? null);
              e.target.value = '';
            }}
          />
          <div className="sp-work-tool-bar">
            <button
              type="button"
              className="sp-btn is-primary"
              disabled={officeBusy}
              onClick={() => officeInputRef.current?.click()}
            >
              <FilePlus2 size={14} />
              <span>{tr(language, { ro: 'Alege .docx / .odt', en: 'Choose .docx / .odt', it: 'Scegli .docx / .odt' })}</span>
            </button>
            {officeDoc && (
              <>
                <button type="button" className="sp-btn" onClick={handleExportOfficeTxt}>
                  <Download size={14} />
                  <span>{tr(language, { ro: 'Exportă TXT', en: 'Export TXT', it: 'Esporta TXT' })}</span>
                </button>
                <button type="button" className="sp-btn" disabled={officeBusy} onClick={() => void handleExportOfficePdf()}>
                  <Download size={14} />
                  <span>{tr(language, { ro: 'Exportă PDF', en: 'Export PDF', it: 'Esporta PDF' })}</span>
                </button>
                <div className="sp-work-paper-pills">
                  {(['auto', 'white', 'sepia', 'night'] as PaperMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      className={`sp-btn is-sm ${officePaper === mode ? 'is-selected' : ''}`}
                      onClick={() => setOfficePaper(mode)}
                    >
                      {mode === 'auto'
                        ? 'Auto'
                        : mode === 'white'
                          ? tr(language, { ro: 'Alb', en: 'White', it: 'Bianco' })
                          : mode === 'sepia'
                            ? 'Sepia'
                            : tr(language, { ro: 'Noapte', en: 'Night', it: 'Notte' })}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          {officeError && <p className="sp-work-status" style={{ color: '#e88b5a' }}>{officeError}</p>}

          {!officeDoc ? (
            <div className="sp-work-empty" onClick={() => officeInputRef.current?.click()}>
              <FileText size={32} />
              <p>
                {tr(language, {
                  ro: 'Alege un document Word (.docx) sau LibreOffice (.odt) pentru citire și export offline.',
                  en: 'Choose a Word (.docx) or LibreOffice (.odt) document to read and export offline.',
                  it: 'Scegli un documento Word (.docx) o LibreOffice (.odt) da leggere ed esportare offline.',
                })}
              </p>
            </div>
          ) : (
            <>
              <div className="sp-work-doc-meta">
                <strong>{officeDoc.title}</strong>
                <span>
                  {officeDoc.kind} · {officeDoc.wordCount}{' '}
                  {tr(language, { ro: 'cuvinte', en: 'words', it: 'parole' })}
                </span>
                <input
                  type="search"
                  className="sp-input"
                  style={{ maxWidth: 240 }}
                  value={officeQuery}
                  onChange={(e) => setOfficeQuery(e.target.value)}
                  placeholder={tr(language, { ro: 'Caută în document…', en: 'Search document…', it: 'Cerca nel documento…' })}
                />
              </div>
              <article className={`sp-work-doc-reader is-paper-${officePaper}`}>
                <h1>{officeDoc.title}</h1>
                {officeDoc.author && <p className="sp-work-doc-author">{officeDoc.author}</p>}
                {officeDoc.blocks
                  .filter((b) => !officeQuery.trim() || b.text.toLowerCase().includes(officeQuery.trim().toLowerCase()))
                  .map((b, i) =>
                    b.heading ? <h2 key={i}>{b.text}</h2> : <p key={i}>{b.text}</p>
                  )}
              </article>
            </>
          )}
        </div>
      )}

      {tab === 'images-pdf' && (
        <div className="sp-work-tool">
          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              handleAddImages(e.target.files);
              e.target.value = '';
            }}
          />
          <div className="sp-work-tool-bar">
            <button
              type="button"
              className="sp-btn is-primary"
              onClick={() => imageInputRef.current?.click()}
              disabled={imagesBusy}
            >
              <FilePlus2 size={14} />
              <span>{tr(language, { ro: 'Adaugă imagini', en: 'Add images', it: 'Aggiungi immagini' })}</span>
            </button>
            {selectedImages.length > 0 && (
              <>
                <button
                  type="button"
                  className="sp-btn is-primary"
                  onClick={handleExportImagesPdf}
                  disabled={imagesBusy}
                >
                  <Download size={14} />
                  <span>
                    {imagesBusy
                      ? tr(language, { ro: 'Se generează…', en: 'Generating…', it: 'Generazione…' })
                      : tr(language, { ro: 'Exportă PDF', en: 'Export PDF', it: 'Esporta PDF' })}
                  </span>
                </button>
                <button
                  type="button"
                  className="sp-btn"
                  onClick={() => {
                    setSelectedImages([]);
                    setImagesStatus('');
                    setLastImagesPdf(null);
                  }}
                  disabled={imagesBusy}
                >
                  <Trash2 size={14} />
                  <span>{tr(language, { ro: 'Golește', en: 'Clear', it: 'Svuota' })}</span>
                </button>
              </>
            )}
            {lastImagesPdf && onPreviewGeneratedPdf && (
              <button
                type="button"
                className="sp-btn"
                onClick={() => {
                  onClose();
                  onPreviewGeneratedPdf(lastImagesPdf.name, lastImagesPdf.bytes);
                }}
              >
                <Eye size={14} />
                <span>{tr(language, { ro: 'Deschide în Cititorul PDF', en: 'Open in PDF Reader', it: 'Apri nel Lettore PDF' })}</span>
              </button>
            )}
          </div>

          {imagesStatus && <p className="sp-work-status">{imagesStatus}</p>}

          {selectedImages.length === 0 ? (
            <div className="sp-work-empty" onClick={() => imageInputRef.current?.click()}>
              <ImageIcon size={32} />
              <p>
                {tr(language, {
                  ro: 'Alege una sau mai multe imagini (PNG, JPG, WebP) pentru a crea un PDF A4.',
                  en: 'Choose one or more images (PNG, JPG, WebP) to build an A4 PDF.',
                  it: 'Scegli una o più immagini (PNG, JPG, WebP) per creare un PDF A4.',
                })}
              </p>
            </div>
          ) : (
            <ul className="sp-work-list">
              {selectedImages.map((file, idx) => (
                <li key={`${file.name}-${file.size}-${idx}`} className="sp-work-list-item">
                  <span className="sp-work-list-index">{idx + 1}</span>
                  <span className="sp-work-list-name">{file.name}</span>
                  <span className="sp-work-list-size">{(file.size / 1024).toFixed(0)} KB</span>
                  <div className="sp-work-list-actions">
                    <button
                      type="button"
                      className="sp-btn is-sm"
                      disabled={idx === 0}
                      onClick={() => moveImage(idx, -1)}
                      aria-label="Move up"
                    >
                      <ArrowUp size={13} />
                    </button>
                    <button
                      type="button"
                      className="sp-btn is-sm"
                      disabled={idx === selectedImages.length - 1}
                      onClick={() => moveImage(idx, 1)}
                      aria-label="Move down"
                    >
                      <ArrowDown size={13} />
                    </button>
                    <button
                      type="button"
                      className="sp-btn is-sm"
                      onClick={() => setSelectedImages((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label="Remove"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {tab === 'text-pdf' && (
        <div className="sp-work-tool">
          <div className="sp-work-field">
            <label htmlFor="sapira-work-doc-title">
              {tr(language, { ro: 'Titlu document', en: 'Document title', it: 'Titolo documento' })}
            </label>
            <input
              id="sapira-work-doc-title"
              type="text"
              className="sp-input"
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              placeholder={tr(language, {
                ro: 'Ex: Notițe proiect Sapira',
                en: 'e.g. Sapira Project Notes',
                it: 'Es: Appunti progetto Sapira',
              })}
            />
          </div>
          <div className="sp-work-field">
            <label htmlFor="sapira-work-doc-body">
              {tr(language, { ro: 'Conținut', en: 'Content', it: 'Contenuto' })}
              <span className="sp-work-counter">
                {wordCount} {tr(language, { ro: 'cuvinte', en: 'words', it: 'parole' })}
              </span>
            </label>
            <textarea
              id="sapira-work-doc-body"
              className="sp-work-textarea"
              rows={11}
              value={docBody}
              onChange={(e) => setDocBody(e.target.value)}
              placeholder={tr(language, {
                ro: 'Scrie sau lipește textul aici…',
                en: 'Write or paste your text here…',
                it: 'Scrivi o incolla il testo qui…',
              })}
            />
          </div>
          <div className="sp-work-tool-bar">
            <button
              type="button"
              className="sp-btn is-primary"
              disabled={textBusy || (!docTitle.trim() && !docBody.trim())}
              onClick={handleExportTextPdf}
            >
              <Download size={14} />
              <span>
                {textBusy
                  ? tr(language, { ro: 'Se generează…', en: 'Generating…', it: 'Generazione…' })
                  : tr(language, { ro: 'Exportă PDF', en: 'Export PDF', it: 'Esporta PDF' })}
              </span>
            </button>
            {lastTextPdf && onPreviewGeneratedPdf && (
              <button
                type="button"
                className="sp-btn"
                onClick={() => {
                  onClose();
                  onPreviewGeneratedPdf(lastTextPdf.name, lastTextPdf.bytes);
                }}
              >
                <Eye size={14} />
                <span>{tr(language, { ro: 'Deschide în Cititorul PDF', en: 'Open in PDF Reader', it: 'Apri nel Lettore PDF' })}</span>
              </button>
            )}
          </div>
          {textStatus && <p className="sp-work-status">{textStatus}</p>}
        </div>
      )}
    </PanelModal>
  );
}
