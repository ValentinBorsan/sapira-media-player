import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, AlertTriangle, Check, Download, FileText, RefreshCw, ShieldCheck, Upload } from 'lucide-react';
import type { SapiraLanguage } from '../../utils/i18n';
import { tr } from '../../utils/i18n';
import { installCustomFontFile, listStoredCustomFonts } from '../../utils/fontLoader';
import type { SapiraBookProject } from './booksStore';
import { DEFAULT_PUBLICATION_DESIGN } from './bookDesign';
import { createBrowserFontProvider, renderCoverPdf, renderInteriorPdf, type CustomPdfFontInput, type RenderedPdfResult } from './booksPdfEngine';
import { blocksFromProject, DEFAULT_PAGE_LAYOUT, paginateBook } from './pageLayout';
import { fingerprintBookProject, makeBookEpub, normalizeEpubLanguage, publishingPreflight, type PublishingCheck, type PublishingSeverity, type PublishingTarget } from './publishingExport';
import { convertNonPdfImagesInChapters } from './manuscriptTools';

type Surface = 'preflight' | 'print' | 'digital' | 'history';
type TargetFilter = 'all' | PublishingTarget;
type HistoryItem = { id: string; createdAt: number; target: string; revision: number; fingerprint: string; fileName: string; filePath?: string; size: number; sha256: string; status: 'completed'; warnings: string[] };
const historyKey = (id: string) => `sapira.books.publishing.history.v1:${id}`;

const labels = (language: SapiraLanguage) => ({
  preflight: tr(language, { ro: 'Verificare', it: 'Verifica', en: 'Preflight' }),
  print: tr(language, { ro: 'Tipar', it: 'Stampa', en: 'Print' }),
  digital: tr(language, { ro: 'Digital', it: 'Digitale', en: 'Digital' }),
  history: tr(language, { ro: 'Exporturi', it: 'Esportazioni', en: 'Exports' }),
});

function targetLabel(target: string, language: SapiraLanguage) {
  const map: Record<string, { ro: string; it: string; en: string }> = {
    all: { ro: 'Toate țintele', it: 'Tutti i target', en: 'All targets' },
    epub: { ro: 'EPUB reflowable', it: 'EPUB reflowable', en: 'Reflowable EPUB' },
    'interior-pdf': { ro: 'PDF interior', it: 'PDF interno', en: 'Interior PDF' },
    'cover-pdf': { ro: 'PDF copertă', it: 'PDF copertina', en: 'Cover PDF' },
    'print-both': { ro: 'Interior + copertă', it: 'Interno + copertina', en: 'Interior + cover' },
    'digital-pdf': { ro: 'PDF digital', it: 'PDF digitale', en: 'Digital PDF' },
  };
  return tr(language, map[target] || map.epub);
}

function severityGroupLabel(severity: PublishingSeverity, language: SapiraLanguage) {
  const map: Record<PublishingSeverity, { ro: string; it: string; en: string }> = {
    BLOCKER: { ro: 'Blocante', it: 'Bloccanti', en: 'Blockers' },
    WARNING: { ro: 'Avertismente', it: 'Avvisi', en: 'Warnings' },
    NOT_RUN: { ro: 'Neexecutate', it: 'Non eseguite', en: 'Not run' },
    OK: { ro: 'Verificate', it: 'Verificate', en: 'Passed' },
    NOT_APPLICABLE: { ro: 'Neaplicabile', it: 'Non applicabili', en: 'Not applicable' },
  };
  return tr(language, map[severity]);
}

function severityBadgeLabel(severity: PublishingSeverity, language: SapiraLanguage) {
  const map: Record<PublishingSeverity, { ro: string; it: string; en: string }> = {
    BLOCKER: { ro: 'Blocant', it: 'Bloccante', en: 'Blocker' },
    WARNING: { ro: 'Avertisment', it: 'Avviso', en: 'Warning' },
    NOT_RUN: { ro: 'Neexecutat', it: 'Non eseguito', en: 'Not run' },
    OK: { ro: 'Verificat', it: 'Verificato', en: 'OK' },
    NOT_APPLICABLE: { ro: 'Neaplicabil', it: 'Non applicabile', en: 'N/A' },
  };
  return tr(language, map[severity]);
}

function humanCheckMessage(check: PublishingCheck, language: SapiraLanguage): string {
  const map: Record<string, { ro: string; it: string; en: string }> = {
    META_TITLE_MISSING: {
      ro: 'Titlul cărții este gol. Completează un titlu înainte de export.',
      it: 'Il titolo del libro è vuoto. Inserisci un titolo prima di esportare.',
      en: 'Book title is empty.',
    },
    META_TITLE_PRESENT: {
      ro: 'Titlul cărții este completat și gata pentru metadate.',
      it: 'Il titolo del libro è presente e pronto per i metadati.',
      en: 'Book title is present.',
    },
    META_LANGUAGE_UNMAPPED: {
      ro: 'Limba introdusă nu este un cod standard recunoscut. Introdu un cod precum ro, it sau en.',
      it: 'La lingua inserita non è un codice standard riconosciuto. Inserisci un codice come ro, it o en.',
      en: 'The author-entered manuscript language is not a recognized language tag. Enter a standard code such as ro, it, or en.',
    },
    META_LANGUAGE_PRESENT: {
      ro: 'Codul de limbă este valid și va fi inclus în metadatele exportului.',
      it: 'Il codice lingua è valido e sarà incluso nei metadati di esportazione.',
      en: 'Language metadata can be represented.',
    },
    CONTENT_EMPTY: {
      ro: 'Proiectul nu are capitole. Adaugă cel puțin un capitol înainte de export.',
      it: 'Il progetto non contiene capitoli. Aggiungi almeno un capitolo prima di esportare.',
      en: 'The project has no chapters.',
    },
    CONTENT_CHAPTERS_PRESENT: {
      ro: `${check.message.match(/^\d+/)?.[0] || ''} capitole pregătite pentru export.`.trim(),
      it: `${check.message.match(/^\d+/)?.[0] || ''} capitoli acquisiti per l'esportazione.`.trim(),
      en: check.message,
    },
    META_AUTHOR_ABSENT: {
      ro: 'Nu a fost indicat un autor; exportul va omite metadatele de creator.',
      it: 'Nessun autore indicato; l’esportazione ometterà i metadati dell’autore.',
      en: 'No author was supplied; the exporter will omit creator metadata.',
    },
    EPUB_IMAGE_ALT_MISSING: {
      ro: 'Una sau mai multe imagini din manuscris nu au text alternativ (alt).',
      it: 'Una o più immagini nel manoscritto non hanno un testo alternativo (alt).',
      en: 'One or more manuscript images do not have alternative text.',
    },
    PDF_IMAGE_FORMAT_UNSUPPORTED: {
      ro: 'Una sau mai multe imagini din manuscris nu sunt în format local PNG/JPEG și nu pot fi integrate în PDF.',
      it: 'Una o più immagini nel manoscritto non sono in formato locale PNG/JPEG e non possono essere incorporate nel PDF.',
      en: 'One or more manuscript images are not local PNG/JPEG data URLs and cannot be embedded into PDF.',
    },
    PDF_FONT_FALLBACK_NOTICE: {
      ro: 'Fontul de sistem selectat nu este inclus ca TTF static; exportul PDF va integra fonturile Noto Serif / Noto Sans (SIL OFL 1.1), cu excepția cazului în care imporți un TTF/OTF static.',
      it: 'Il font di sistema selezionato non è incluso come TTF statico; l’esportazione PDF incorporerà i font Noto Serif / Noto Sans (SIL OFL 1.1), a meno che non venga importato un TTF/OTF statico.',
      en: 'Selected system font is not bundled as a static TTF; PDF export will embed bundled Noto Serif / Noto Sans (SIL OFL 1.1) unless a static TTF/OTF is imported.',
    },
    PDF_FONTS_BUNDLED: {
      ro: 'Fonturile statice TrueType (SIL OFL 1.1) incluse vor fi integrate și subsetate în PDF.',
      it: 'I font statici TrueType (SIL OFL 1.1) inclusi saranno incorporati e ottimizzati nel PDF.',
      en: 'Bundled static SIL OFL 1.1 TrueType fonts will be embedded and subsetted.',
    },
    PDF_ENGINE_AVAILABLE: {
      ro: 'Motorul PDF Sapira Books (pdf-lib + fontkit) folosește planul fizic Page Layout și Cover Studio cu verificarea MediaBox, BleedBox și TrimBox.',
      it: 'Il motore PDF Sapira Books (pdf-lib + fontkit) utilizza il piano fisico Page Layout e Cover Studio con verifica MediaBox, BleedBox e TrimBox.',
      en: 'Sapira Books PDF engine (pdf-lib + fontkit) consumes the immutable Page Layout and Cover Studio plans with MediaBox/BleedBox/TrimBox verification.',
    },
    EPUBCHECK_UNAVAILABLE: {
      ro: 'Validarea externă EPUBCheck nu este configurată în acest mediu local.',
      it: 'La validazione esterna EPUBCheck non è configurata in questo ambiente locale.',
      en: 'External EPUBCheck validation is not available in this repository run.',
    },
    COVER_IMAGE_MISSING: {
      ro: 'Un strat imagine vizibil din copertă face referire la o resursă lipsă.',
      it: 'Un livello immagine visibile della copertina fa riferimento a una risorsa mancante.',
      en: 'A visible cover image layer references a missing asset.',
    },
    COVER_SPINE_MISSING: {
      ro: 'Coperta completă (wrap) nu are o lățime de cotor confirmată pentru această configurație.',
      it: 'La copertina completa (wrap) non ha una larghezza del dorso confermata per questa configurazione.',
      en: 'The wrap cover has no confirmed spine width for this configuration.',
    },
    COVER_SPINE_PROVISIONAL: {
      ro: 'Lățimea manuală a cotorului nu este confirmată de tipografie; exportul este marcat ca probă provizorie.',
      it: 'La larghezza manuale del dorso non è confermata dalla tipografia; l’esportazione è contrassegnata come bozza provvisoria.',
      en: 'A manual spine width is not supplier-confirmed; output is labeled as a provisional proof.',
    },
  };
  return map[check.code] ? tr(language, map[check.code]) : check.message;
}

function humanCheckTitle(code: string, language: SapiraLanguage): string {
  const map: Record<string, { ro: string; it: string; en: string }> = {
    META_TITLE_MISSING: { ro: 'Titlul cărții lipsește', it: 'Titolo del libro mancante', en: 'Missing book title' },
    META_TITLE_PRESENT: { ro: 'Titlul cărții este definit', it: 'Titolo del libro presente', en: 'Book title present' },
    META_LANGUAGE_UNMAPPED: { ro: 'Cod de limbă nerecunoscut', it: 'Codice lingua non riconosciuto', en: 'Unrecognized language tag' },
    META_LANGUAGE_PRESENT: { ro: 'Limba manuscrisului este validă', it: 'Lingua del manoscritto valida', en: 'Manuscript language valid' },
    META_AUTHOR_ABSENT: { ro: 'Autor necompletat', it: 'Autore non indicato', en: 'Author omitted' },
    CONTENT_EMPTY: { ro: 'Manuscris fără capitole', it: 'Manoscritto senza capitoli', en: 'No chapters in manuscript' },
    CONTENT_CHAPTERS_PRESENT: { ro: 'Capitole pregătite', it: 'Capitoli pronti', en: 'Chapters captured' },
    EPUB_IMAGE_ALT_MISSING: { ro: 'Text alternativ lipsă la imagini', it: 'Testo alternativo mancante', en: 'Missing image alt text' },
    PDF_IMAGE_FORMAT_UNSUPPORTED: { ro: 'Format imagine neacceptat în PDF', it: 'Formato immagine non supportato in PDF', en: 'Unsupported PDF image format' },
    PDF_FONT_FALLBACK_NOTICE: { ro: 'Font de sistem — se folosește Noto OFL', it: 'Font di sistema — usato Noto OFL', en: 'System font — bundled Noto OFL fallback' },
    PDF_FONTS_BUNDLED: { ro: 'Fonturi statice OFL integrate', it: 'Font statici OFL integrati', en: 'Bundled static OFL fonts' },
    PDF_ENGINE_AVAILABLE: { ro: 'Motor PDF Books disponibil', it: 'Motore PDF Books disponibile', en: 'Books PDF engine ready' },
    EPUBCHECK_UNAVAILABLE: { ro: 'Validare externă EPUBCheck neexecutată', it: 'Validazione esterna EPUBCheck non eseguita', en: 'External EPUBCheck not run' },
    COVER_IMAGE_MISSING: { ro: 'Imagine copertă lipsă', it: 'Immagine copertina mancante', en: 'Missing cover image asset' },
    COVER_SPINE_MISSING: { ro: 'Lățime cotor neconfirmată', it: 'Larghezza dorso non confermata', en: 'Wrap spine width missing' },
    COVER_SPINE_PROVISIONAL: { ro: 'Cotor manual (probă provizorie)', it: 'Dorso manuale (bozza provvisoria)', en: 'Manual spine width (provisional proof)' },
    ACTIVE_DRAFT_NOT_SAVED: { ro: 'Capitol activ nesalvat', it: 'Capitolo attivo non salvato', en: 'Unsaved active chapter draft' },
  };
  return map[code] ? tr(language, map[code]) : code.replaceAll('_', ' ');
}

function measureCanvasTextUm(text: string, family: string, sizePt: number, weight = 400, italic = false): number {
  const umPerPx = 25_400 / 96;
  const px = sizePt * (96 / 72);
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.font = `${italic ? 'italic ' : ''}${weight} ${px}px "${family}", Georgia, serif`;
      return Math.round(ctx.measureText(text).width * umPerPx);
    }
  }
  return Math.round(Array.from(text).length * sizePt * 185);
}

function verifyEpubBytes(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const entries = new Map<string, Uint8Array>();
  let offset = 0;
  while (offset + 30 <= bytes.length && view.getUint32(offset, true) === 0x04034b50) {
    const method = view.getUint16(offset + 8, true);
    const size = view.getUint32(offset + 18, true);
    const nameLength = view.getUint16(offset + 26, true);
    const extraLength = view.getUint16(offset + 28, true);
    const start = offset + 30 + nameLength + extraLength;
    if (start + size > bytes.length) throw new Error('epub-zip-truncated');
    const name = new TextDecoder().decode(bytes.subarray(offset + 30, offset + 30 + nameLength));
    if (method !== 0 || entries.has(name)) throw new Error('epub-zip-method-or-duplicate');
    entries.set(name, bytes.subarray(start, start + size));
    offset = start + size;
  }
  if (entries.keys().next().value !== 'mimetype' || new TextDecoder().decode(entries.get('mimetype')) !== 'application/epub+zip') throw new Error('epub-ocf-mimetype-invalid');
  for (const required of ['META-INF/container.xml', 'EPUB/package.opf', 'EPUB/nav.xhtml', 'EPUB/styles/book.css']) if (!entries.has(required)) throw new Error(`epub-entry-missing:${required}`);
  const decoder = new TextDecoder();
  const opf = decoder.decode(entries.get('EPUB/package.opf'));
  const nav = decoder.decode(entries.get('EPUB/nav.xhtml'));
  if (!opf.includes('version="3.0"') || !opf.includes('properties="nav"') || !/<dc:title>[^<]+<\/dc:title>/.test(opf) || !/<dc:language>[^<]+<\/dc:language>/.test(opf)) throw new Error('epub-opf-invalid');
  for (const href of [...opf.matchAll(/\bhref="([^"]+)"/g)].map((item) => item[1])) {
    const resolved = `EPUB/${href}`.replace(/[^/]+\/\.\.\//g, '');
    if (href.startsWith('../') || !entries.has(resolved)) throw new Error(`epub-manifest-reference-missing:${href}`);
  }
  for (const href of [...nav.matchAll(/\bhref="([^"]+)"/g)].map((item) => item[1])) {
    if (href.startsWith('http:') || href.startsWith('https:') || href.startsWith('//')) throw new Error('epub-nav-external-reference');
    const [file] = href.split('#');
    if (file && !entries.has(`EPUB/text/${file}`)) throw new Error(`epub-nav-reference-missing:${href}`);
  }
  return { entries: entries.size };
}

async function bytesHash(bytes: Uint8Array) {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', copy.buffer))).map((value) => value.toString(16).padStart(2, '0')).join('');
}

async function loadCustomStaticFonts(): Promise<CustomPdfFontInput[]> {
  try {
    const stored = await listStoredCustomFonts();
    return stored
      .filter((font) => font.format === 'ttf' || font.format === 'otf')
      .map((font) => ({
        family: font.family,
        weight: font.weight || 400,
        italic: /italic|oblique/i.test(font.style || ''),
        bytes: new Uint8Array(font.data),
      }));
  } catch {
    return [];
  }
}

export function PublishingExportStudio({ project, draftHtml, activeChapterId, language, onUpdateChapters }: { project: SapiraBookProject; draftHtml: string; activeChapterId?: string; language: SapiraLanguage; onUpdateChapters?: (chapters: SapiraBookProject['chapters']) => void }) {
  const [surface, setSurface] = useState<Surface>('preflight');
  const [targetFilter, setTargetFilter] = useState<TargetFilter>('all');
  const [includeCover, setIncludeCover] = useState(false);
  const [checksVersion, setChecksVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [acceptUnvalidated, setAcceptUnvalidated] = useState(false);
  const [acceptPdfWarnings, setAcceptPdfWarnings] = useState(false);
  const [currentFingerprint, setCurrentFingerprint] = useState('');
  const [status, setStatus] = useState('');
  const [installedFontFamilies, setInstalledFontFamilies] = useState<string[]>([]);
  const fontFileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingFontFamilyRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    void listStoredCustomFonts()
      .then((list) => {
        if (!alive) return;
        const staticFamilies = list
          .filter((font) => font.format === 'ttf' || font.format === 'otf')
          .map((font) => font.family);
        setInstalledFontFamilies(staticFamilies);
      })
      .catch(() => {
        if (alive) setInstalledFontFamilies([]);
      });
    return () => { alive = false; };
  }, [checksVersion]);

  const handleManualFontFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setBusy(true);
    setStatus('');
    try {
      const targetFamily = pendingFontFamilyRef.current;
      let installed = 0;
      for (const file of Array.from(files)) {
        await installCustomFontFile(file, files.length === 1 ? targetFamily : undefined);
        installed++;
      }
      pendingFontFamilyRef.current = undefined;
      setChecksVersion((v) => v + 1);
      setStatus(tr(language, {
        ro: installed === 1 ? 'Fontul static (.ttf/.otf) a fost încărcat și va fi integrat direct în PDF.' : `${installed} fonturi statice au fost încărcate pentru PDF.`,
        it: installed === 1 ? 'Font statico (.ttf/.otf) caricato per l’esportazione PDF.' : `${installed} font statici caricati per PDF.`,
        en: installed === 1 ? 'Static font (.ttf/.otf) imported and ready for PDF embedding.' : `${installed} static fonts imported for PDF embedding.`,
      }));
    } catch {
      setStatus(tr(language, {
        ro: 'Fișierul font nu a putut fi încărcat. Selectează un fișier .ttf sau .otf valid.',
        it: 'Impossibile caricare il font. Seleziona un file .ttf o .otf valido.',
        en: 'Could not import font file. Select a valid .ttf or .otf file.',
      }));
    } finally {
      setBusy(false);
      if (fontFileInputRef.current) fontFileInputRef.current.value = '';
    }
  };
  const [history, setHistory] = useState<HistoryItem[]>(() => {
    try { return JSON.parse(localStorage.getItem(historyKey(project.id)) || '[]') as HistoryItem[]; } catch { return []; }
  });
  useEffect(() => {
    try { setHistory(JSON.parse(localStorage.getItem(historyKey(project.id)) || '[]') as HistoryItem[]); }
    catch { setHistory([]); }
  }, [project.id]);

  const handleConvertUnsupportedPdfImages = async () => {
    if (!onUpdateChapters || busy) return;
    setBusy(true);
    setStatus('');
    try {
      const res = await convertNonPdfImagesInChapters(project.chapters);
      if (res.convertedCount > 0) {
        onUpdateChapters(res.chapters);
        setChecksVersion((v) => v + 1);
        setStatus(tr(language, {
          ro: res.failedCount > 0
            ? `${res.convertedCount} imagini convertite în PNG compatibil PDF (${res.failedCount} nu au putut fi decodate).`
            : `${res.convertedCount} imagini convertite automat în PNG compatibil PDF.`,
          it: `${res.convertedCount} immagini convertite in PNG compatibile PDF.`,
          en: `${res.convertedCount} image(s) converted to PDF-compatible PNG.`,
        }));
      } else {
        setStatus(tr(language, {
          ro: 'Nicio imagine nu a putut fi convertită (verifică sursa imaginilor în manuscris).',
          it: 'Nessuna immagine convertita (controlla il manoscritto).',
          en: 'No images could be converted (check image sources in manuscript).',
        }));
      }
    } finally {
      setBusy(false);
    }
  };

  const currentChapter = project.chapters.find((chapter) => chapter.id === (activeChapterId || project.lastChapterId));
  const draftPending = Boolean(currentChapter && currentChapter.html !== draftHtml);

  const checks = useMemo(() => {
    void checksVersion;
    const base = publishingPreflight(project, installedFontFamilies);
    if (draftPending) {
      base.push({
        code: 'ACTIVE_DRAFT_NOT_SAVED',
        severity: 'BLOCKER',
        target: ['epub', 'digital-pdf', 'interior-pdf', 'print-both'],
        category: 'content',
        message: tr(language, { ro: 'Capitolul activ are modificări care nu fac parte din versiunea salvată. Salvează-l înainte de export.', it: 'Il capitolo attivo contiene modifiche non incluse nella versione salvata. Salvalo prima di esportare.', en: 'The active chapter has edits not included in the saved revision. Save it before exporting.' }),
      });
    }
    return base;
  }, [project, draftPending, language, checksVersion]);

  const snapshotFingerprint = useMemo(() => fingerprintBookProject(project), [project]);
  useEffect(() => {
    let active = true;
    void snapshotFingerprint.then((fingerprint) => {
      if (active) {
        setCurrentFingerprint(fingerprint);
        setAcceptUnvalidated(false);
        setAcceptPdfWarnings(false);
      }
    });
    return () => { active = false; };
  }, [snapshotFingerprint]);

  const historyCurrent = (item: HistoryItem) => Boolean(currentFingerprint) && item.fingerprint === currentFingerprint;
  const nav = labels(language);
  const availableChecks = (target: PublishingTarget) => checks.filter((check) => check.target.includes(target));
  const filteredChecks = targetFilter === 'all' ? checks : availableChecks(targetFilter);
  const severityOrder: PublishingSeverity[] = ['BLOCKER', 'WARNING', 'NOT_RUN', 'OK', 'NOT_APPLICABLE'];
  const groupedChecks = severityOrder
    .map((sev) => ({ severity: sev, items: filteredChecks.filter((c) => c.severity === sev) }))
    .filter((group) => group.items.length > 0);

  const hasBlockers = (target: PublishingTarget) => availableChecks(target).some((c) => c.severity === 'BLOCKER');
  const hasWarnings = (target: PublishingTarget) => availableChecks(target).some((c) => c.severity === 'WARNING');
  const epubBlocked = hasBlockers('epub') || !acceptUnvalidated;
  const interiorBlocked = hasBlockers('interior-pdf') || (hasWarnings('interior-pdf') && !acceptPdfWarnings);
  const coverBlocked = hasBlockers('cover-pdf') || (hasWarnings('cover-pdf') && !acceptPdfWarnings);
  const printBothBlocked = hasBlockers('print-both') || hasBlockers('interior-pdf') || hasBlockers('cover-pdf') || ((hasWarnings('print-both') || hasWarnings('interior-pdf') || hasWarnings('cover-pdf')) && !acceptPdfWarnings);
  const digitalPdfBlocked = hasBlockers('digital-pdf') || (hasWarnings('digital-pdf') && !acceptPdfWarnings);

  const report = async (target: PublishingTarget, checkRows: PublishingCheck[], output?: Partial<HistoryItem>, fingerprint?: string) => ({
    format: 'sapira-publishing-report',
    version: 1,
    createdAt: new Date().toISOString(),
    projectId: project.id,
    sourceRevision: project.revision,
    sourceFingerprint: fingerprint || await snapshotFingerprint,
    target,
    profile: target === 'epub' ? 'epub-3-reflowable' : target === 'digital-pdf' ? 'books-pdf-digital-rgb' : 'books-pdf-print-boxes-rgb',
    exporter: {
      name: target === 'epub' ? 'Sapira Books EPUB' : 'Sapira Books PDF Engine (pdf-lib + fontkit)',
      version: '1.0',
    },
    checks: checkRows.map(({ code, severity, target: targets, message, evidence }) => ({ code, severity, targets, message, evidence })),
    warningAcknowledgements: target === 'epub' && acceptUnvalidated
      ? checkRows.filter((check) => check.severity === 'WARNING' || check.severity === 'NOT_RUN').map((check) => check.code)
      : acceptPdfWarnings
        ? checkRows.filter((check) => check.severity === 'WARNING').map((check) => check.code)
        : [],
    output: output ? { fileName: output.fileName, size: output.size, sha256: output.sha256, status: output.status } : null,
    externalValidation: { epubCheck: 'NOT_RUN', reason: 'EPUBCheck executable is not configured in this environment.' },
    limitations: ['This report is not printer or platform certification.'],
  });

  const appendHistory = (projectId: string, items: HistoryItem[]) => {
    setHistory((prev) => {
      const next = [...items, ...prev].slice(0, 100);
      try { localStorage.setItem(historyKey(projectId), JSON.stringify(next)); } catch (error) { console.warn('[books-publishing-history]', error); }
      return next;
    });
  };

  const savePdfArtifact = async (
    snapshot: SapiraBookProject,
    fingerprint: string,
    target: 'interior-pdf' | 'cover-pdf' | 'digital-pdf',
    suffix: string,
    rendered: RenderedPdfResult,
  ): Promise<HistoryItem | null> => {
    const hash = await bytesHash(rendered.bytes);
    const fileName = `${snapshot.title}-${suffix}.pdf`;
    const native = window.sapira?.saveBooksPublishingExport;
    if (!native) throw new Error('publishing-native-save-unavailable');
    const saved = await native({ data: rendered.bytes, name: fileName, format: 'pdf' });
    if (saved.canceled) return null;
    if (saved.sha256 !== hash || saved.size !== rendered.bytes.length) throw new Error('pdf-saved-bytes-mismatch');
    const item: HistoryItem = {
      id: crypto.randomUUID(),
      createdAt: Date.now(),
      target,
      revision: snapshot.revision,
      fingerprint,
      fileName,
      filePath: saved.filePath,
      size: rendered.bytes.length,
      sha256: hash,
      status: 'completed',
      warnings: rendered.warnings,
    };
    const postflightCheck: PublishingCheck = {
      code: 'PDF_BYTE_POSTFLIGHT',
      severity: 'OK',
      target: [target],
      message: tr(language, {
        ro: 'Structura PDF, MediaBox/TrimBox/BleedBox, fonturile integrate și ToUnicode CMap au fost verificate pe bytes-ul generat.',
        it: 'Struttura PDF, MediaBox/TrimBox/BleedBox, font incorporati e ToUnicode CMap sono stati verificati sui byte generati.',
        en: 'PDF structure, MediaBox/TrimBox/BleedBox, embedded fonts and ToUnicode CMaps were verified on generated bytes.',
      }),
      evidence: `${rendered.postflight.pageCount}p; ${rendered.postflight.embeddedFontCount} fonts; ${item.size} bytes; SHA-256 ${hash}`,
    };
    const json = await report(target, [...availableChecks(target), postflightCheck], item, fingerprint);
    const jsonBytes = new TextEncoder().encode(JSON.stringify(json, null, 2));
    await native({ data: jsonBytes, name: `${snapshot.title}-${suffix}-report.json`, format: 'json' });
    return item;
  };

  const exportPdfTarget = async (target: 'interior-pdf' | 'cover-pdf' | 'print-both' | 'digital-pdf') => {
    if (busy || draftPending) return;
    setBusy(true);
    setStatus(tr(language, { ro: 'Se generează PDF-ul…', it: 'Generazione PDF…', en: 'Generating PDF…' }));
    try {
      const snapshot = structuredClone(project);
      const fingerprint = await fingerprintBookProject(snapshot);
      const browserProvider = createBrowserFontProvider('./fonts/pdf');
      const customFonts = await loadCustomStaticFonts();
      const fontProvider = { ...browserProvider, customFonts };
      const design = snapshot.publicationDesign || DEFAULT_PUBLICATION_DESIGN;
      const layoutSettings = snapshot.pageLayout || DEFAULT_PAGE_LAYOUT;

      const buildPlan = () => {
        const blocks = blocksFromProject(snapshot, layoutSettings.sections);
        return paginateBook({
          project: snapshot,
          design,
          settings: layoutSettings,
          blocks,
          fontIdentity: `${design.typography.bodyFamily}|${design.typography.titleFamily}:pdf-v1`,
          measureTextUm: measureCanvasTextUm,
        });
      };

      const savedItems: HistoryItem[] = [];
      if (target === 'interior-pdf' || target === 'digital-pdf') {
        const plan = buildPlan();
        const rendered = await renderInteriorPdf({ project: snapshot, plan, target, fontProvider });
        const item = await savePdfArtifact(snapshot, fingerprint, target, target === 'digital-pdf' ? 'digital' : 'interior', rendered);
        if (!item) { setStatus(tr(language, { ro: 'Export anulat.', it: 'Esportazione annullata.', en: 'Export cancelled.' })); return; }
        savedItems.push(item);
      } else if (target === 'cover-pdf') {
        const rendered = await renderCoverPdf({ project: snapshot, fontProvider });
        const item = await savePdfArtifact(snapshot, fingerprint, 'cover-pdf', 'cover', rendered);
        if (!item) { setStatus(tr(language, { ro: 'Export anulat.', it: 'Esportazione annullata.', en: 'Export cancelled.' })); return; }
        savedItems.push(item);
      } else {
        const plan = buildPlan();
        const interior = await renderInteriorPdf({ project: snapshot, plan, target: 'interior-pdf', fontProvider });
        const cover = await renderCoverPdf({ project: snapshot, fontProvider });
        const interiorItem = await savePdfArtifact(snapshot, fingerprint, 'interior-pdf', 'interior', interior);
        if (!interiorItem) { setStatus(tr(language, { ro: 'Export anulat.', it: 'Esportazione annullata.', en: 'Export cancelled.' })); return; }
        savedItems.push(interiorItem);
        const coverItem = await savePdfArtifact(snapshot, fingerprint, 'cover-pdf', 'cover', cover);
        if (coverItem) savedItems.push(coverItem);
      }

      if (savedItems.length) appendHistory(snapshot.id, savedItems);
      setStatus(tr(language, { ro: 'PDF exportat și verificat structural (MediaBox/TrimBox/BleedBox + fonturi integrate).', it: 'PDF esportato e verificato strutturalmente (MediaBox/TrimBox/BleedBox + font incorporati).', en: 'PDF exported and byte-verified (MediaBox/TrimBox/BleedBox + embedded fonts).' }));
    } catch (error) {
      console.error('[books-pdf-export]', error);
      const detail = error instanceof Error && error.message ? ` (${error.message})` : '';
      setStatus(`${tr(language, { ro: 'Exportul PDF a eșuat. Niciun fișier nu a fost confirmat ca valid.', it: 'Esportazione PDF non riuscita. Nessun file è stato confermato come valido.', en: 'PDF export failed. No file was confirmed as valid.' })}${detail}`);
    } finally {
      setBusy(false);
    }
  };

  const exportEpub = async () => {
    if (busy || epubBlocked || draftPending) return;
    setBusy(true); setStatus(tr(language, { ro: 'Se pregătește EPUB…', it: 'Preparazione EPUB…', en: 'Preparing EPUB…' }));
    try {
      const snapshot = structuredClone(project);
      const fingerprint = await fingerprintBookProject(snapshot);
      const result = await makeBookEpub(snapshot, includeCover);
      const postflight = verifyEpubBytes(result.bytes);
      const hash = await bytesHash(result.bytes);
      const fileName = `${snapshot.title}.epub`;
      const native = window.sapira?.saveBooksPublishingExport;
      if (!native) throw new Error('publishing-native-save-unavailable');
      const saved = await native({ data: result.bytes, name: fileName, format: 'epub' });
      if (saved.canceled) { setStatus(tr(language, { ro: 'Export anulat.', it: 'Esportazione annullata.', en: 'Export cancelled.' })); return; }
      if (saved.sha256 !== hash || saved.size !== result.bytes.length) throw new Error('epub-saved-bytes-mismatch');
      const item: HistoryItem = { id: crypto.randomUUID(), createdAt: Date.now(), target: 'epub', revision: snapshot.revision, fingerprint, fileName, filePath: saved.filePath, size: result.bytes.length, sha256: hash, status: 'completed', warnings: [...result.warnings, 'EPUBCheck validation was not run.'] };
      appendHistory(snapshot.id, [item]);
      const extraCheck: PublishingCheck = { code: 'EPUB_INTERNAL_POSTFLIGHT', severity: 'OK', target: ['epub'], message: tr(language, { ro: 'Structura OCF, mimetype, manifest, cuprinsul și referințele interne au fost verificate pe bytes-ul generat.', it: 'Struttura OCF, mimetype, manifest, sommario e riferimenti interni sono stati verificati sui byte generati.', en: 'OCF structure, mimetype, manifest, navigation and internal references were checked against generated bytes.' }), evidence: `${postflight.entries} entries; ${item.size} bytes; SHA-256 ${hash}` };
      const json = await report('epub', [...availableChecks('epub'), extraCheck], item, fingerprint);
      const jsonBytes = new TextEncoder().encode(JSON.stringify(json, null, 2));
      await native({ data: jsonBytes, name: `${snapshot.title}-publishing-report.json`, format: 'json' });
      setStatus(tr(language, { ro: 'EPUB exportat și verificat structural.', it: 'EPUB esportato e verificato strutturalmente.', en: 'EPUB exported and structurally checked.' }));
    } catch (error) {
      console.error('[books-publishing-export]', error);
      setStatus(tr(language, { ro: 'Exportul EPUB a eșuat. Niciun fișier nu a fost confirmat ca valid.', it: 'Esportazione EPUB non riuscita. Nessun file è stato confermato come valido.', en: 'EPUB export failed. No file was confirmed as valid.' }));
    } finally { setBusy(false); }
  };

  const exportReport = async () => {
    const json = await report(surface === 'digital' ? 'epub' : 'interior-pdf', checks);
    const data = new TextEncoder().encode(JSON.stringify(json, null, 2));
    if (window.sapira?.saveBooksPublishingExport) await window.sapira.saveBooksPublishingExport({ data, name: `${project.title}-publishing-report.json`, format: 'json' });
    else { const url = URL.createObjectURL(new Blob([data], { type: 'application/json' })); const anchor = document.createElement('a'); anchor.href = url; anchor.download = `${project.title}-publishing-report.json`; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1200); }
  };

  const targetFilters: TargetFilter[] = ['all', 'interior-pdf', 'cover-pdf', 'print-both', 'digital-pdf', 'epub'];
  const nativeAvailable = Boolean(window.sapira?.saveBooksPublishingExport);

  return <section className="desk-books-export-studio" aria-label={tr(language, { ro: 'Publicare și export', it: 'Pubblicazione ed esportazione', en: 'Publishing & Export' })}>
    <input
      ref={fontFileInputRef}
      type="file"
      accept=".ttf,.otf"
      multiple
      hidden
      onChange={(event) => void handleManualFontFiles(event.target.files)}
    />
    <aside className="desk-books-export-nav">
      <strong>{tr(language, { ro: 'Publicare și export', it: 'Pubblicazione ed esportazione', en: 'Publishing & Export' })}</strong>
      {(['preflight', 'print', 'digital', 'history'] as Surface[]).map((key) => (
        <button key={key} type="button" className={surface === key ? 'is-active' : ''} onClick={() => setSurface(key)}>
          {nav[key]}
          {key === 'preflight' && <span>{checks.filter((check) => check.severity === 'BLOCKER').length}</span>}
        </button>
      ))}
    </aside>
    <div className="desk-books-export-main">
      <header className="desk-books-export-head">
        <div>
          <small>{tr(language, { ro: 'SAPIRA BOOKS', it: 'SAPIRA BOOKS', en: 'SAPIRA BOOKS' })}</small>
          <h2>{nav[surface]}</h2>
          <p>{tr(language, { ro: 'Export local pentru revizia salvată a proiectului.', it: 'Esportazione locale della revisione salvata del progetto.', en: 'Local exports from the saved project revision.' })} · r{project.revision}</p>
        </div>
        <div className="desk-books-export-actions">
          <button type="button" className="sp-btn is-sm" onClick={() => setChecksVersion((version) => version + 1)}><RefreshCw size={14} />{tr(language, { ro: 'Rulează din nou', it: 'Esegui di nuovo', en: 'Run again' })}</button>
          <button type="button" className="sp-btn is-sm" onClick={exportReport}><FileText size={14} />{tr(language, { ro: 'Exportă raport', it: 'Esporta rapporto', en: 'Export report' })}</button>
        </div>
      </header>

      {surface === 'preflight' && <div className="desk-books-export-preflight">
        <div className="desk-books-export-filters" role="tablist" aria-label={tr(language, { ro: 'Filtrare după țintă', it: 'Filtra per target', en: 'Filter by target' })}>
          {targetFilters.map((tf) => {
            const count = tf === 'all' ? checks.filter((c) => c.severity === 'BLOCKER').length : availableChecks(tf).filter((c) => c.severity === 'BLOCKER').length;
            return (
              <button key={tf} type="button" role="tab" aria-selected={targetFilter === tf} className={targetFilter === tf ? 'is-active' : ''} onClick={() => setTargetFilter(tf)}>
                {targetLabel(tf, language)}
                {count > 0 && <span>{count}</span>}
              </button>
            );
          })}
        </div>
        <div className="desk-books-export-checks">
          {groupedChecks.map((group) => (
            <div key={group.severity} className="desk-books-export-group">
              <h3 className={`desk-books-export-group-title is-${group.severity.toLowerCase()}`}>
                {severityGroupLabel(group.severity, language)} <span>{group.items.length}</span>
              </h3>
              {group.items.map((check) => (
                <article key={check.code} className={`desk-books-export-check is-${check.severity.toLowerCase()}`}>
                  <span className="desk-books-export-check-icon">
                    {check.severity === 'OK' ? <Check size={16} /> : check.severity === 'BLOCKER' ? <AlertCircle size={16} /> : check.severity === 'WARNING' ? <AlertTriangle size={16} /> : <ShieldCheck size={16} />}
                  </span>
                  <div>
                    <strong>{humanCheckTitle(check.code, language)}</strong>
                    <p>{humanCheckMessage(check, language)}</p>
                    {check.evidence && <small>{check.evidence}</small>}
                    <div className="desk-books-export-targets">
                      {check.target.map((target) => <span key={target}>{targetLabel(target, language)}</span>)}
                    </div>
                    {check.code === 'PDF_IMAGE_FORMAT_UNSUPPORTED' && onUpdateChapters && (
                      <div style={{ marginTop: 8 }}>
                        <button
                          type="button"
                          className="sp-btn is-sm is-primary"
                          disabled={busy}
                          onClick={() => void handleConvertUnsupportedPdfImages()}
                        >
                          <RefreshCw size={13} />
                          {tr(language, {
                            ro: 'Convertește imaginile în PNG pentru PDF',
                            it: 'Converti immagini in PNG per PDF',
                            en: 'Convert images to PNG for PDF',
                          })}
                        </button>
                      </div>
                    )}
                    {check.code === 'PDF_FONT_FALLBACK_NOTICE' && (
                      <div style={{ marginTop: 8 }}>
                        <button
                          type="button"
                          className="sp-btn is-sm is-primary"
                          disabled={busy}
                          onClick={() => {
                            const missingList = (check.evidence || '').split(',').map((s) => s.trim()).filter(Boolean);
                            pendingFontFamilyRef.current = missingList.length === 1 ? missingList[0] : undefined;
                            fontFileInputRef.current?.click();
                          }}
                        >
                          <Upload size={13} />
                          {tr(language, {
                            ro: `Adaugă font manual (${check.evidence || '.ttf / .otf'})`,
                            it: `Aggiungi font manualmente (${check.evidence || '.ttf / .otf'})`,
                            en: `Import font manually (${check.evidence || '.ttf / .otf'})`,
                          })}
                        </button>
                      </div>
                    )}
                  </div>
                  <b>{severityBadgeLabel(check.severity, language)}</b>
                </article>
              ))}
            </div>
          ))}
        </div>
      </div>}

      {surface === 'print' && <div className="desk-books-export-print">
        {(hasWarnings('interior-pdf') || hasWarnings('cover-pdf') || hasWarnings('print-both')) && (
          <label className="desk-books-export-ack desk-books-export-print-ack">
            <input type="checkbox" checked={acceptPdfWarnings} onChange={(event) => setAcceptPdfWarnings(event.target.checked)} />
            {tr(language, { ro: 'Confirm avertismentele de tipar (ex. fallback font Noto OFL sau cotor provizoriu).', it: 'Confermo gli avvisi di stampa (es. fallback font Noto OFL o dorso provvisorio).', en: 'Acknowledge print warnings (e.g. bundled Noto OFL fallback or provisional spine).' })}
          </label>
        )}
        <div className="desk-books-export-cards">
          <section>
            <h3>{targetLabel('interior-pdf', language)}</h3>
            <p>{tr(language, { ro: 'Consumă planul fizic Page Layout fără reflow, cu MediaBox, BleedBox și TrimBox asimetric (recto/verso) și fonturi TTF integrate.', it: 'Usa il piano fisico Page Layout senza reflow, con MediaBox, BleedBox e TrimBox asimmetrico (recto/verso) e font TTF incorporati.', en: 'Consumes the immutable Page Layout plan without reflow, with asymmetric recto/verso MediaBox/BleedBox/TrimBox and embedded TTF fonts.' })}</p>
            <button type="button" className="sp-btn is-primary" onClick={() => exportPdfTarget('interior-pdf')} disabled={busy || interiorBlocked || draftPending || !nativeAvailable}>
              <Download size={15} />{busy ? tr(language, { ro: 'Se exportă…', it: 'Esportazione…', en: 'Exporting…' }) : tr(language, { ro: 'Exportă PDF interior', it: 'Esporta PDF interno', en: 'Export Interior PDF' })}
            </button>
          </section>
          <section>
            <h3>{targetLabel('cover-pdf', language)}</h3>
            <p>{tr(language, { ro: 'Exportă compoziția Cover Studio (față sau wrap complet cu cotor și bleed) la dimensiuni fizice exacte.', it: 'Esporta la composizione Cover Studio (fronte o wrap completo con dorso e abbondanza) a dimensioni fisiche esatte.', en: 'Exports the Cover Studio composition (front or full wrap with spine and bleed) at exact physical dimensions.' })}</p>
            <button type="button" className="sp-btn is-primary" onClick={() => exportPdfTarget('cover-pdf')} disabled={busy || coverBlocked || draftPending || !nativeAvailable}>
              <Download size={15} />{busy ? tr(language, { ro: 'Se exportă…', it: 'Esportazione…', en: 'Exporting…' }) : tr(language, { ro: 'Exportă PDF copertă', it: 'Esporta PDF copertina', en: 'Export Cover PDF' })}
            </button>
          </section>
          <section>
            <h3>{targetLabel('print-both', language)}</h3>
            <p>{tr(language, { ro: 'Generează coordonat PDF interior și PDF copertă din același snapshot imutabil al reviziei curente.', it: 'Genera in modo coordinato PDF interno e PDF copertina dallo stesso snapshot immutabile della revisione corrente.', en: 'Generates coordinated Interior and Cover PDFs from the same immutable revision snapshot.' })}</p>
            <button type="button" className="sp-btn" onClick={() => exportPdfTarget('print-both')} disabled={busy || printBothBlocked || draftPending || !nativeAvailable}>
              <Download size={15} />{tr(language, { ro: 'Exportă ambele PDF-uri', it: 'Esporta entrambi i PDF', en: 'Export Interior + Cover' })}
            </button>
          </section>
        </div>
        {!nativeAvailable && <small className="desk-books-export-note">{tr(language, { ro: 'Exportul PDF necesită dialogul de salvare local Sapira Desk.', it: 'L’esportazione PDF richiede la finestra di salvataggio locale di Sapira Desk.', en: 'PDF export requires Sapira Desk’s local save dialog.' })}</small>}
      </div>}

      {surface === 'digital' && <div className="desk-books-export-digital">
        <section>
          <h3>{tr(language, { ro: 'EPUB reflowable', it: 'EPUB reflowable', en: 'Reflowable EPUB' })}</h3>
          <p>{tr(language, { ro: 'Capitolele și imaginile locale sunt exportate în ordinea manuscrisului. Layout-ul fizic și paginile albe nu sunt incluse.', it: 'Capitoli e immagini locali vengono esportati nell’ordine del manoscritto. Il layout fisico e le pagine bianche non sono inclusi.', en: 'Chapters and local images are exported in manuscript order. Physical layout and blank print pages are excluded.' })}</p>
          <label><input type="checkbox" checked={includeCover} onChange={(event) => setIncludeCover(event.target.checked)} disabled={!project.coverDataUrl} />{tr(language, { ro: 'Include coperta legacy ca imagine frontală', it: 'Includi la copertina legacy come immagine frontale', en: 'Include the legacy cover as a front cover image' })}</label>
          <small>{project.coverDataUrl ? tr(language, { ro: 'Imaginea editabilă din Cover Studio nu este inclusă automat; această opțiune folosește doar coperta legacy.', it: 'L’immagine modificabile di Cover Studio non è inclusa automaticamente; questa opzione usa solo la copertina legacy.', en: 'The editable Cover Studio composition is not included automatically; this option uses only the legacy cover image.' }) : tr(language, { ro: 'Nu există copertă legacy pentru proiect.', it: 'Il progetto non contiene una copertina legacy.', en: 'This project has no legacy cover image.' })}</small>
          <label className="desk-books-export-ack"><input type="checkbox" checked={acceptUnvalidated} onChange={(event) => setAcceptUnvalidated(event.target.checked)} />{tr(language, { ro: 'Accept avertismentele aplicabile și validarea EPUBCheck neexecutată.', it: 'Accetto gli avvisi applicabili e la validazione EPUBCheck non eseguita.', en: 'Accept applicable warnings and EPUBCheck validation not run.' })}</label>
          <button type="button" className="sp-btn is-primary" onClick={exportEpub} disabled={busy || epubBlocked || draftPending || !nativeAvailable}><Download size={15} />{busy ? tr(language, { ro: 'Se exportă…', it: 'Esportazione…', en: 'Exporting…' }) : tr(language, { ro: 'Exportă EPUB', it: 'Esporta EPUB', en: 'Export EPUB' })}</button>
          <hr className="desk-books-export-sep" />
          <h3>{targetLabel('digital-pdf', language)}</h3>
          <p>{tr(language, { ro: 'PDF digital la format trim fără bleed, cu text selectabil Unicode și fonturi TTF integrate.', it: 'PDF digitale in formato trim senza abbondanza, con testo selezionabile Unicode e font TTF incorporati.', en: 'Screen-ready trim-size PDF without bleed, with selectable Unicode text and embedded TTF fonts.' })}</p>
          {hasWarnings('digital-pdf') && (
            <label className="desk-books-export-ack">
              <input type="checkbox" checked={acceptPdfWarnings} onChange={(event) => setAcceptPdfWarnings(event.target.checked)} />
              {tr(language, { ro: 'Confirm avertismentele PDF aplicabile.', it: 'Confermo gli avvisi PDF applicabili.', en: 'Acknowledge applicable PDF warnings.' })}
            </label>
          )}
          <button type="button" className="sp-btn" onClick={() => exportPdfTarget('digital-pdf')} disabled={busy || digitalPdfBlocked || draftPending || !nativeAvailable}><Download size={15} />{tr(language, { ro: 'Exportă PDF digital', it: 'Esporta PDF digitale', en: 'Export Digital PDF' })}</button>
          {!nativeAvailable && <small>{tr(language, { ro: 'Exportul necesită dialogul de salvare local Sapira Desk.', it: 'L’esportazione richiede la finestra di salvataggio locale di Sapira Desk.', en: 'Export requires Sapira Desk’s local save dialog.' })}</small>}
        </section>
        <aside>
          <h3>{tr(language, { ro: 'Date capturate', it: 'Dati acquisiti', en: 'Captured data' })}</h3>
          <dl>
            <div><dt>{tr(language, { ro: 'Capitole', it: 'Capitoli', en: 'Chapters' })}</dt><dd>{project.chapters.length}</dd></div>
            <div><dt>{tr(language, { ro: 'Limbă', it: 'Lingua', en: 'Language' })}</dt><dd>{normalizeEpubLanguage(project.language) || tr(language, { ro: 'Nerecunoscută', it: 'Non riconosciuta', en: 'Unrecognized' })}</dd></div>
            <div><dt>{tr(language, { ro: 'Revizie', it: 'Revisione', en: 'Revision' })}</dt><dd>{project.revision}</dd></div>
          </dl>
        </aside>
      </div>}

      {surface === 'history' && <div className="desk-books-export-history">{history.length ? history.map((item) => (<article key={item.id}><div><strong>{item.fileName}</strong><small>{targetLabel(item.target, language)} · r{item.revision} · {new Date(item.createdAt).toLocaleString(language)}</small><small>{(item.size / 1024).toLocaleString(language, { maximumFractionDigits: 1 })} KB · SHA-256 {item.sha256.slice(0, 16)}…</small>{item.warnings.map((warning) => <small key={warning} className="warning">{warning}</small>)}</div><b className={historyCurrent(item) ? 'current' : 'stale'}>{historyCurrent(item) ? tr(language, { ro: 'Revizie curentă', it: 'Revisione corrente', en: 'Current revision' }) : tr(language, { ro: 'Revizie anterioară', it: 'Revisione precedente', en: 'Earlier revision' })}</b></article>)) : <p>{tr(language, { ro: 'Nu există exporturi înregistrate pentru acest proiect.', it: 'Nessuna esportazione registrata per questo progetto.', en: 'No exports are recorded for this project.' })}</p>}</div>}
      {status && <p className="desk-books-export-status" role="status">{status}</p>}
    </div>
  </section>;
}
