import { safeLink, isImage, imgNode, picture } from "./content.js?v=69a7b027f2";
import { makePDF } from "./pdf.js?v=workspace-review-1";
import { makeBackup, readBackup, pageSettings, pageDimensions, rememberVersion } from "./workspace.js?v=3";
import {
  fonts,
  shapes,
  aligns,
  points,
  shapeNode,
  shapeRun,
  inlineFormat,
  color as parseColor,
} from "./formatting.js?v=6934510164";
import { readOffice, writeOffice } from "./office.js?v=workspace-review-1";

import { pack } from "./package.js?v=ae118b8e06";

import { fileFormat, sourceIdentity, fileFingerprint, pickDocument, pickDocumentDestination,
  writeDocumentFile } from "./local-file.js?v=1";

const $ = (id) => document.getElementById(id);

const words = {
  library: ["My documents", "Documentele mele", "I miei documenti"],
  homepage: ["Homepage", "Pagina principală", "Pagina iniziale"],
  new: ["New document", "Document nou", "Nuovo documento"],
  open: ["Open file", "Deschide fișier", "Apri file"],
  continue: ["Last opened", "Ultimul document", "Ultimo documento"],
  resume: ["Continue", "Continuă", "Continua"],
  recent: ["Other recent documents", "Alte documente recente", "Altri documenti recenti"],
  empty: [
    "Your documents will appear here.",
    "Aici vor apărea documentele tale.",
    "I tuoi documenti appariranno qui.",
  ],
  back: ["Documents", "Documente", "Documenti"],
  saveFile: ["Save to file", "Salvează în fișier", "Salva nel file"],
  overwriteFile: ["Replace file", "Înlocuiește fișierul", "Sostituisci file"],
  writeFileWarning: [
    "Replacing the original can remove comments and advanced formatting. Save a separate copy to keep the original file.",
    "Înlocuirea originalului poate elimina comentarii și formatare avansată. Salvează o copie separată pentru a păstra fișierul original.",
    "La sostituzione dell’originale può rimuovere commenti e formattazione avanzata. Salva una copia separata per conservare il file originale.",
  ],
  fileSaved: ["Saved to file", "Salvat în fișier", "Salvato nel file"],
  fileSavedEarlier: [
    "File saved. Later edits are still in your local library.",
    "Fișierul a fost salvat. Editările ulterioare sunt încă în biblioteca locală.",
    "File salvato. Le modifiche successive sono ancora nella biblioteca locale.",
  ],
  fileChanged: [
    "This file changed outside Sapira Docs. Save a copy to keep both versions.",
    "Fișierul a fost modificat în afara Sapira Docs. Salvează o copie pentru a păstra ambele versiuni.",
    "Il file è stato modificato fuori da Sapira Docs. Salva una copia per conservare entrambe le versioni.",
  ],
  filePermission: [
    "Write access was denied. You can still save a copy.",
    "Accesul la scriere a fost refuzat. Poți salva în continuare o copie.",
    "Accesso in scrittura negato. Puoi comunque salvare una copia.",
  ],
  fileSaveError: [
    "Could not write to the file. Try again or save a copy.",
    "Scrierea în fișier a eșuat. Încearcă din nou sau salvează o copie.",
    "Impossibile scrivere nel file. Riprova o salva una copia.",
  ],
  fileType: ["Choose the same file format.", "Alege același format de fișier.", "Scegli lo stesso formato di file."],
  copy: ["Save a copy", "Salvează o copie", "Salva una copia"],
  paragraph: ["Paragraph", "Paragraf", "Paragrafo"],
  heading: ["Heading", "Titlu", "Titolo"],
  subtitle: ["Subheading", "Subtitlu", "Sottotitolo"],
  music: ["Music", "Muzică", "Musica"],
  audio: ["Choose music", "Alege muzică", "Scegli musica"],
  editable: [
    "Import an editable copy",
    "Importă o copie editabilă",
    "Importa una copia modificabile",
  ],
  reopen: ["A local copy already exists", "Există deja o copie locală", "Esiste già una copia locale"],
  reopenHint: [
    "Continue editing the saved copy or import the selected file as a separate document.",
    "Continuă editarea copiei salvate sau importă fișierul ales ca document separat.",
    "Continua a modificare la copia salvata oppure importa il file selezionato come documento separato.",
  ],
  openSaved: ["Open saved copy", "Deschide copia salvată", "Apri la copia salvata"],
  importSeparate: ["Import as new", "Importă ca document nou", "Importa come nuovo"],
  warning: [
    "This edition imports paragraphs, headings, flat lists, font styles, colors, alignment and simple Sapira shapes. Simple tables, links and embedded PNG/JPEG images are supported. Comments, headers, page layout and advanced formatting are omitted. Your original stays on your device.",
    "Această versiune preia paragrafe, titluri, liste simple, fonturi, culori, aliniere și forme Sapira simple. Sunt acceptate tabele simple, linkuri și imagini PNG/JPEG încorporate. Comentariile, anteturile, aranjarea în pagină și formatarea avansată se omit. Originalul rămâne pe dispozitiv.",
    "Questa versione importa paragrafi, titoli, liste semplici, caratteri, colori, allineamento e forme Sapira semplici. Sono supportati tabelle semplici, link e immagini PNG/JPEG incorporati. Commenti, intestazioni, impaginazione e formattazione avanzata vengono omessi. Il file originale resta sul dispositivo.",
  ],
  cancel: ["Cancel", "Anulează", "Annulla"],
  make: ["Import copy", "Importă copia", "Importa copia"],
  export: ["Download", "Descarcă", "Scarica"],
  close: ["Close", "Închide", "Chiudi"],
  untitled: [
    "Untitled document",
    "Document fără titlu",
    "Documento senza titolo",
  ],
  read: ["Read", "Lectură", "Leggi"],
  edit: ["Edit", "Editează", "Modifica"],
  readingNotice: ["Reading mode", "Mod lectură", "Modalità lettura"],
  saved: ["Saved on device", "Salvat pe dispozitiv", "Salvato sul dispositivo"],
  pending: ["Saving…", "Se salvează…", "Salvataggio…"],
  failed: [
    "Local saving failed. Download a copy before closing.",
    "Salvarea locală a eșuat. Descarcă o copie înainte de închidere.",
    "Salvataggio locale non riuscito. Scarica una copia prima di chiudere.",
  ],
  invalid: [
    "Cannot open this file. Choose an unencrypted DOCX, ODT or PDF.",
    "Fișierul nu poate fi deschis. Alege un DOCX, ODT sau PDF fără parolă.",
    "Impossibile aprire il file. Scegli un DOCX, ODT o PDF non protetto.",
  ],
  size: [
    "This document is too large for this edition.",
    "Documentul este prea mare pentru această versiune.",
    "Documento troppo grande per questa versione.",
  ],
  title: ["Document title", "Titlul documentului", "Titolo del documento"],
  body: ["Document text", "Textul documentului", "Testo del documento"],
  words: ["words", "cuvinte", "parole"],
  bold: ["Bold", "Aldin", "Grassetto"],
  italic: ["Italic", "Cursiv", "Corsivo"],
  insertUnorderedList: ["Bullet list", "Listă cu marcatori", "Elenco puntato"],
  insertOrderedList: ["Numbered list", "Listă numerotată", "Elenco numerato"],
  undo: ["Undo", "Anulează modificarea", "Annulla modifica"],
  play: ["Play", "Redă", "Riproduci"],
  pause: ["Pause", "Pauză", "Pausa"],
  next: ["Next track", "Piesa următoare", "Brano successivo"],
  noAudio: [
    "Cannot play this track.",
    "Piesa nu poate fi redată.",
    "Impossibile riprodurre questo brano.",
  ],
  format: ["Formatting", "Formatare", "Formattazione"],
};
Object.assign(words, {
  font: ["Font", "Font", "Carattere"],
  size: ["Size (pt)", "Mărime (pt)", "Dimensione (pt)"],
  ink: ["Color", "Culoare", "Colore"],
  alignment: ["Alignment", "Aliniere", "Allineamento"],
  left: ["Align left", "Aliniere stânga", "Allinea a sinistra"],
  center: ["Align center", "Aliniere centru", "Allinea al centro"],
  right: ["Align right", "Aliniere dreapta", "Allinea a destra"],
  justify: ["Justify", "Aliniere stânga-dreapta", "Giustifica"],
  shape: ["Insert shape", "Inserează formă", "Inserisci forma"],
  rectangle: ["Rectangle", "Dreptunghi", "Rettangolo"],
  ellipse: ["Circle", "Cerc", "Cerchio"],
  triangle: ["Triangle", "Triunghi", "Triangolo"],
  line: ["Line", "Linie", "Linea"],
  underline: ["Underline", "Subliniere", "Sottolineato"],
  redo: ["Redo", "Refă", "Ripeti"],
  justifyLeft: ["Align left", "Aliniere stânga", "Allinea a sinistra"],
  justifyCenter: ["Align center", "Aliniere centru", "Allinea al centro"],
  justifyRight: ["Align right", "Aliniere dreapta", "Allinea a destra"],
  justifyFull: ["Justify", "Aliniere stânga-dreapta", "Giustifica"],
});
Object.assign(words, {
  theme: ["Theme", "Temă", "Tema"],
  follow: ["Player theme", "Tema playerului", "Tema del player"],
  sapphire: ["Sapphire", "Safir", "Zaffiro"],
  violet: ["Violet", "Violet", "Viola"],
  emerald: ["Emerald", "Smarald", "Smeraldo"],
  amber: ["Amber", "Chihlimbar", "Ambra"],
  monochrome: ["Monochrome", "Monocrom", "Monocromo"],
  ambient: ["Ambient", "Ambient", "Ambiente"],
  outline: ["Outline", "Structură", "Struttura"],
  noOutline: [
    "Apply a heading style to add a section.",
    "Aplică un stil de titlu pentru a adăuga o secțiune.",
    "Applica uno stile titolo per aggiungere una sezione.",
  ],
  level: ["Heading", "Titlu", "Titolo"],
  find: ["Find", "Caută", "Cerca"],
  replace: ["Replace", "Înlocuiește", "Sostituisci"],
  replaceAll: ["Replace all", "Înlocuiește toate", "Sostituisci tutto"],
  replaceWith: ["Replace with", "Înlocuiește cu", "Sostituisci con"],
  replacements: ["Matches replaced", "Rezultate înlocuite", "Risultati sostituiti"],
  findDoc: ["Find in document", "Caută în document", "Cerca nel documento"],
  prevHit: ["Previous match", "Rezultatul anterior", "Risultato precedente"],
  nextHit: ["Next match", "Rezultatul următor", "Risultato successivo"],
  print: ["Print", "Tipărește", "Stampa"],
});
Object.assign(words, {
  fileMenu: ["File", "Fișier", "File"],
  commands: ["Commands", "Comenzi", "Comandi"],
  editMenu: ["Edit", "Editare", "Modifica"],
  insertMenu: ["Insert", "Inserare", "Inserisci"],
  layout: ["Paragraph", "Paragraf", "Paragrafo"],
  viewMenu: ["View", "Vizualizare", "Visualizza"],
  apply: ["Apply", "Aplică", "Applica"],
  copySel: ["Copy", "Copiază", "Copia"],
  cut: ["Cut", "Decupează", "Taglia"],
  paste: ["Paste", "Lipește", "Incolla"],
  hyperlink: ["Hyperlink", "Link", "Collegamento"],
  table: ["Table", "Tabel", "Tabella"],
  image: ["Image", "Imagine", "Immagine"],
  symbol: ["Special character", "Caracter special", "Carattere speciale"],
  indent: ["Indent", "Indentare", "Rientro"],
  decrease: ["Decrease indent", "Micșorează indentarea", "Riduci rientro"],
  increase: ["Increase indent", "Mărește indentarea", "Aumenta rientro"],
  spacing: ["Line spacing", "Spațiere între rânduri", "Interlinea"],
  rows: ["Rows", "Rânduri", "Righe"],
  columns: ["Columns", "Coloane", "Colonne"],
  linkText: ["Link text", "Textul linkului", "Testo del collegamento"],
  clipboardHint: [
    "Use the keyboard shortcut or the system clipboard menu.",
    "Folosește scurtătura de tastatură sau meniul de sistem pentru clipboard.",
    "Usa la scorciatoia da tastiera o il menu di sistema degli appunti.",
  ],
  pdf: ["Export PDF", "Exportă PDF", "Esporta PDF"],
  /* Stage 1 additions */
  toggleRuler: [
    "Show / hide ruler",
    "Afișează / ascunde rigla",
    "Mostra / nascondi righello",
  ],
  warmPaper: ["Warm paper tone", "Nuanță hârtie caldă", "Carta calda"],
  zoomReset: [
    "Reset zoom (100%)",
    "Resetează zoom (100%)",
    "Ripristina zoom (100%)",
  ],
  zoomIn: ["Zoom in", "Mărește", "Ingrandisci"],
  zoomOut: ["Zoom out", "Micșorează", "Riduci"],
  zoomFit: ["Fit width", "Potrivește", "Adatta"],
  chars: ["chars", "caractere", "caratteri"],
  pageOne: ["page", "pagină", "pagina"],
  pageMany: ["pages", "pagini", "pagine"],
});

Object.assign(words, {
  manage: ["Manage", "Gestionează", "Gestisci"],
  librarySearch: ["Search titles", "Caută după titlu", "Cerca per titolo"],
  libraryScope: ["Library filter", "Filtru bibliotecă", "Filtro libreria"],
  allDocuments: ["All documents", "Toate documentele", "Tutti i documenti"],
  favorites: ["Favorites", "Favorite", "Preferiti"],
  trash: ["Trash", "Coș", "Cestino"],
  noLibraryMatches: ["No matching documents.", "Niciun document găsit.", "Nessun documento trovato."],
  favoriteAdd: ["Add to favorites", "Adaugă la favorite", "Aggiungi ai preferiti"],
  favoriteRemove: ["Remove from favorites", "Elimină din favorite", "Rimuovi dai preferiti"],
  moveToTrash: ["Move to trash", "Mută în coș", "Sposta nel cestino"],
  restoreDocument: ["Restore document", "Restaurează documentul", "Ripristina documento"],
  rename: ["Rename", "Redenumește", "Rinomina"],
  backup: ["Backup", "Backup", "Backup"],
  backupDownload: ["Download backup", "Descarcă backupul", "Scarica backup"],
  backupRestore: ["Restore backup", "Restaurează backupul", "Ripristina backup"],
  backupNew: ["Documents to restore", "Documente de restaurat", "Documenti da ripristinare"],
  backupDuplicates: ["Existing documents to skip", "Documente existente omise", "Documenti esistenti da saltare"],
  backupRestored: ["Documents restored", "Documente restaurate", "Documenti ripristinati"],
  backupInvalid: ["This file is not a valid Sapira Docs backup.", "Fișierul nu este un backup Sapira Docs valid.", "Il file non è un backup Sapira Docs valido."],
  templates: ["Templates", "Șabloane", "Modelli"],
  templateChoose: ["Choose a template", "Alege un șablon", "Scegli un modello"],
  templateUse: ["Create document", "Creează documentul", "Crea documento"],
  templateSave: ["Save as template", "Salvează ca șablon", "Salva come modello"],
  templateReport: ["Report", "Raport", "Relazione"],
  templateLetter: ["Letter", "Scrisoare", "Lettera"],
  templateMinutes: ["Meeting minutes", "Proces-verbal", "Verbale"],
  history: ["Version history", "Istoric de versiuni", "Cronologia versioni"],
  versionSave: ["Save version", "Salvează versiunea", "Salva versione"],
  versionCopy: ["Restore as a copy", "Restaurează ca document separat", "Ripristina come copia"],
  versionLabel: ["Version", "Versiune", "Versione"],
  versionNone: ["No saved versions yet.", "Nu există versiuni salvate.", "Nessuna versione salvata."],
  pageSetup: ["Page setup", "Setări de pagină", "Impostazione pagina"],
  pageFormat: ["Paper size", "Format", "Formato carta"],
  orientation: ["Orientation", "Orientare", "Orientamento"],
  portrait: ["Portrait", "Portret", "Verticale"],
  landscape: ["Landscape", "Peisaj", "Orizzontale"],
  margins: ["Margins", "Margini", "Margini"],
  narrow: ["Narrow", "Înguste", "Stretti"],
  normal: ["Normal", "Normale", "Normali"],
  wide: ["Wide", "Late", "Ampi"],
  lastEdit: ["Go to last edit", "Mergi la ultima editare", "Vai all’ultima modifica"],
  noLastEdit: ["This document has no saved edit position.", "Documentul nu are încă o poziție de editare salvată.", "Il documento non ha ancora una posizione di modifica salvata."],
  contents: ["Insert or update contents", "Inserează sau actualizează cuprinsul", "Inserisci o aggiorna l’indice"],
  contentsTitle: ["Contents", "Cuprins", "Indice"],
  comments: ["Local comments", "Comentarii locale", "Commenti locali"],
  addComment: ["Add comment", "Adaugă comentariu", "Aggiungi commento"],
  selectCommentText: ["Select text to attach a comment.", "Selectează textul la care vrei să adaugi un comentariu.", "Seleziona il testo a cui aggiungere un commento."],
  commentText: ["Comment", "Comentariu", "Commento"],
  noComments: ["No comments yet.", "Nu există comentarii.", "Nessun commento."],
  resolveComment: ["Resolve", "Rezolvă", "Risolvi"],
  reopenComment: ["Reopen", "Redeschide", "Riapri"],
  showCommentText: ["Go to text", "Mergi la text", "Vai al testo"],
  missingCommentText: ["The original text could not be found.", "Textul original nu a fost găsit.", "Il testo originale non è stato trovato."],
  selectDocs: ["Select", "Selectează", "Seleziona"],
  doneSelecting: ["Done", "Gata", "Fine"],
  selectedDocs: ["Selected", "Selectate", "Selezionati"],
  downloadSelected: ["Download ZIP", "Descarcă ZIP", "Scarica ZIP"],
  pageHeader: ["Header", "Antet", "Intestazione"],
  pageFooter: ["Footer", "Subsol", "Piè di pagina"],
  pageNumbers: ["Page numbers", "Numere de pagină", "Numeri di pagina"],
  pdfPreview: ["PDF preview", "Previzualizare PDF", "Anteprima PDF"],
  previewLoading: ["Preparing preview…", "Se pregătește previzualizarea…", "Preparazione dell’anteprima…"],
  previewError: ["Could not display the PDF preview.", "Previzualizarea PDF nu a putut fi afișată.", "Impossibile visualizzare l’anteprima PDF."],
  prevPage: ["Previous page", "Pagina anterioară", "Pagina precedente"],
  nextPage: ["Next page", "Pagina următoare", "Pagina successiva"],
});

let host = null;
try {
  if (parent !== window && parent.location.origin === location.origin)
    host = parent.__sapiraCore;
} catch {}
let preference;
try {
  preference = localStorage.getItem("sapira.docs.lang");
} catch {}
let lang = (
  host?.getLanguage() ||
  preference ||
  navigator.language ||
  "en"
).slice(0, 2);
if (!["ro", "it", "en"].includes(lang)) lang = "en";
const t = (k) => words[k][{ en: 0, ro: 1, it: 2 }[lang]];

const area = $("text");
let current = null,
  reading = false,
  dirty = false,
  revision = 0,
  timer,
  saveChain = Promise.resolve(),
  queuedRevision = -1,
  saveState = "saved",
  navigating = false,
  fileSaving = false,
  fileStatusKey,
  pdfUrl,
  tracks = [],
  trackIndex = -1,
  musicURL;

/* IndexedDB Storage */
const db = new Promise((yes, no) => {
  const req = indexedDB.open("sapira.docs", 1);
  req.onupgradeneeded = () =>
    req.result.createObjectStore("documents", { keyPath: "id" });
  req.onsuccess = () => yes(req.result);
  req.onerror = () => no(req.error);
});
async function store(method, arg) {
  const database = await db;
  return new Promise((ok, no) => {
    const tx = database.transaction(
      "documents",
      method === "put" ? "readwrite" : "readonly",
    );
    const req = tx.objectStore("documents")[method](arg);
    tx.oncomplete = () => ok(req.result);
    tx.onabort = () => no(tx.error);
  });
}
function error(key) {
  $("error").hidden = false;
  $("error").textContent = t(key);
}

function choices(id, items, label, display) {
  const sel = $(id),
    prev = sel.value;
  sel.replaceChildren(new Option(t(label), ""));
  for (const item of items) sel.add(new Option(display(item), item));
  if ([...sel.options].some((o) => o.value === prev)) sel.value = prev;
  sel.setAttribute("aria-label", t(label));
  sel.title = t(label);
}

const pointToPixel = 4 / 3;
let pageMetrics = pageDimensions();

function applyPage(value) {
  pageMetrics = pageDimensions(value);
  const root = document.documentElement.style;
  const { width, height, margin } = pageMetrics;
  root.setProperty("--page-width", width * pointToPixel + "px");
  root.setProperty("--page-height", height * pointToPixel + "px");
  root.setProperty("--page-margin", margin * pointToPixel + "px");
  root.setProperty("--page-body", (height - margin * 2) * pointToPixel + "px");
  const track = $("rulerTicks");
  const centimetres = Math.floor(width * 2.54 / 72);
  track.replaceChildren();
  for (let cm = 1; cm <= centimetres; cm++) {
    const cell = document.createElement("div");
    cell.className = "ruler-cm";
    const label = document.createElement("span");
    label.textContent = String(cm);
    cell.append(label);
    track.append(cell);
  }
  if (zoomMode === "fit") applyZoom("fit");
  schedulePages();
}

/* Zoom Management */
const zoomLevels = [0.5, 0.75, 0.9, 1, 1.15, 1.25, 1.5, 2];
let zoomMode = "1";
function applyZoom(mode) {
  zoomMode = mode;
  let factor = 1;
  if (mode === "fit") {
    const scroller = document.querySelector(".canvas-scroll");
    const avail = (scroller?.clientWidth || window.innerWidth) - 44;
    factor = Math.max(0.45, Math.min(1.5, +(avail / (pageMetrics.width * pointToPixel)).toFixed(2)));
  } else {
    factor = Math.max(0.5, Math.min(2, parseFloat(mode) || 1));
  }
  document.documentElement.style.setProperty("--doc-zoom", String(factor));
  if ($("zoomSelect")) $("zoomSelect").value = mode;
}
function stepZoom(dir) {
  const currentFactor =
    parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue("--doc-zoom"),
    ) || 1;
  if (dir > 0) {
    const next =
      zoomLevels.find((z) => z > currentFactor + 0.01) ?? zoomLevels.at(-1);
    applyZoom(String(next));
  } else {
    const prev =
      [...zoomLevels].reverse().find((z) => z < currentFactor - 0.01) ??
      zoomLevels[0];
    applyZoom(String(prev));
  }
}
$("zoomSelect").onchange = (e) => applyZoom(e.target.value);
$("zoomIn").onclick = () => stepZoom(1);
$("zoomOut").onclick = () => stepZoom(-1);
window.addEventListener("resize", () => {
  if (zoomMode === "fit") applyZoom("fit");
});

/* Localization */
function localize() {
  localizeWorkspace();
  choices("font", fonts, "font", (v) => v);
  choices(
    "size",
    [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 60, 72],
    "size",
    (v) => v + " pt",
  );
  choices("shape", shapes, "shape", t);
  $("ink").setAttribute("aria-label", t("ink"));
  $("ink").parentElement.title = t("ink");
  document.documentElement.lang = lang;
  $("lang").value = lang;
  document
    .querySelectorAll("[data-t]")
    .forEach((n) => (n.textContent = t(n.dataset.t)));
  document.querySelectorAll("[data-cmd]").forEach((n) => {
    const key = n.dataset.cmd;
    if (words[key]) {
      n.title = t(key);
      n.setAttribute("aria-label", t(key));
    }
  });
  for (const [id, key] of [
    ["title", "title"],
    ["text", "body"],
    ["aa", "format"],
    ["style", "paragraph"],
    ["home", "library"],
    ["hideMusic", "close"],
    ["exit", "close"],
    ["next", "next"],
    ["outdentBtn", "decrease"],
    ["indentBtn", "increase"],
    ["quickLink", "hyperlink"],
    ["quickImage", "image"],
    ["quickTable", "table"],
    ["zoomIn", "zoomIn"],
    ["zoomOut", "zoomOut"],
  ]) {
    const el = $(id);
    if (el) {
      el.setAttribute("aria-label", t(key));
      el.title = t(key);
    }
  }
  $("title").placeholder = t("untitled");
  $("mode").textContent = t("read");
  setFileStatus(fileStatusKey);
  musicState();
}

/* Document Serialization & Rendering */
function snapshot(container = area) {
  const rows = [];
  function inline(n, runs, style = {}) {
    if (n.nodeType === 3) {
      runs.push({ ...style, s: n.data });
      return;
    }
    if (n.nodeType !== 1) return;
    if (n.tagName === "IMG" && isImage(n.getAttribute("src"))) {
      runs.push({
        image: n.src,
        width: n.getAttribute("width") * 1 || 240,
        height: +n.dataset.height || n.naturalHeight || 150,
        alt: n.alt,
      });
      return;
    }
    if (n.tagName === "A") style = { ...style, href: safeLink(n.href) };
    if (shapes.includes(n.dataset.shape)) {
      runs.push(shapeRun(n));
      return;
    }
    if (n.tagName === "BR") {
      runs.push({ ...style, s: "\n" });
      return;
    }
    const format = inlineFormat(n, style);
    for (const c of n.childNodes) inline(c, runs, format);
  }
  function block(n, kind = "p") {
    if (n.hasAttribute("data-toc")) {
      rows.push({ kind: "toc", title: n.firstElementChild.textContent,
        entries: Array.from(n.querySelectorAll("button[data-level]"), (button) => ({
          text: button.textContent, level: Number(button.dataset.level),
        })) });
      return;
    }
    if (n.nodeName === "TABLE") {
      rows.push({
        kind: "table",
        cells: Array.from(n.rows, (tr) =>
          Array.from(tr.cells, (td) => snapshot(td)),
        ),
      });
      return;
    }
    if (n.nodeName === "DIV" && n.querySelector(":scope > table")) {
      rows.push(...snapshot(n));
      return;
    }
    if (n.nodeType === 1 && ["UL", "OL"].includes(n.tagName)) {
      for (const c of n.children) block(c, n.tagName.toLowerCase());
      return;
    }
    if (n.nodeType === 1 && /^H[1-6]$/.test(n.tagName))
      kind = n.tagName.toLowerCase();
    const runs = [];
    if (
      n.nodeType === 1 &&
      n.childNodes.length === 1 &&
      n.firstChild.nodeName === "BR"
    ) {
    } else inline(n, runs);
    const align =
      n.nodeType === 1 && (n.style.textAlign || n.getAttribute("align"));
    rows.push({
      kind,
      runs,
      indent: parseFloat(n.style?.marginLeft) || 0,
      spacing: Number(n.style?.lineHeight) || 0,
      align: aligns.includes(align) ? align : undefined,
    });
  }
  let loose = [];
  const flush = () => {
    if (loose.length) {
      const runs = [];
      loose.forEach((n) => inline(n, runs));
      rows.push({ kind: "p", runs });
      loose = [];
    }
  };
  for (const n of container.childNodes) {
    if (n.nodeType === 1 && /^(P|DIV|H[1-6]|UL|OL|LI|TABLE)$/.test(n.tagName)) {
      flush();
      block(n);
    } else loose.push(n);
  }
  flush();
  return rows;
}

function draw(rows, container = area) {
  if (container === area) clearShape();
  container.replaceChildren();
  let list;
  for (const { kind, runs, align, indent, spacing, cells, title, entries } of rows.length
    ? rows
    : [{ kind: "p", runs: [] }]) {
    let node;
    if (kind === "toc") {
      list = null;
      container.append(contentsBlock(title, entries, container === area));
      continue;
    }
    if (kind === "table") {
      list = null;
      const table = document.createElement("table");
      for (const line of cells) {
        const tr = table.insertRow();
        for (const cell of line) draw(cell, tr.insertCell());
      }
      container.append(table);
      continue;
    }
    if (kind === "ol" || kind === "ul") {
      if (list?.localName !== kind) {
        list = document.createElement(kind);
        container.append(list);
      }
      node = document.createElement("li");
      list.append(node);
    } else {
      list = null;
      node = document.createElement(/^h[1-6]$/.test(kind) ? kind : "p");
      container.append(node);
    }
    if (indent) node.style.marginLeft = indent + "pt";
    if (spacing) node.style.lineHeight = spacing;
    if (aligns.includes(align)) node.style.textAlign = align;
    for (const r of runs) {
      if (isImage(r.image)) {
        node.append(imgNode(r));
        continue;
      }
      if (shapes.includes(r.shape)) {
        node.append(shapeNode(r.shape, r.color, r.width));
        continue;
      }
      let text = document.createTextNode(r.s || "");
      if (r.font || r.size || r.color) {
        const span = document.createElement("span");
        span.style.fontFamily = r.font || "";
        span.style.fontSize = r.size ? r.size + "pt" : "";
        span.style.color = r.color || "";
        span.append(text);
        text = span;
      }
      for (const flag of ["i", "b", "u"])
        if (r[flag]) {
          const wrap = document.createElement(flag);
          wrap.append(text);
          text = wrap;
        }
      if (safeLink(r.href)) {
        const a = document.createElement("a");
        a.href = safeLink(r.href);
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.append(text);
        text = a;
      }
      node.append(text);
    }
    if (!node.childNodes.length) node.append(document.createElement("br"));
  }
}

/* Pagination follows the active paper size and margins. */
const PAGE_GAP = 28;
const PAGE_TAGS = new Set([
  "P",
  "DIV",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "TABLE",
  "BLOCKQUOTE",
  "PRE",
]);
const compactPages = window.matchMedia("(max-width: 640px)");
let pageRules = null,
  pageFrame = 0,
  pageKey = "",
  printTitle = null;

// Page-break spacing lives in an adopted stylesheet, never in the document
// markup: saved rows, undo history and the clipboard stay untouched.
function setPageRules(css) {
  if (!pageRules) {
    if (
      "adoptedStyleSheets" in document &&
      "replaceSync" in CSSStyleSheet.prototype
    ) {
      pageRules = new CSSStyleSheet();
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, pageRules];
    } else {
      const style = document.createElement("style");
      document.head.append(style);
      pageRules = { replaceSync: (text) => (style.textContent = text) };
    }
  }
  pageRules.replaceSync(css);
}

function pageBlocks() {
  const items = [];
  let i = 0;
  for (const el of area.children) {
    i++;
    if (el.tagName === "UL" || el.tagName === "OL") {
      let j = 0;
      for (const li of el.children) {
        j++;
        if (li.tagName === "LI")
          items.push({
            el: li,
            rule: "#text > :nth-child(" + i + ") > :nth-child(" + j + ")",
          });
      }
    } else if (PAGE_TAGS.has(el.tagName))
      items.push({ el, rule: "#text > :nth-child(" + i + ")" });
  }
  return items;
}

function paginate() {
  pageFrame = 0;
  if (!current || $("desk").hidden) return;
  const sheet = $("sheet"),
    layer = $("pageLayer");
  const { width, height, margin } = pageMetrics;
  const settings = pageSettings(current.page);
  const hasPageNotes = settings.header || settings.footer || settings.pageNumbers;
  const printText = (value) => JSON.stringify(String(value).replace(/[\u0000-\u001f]/g, " "));
  const margins = [
    settings.header && "@top-left{content:" + printText(settings.header) + ";font:9pt Georgia}",
    settings.footer && "@bottom-left{content:" + printText(settings.footer) + ";font:9pt Georgia}",
    settings.pageNumbers && "@bottom-right{content:counter(page);font:9pt Georgia}",
  ].filter(Boolean).join("");
  const printSize = "@page{size:" + width + "pt " + height + "pt;margin:" +
    (hasPageNotes ? margin + "pt" : "0") + ";" + margins + "}" +
    (hasPageNotes ? "@media print{.sheet{padding:0!important}}" : "");
  const pageMargin = margin * pointToPixel;
  const pageBody = (height - margin * 2) * pointToPixel;
  const pageBreak = pageMargin * 2 + PAGE_GAP;
  setPageRules(printSize);
  area.style.removeProperty("min-height");
  sheet.style.removeProperty("min-height");
  if (compactPages.matches) {
    sheet.classList.remove("paged");
    layer.replaceChildren();
    pageKey = "";
    return;
  }
  sheet.classList.add("paged");

  // Natural layout (no page spacing) -> positions of every block.
  const items = pageBlocks(),
    box = area.getBoundingClientRect(),
    cssHeight = parseFloat(getComputedStyle(area).height),
    scale = box.height > 0 && cssHeight > 0 ? box.height / cssHeight : 1,
    rects = items.map((item) => item.el.getBoundingClientRect());
  const screen = [],
    paper = [],
    marks = [];
  let waste = 0,
    breaks = 0,
    page = 0,
    previous = 0;
  for (let i = 0; i < items.length; i++) {
    const r = rects[i],
      h = r.height / scale;
    if (h < 1) continue;
    const top = (r.top - box.top) / scale,
      gap = Math.max(0, top - previous);
    let flow = top + waste,
      need = h,
      at = Math.floor((flow + 0.5) / pageBody),
      target = -1;
    // Keep a heading together with the start of what follows it.
    if (/^H[1-6]$/.test(items[i].el.tagName) && rects[i + 1]) {
      const n = rects[i + 1];
      need +=
        Math.max(0, (n.top - r.bottom) / scale) +
        Math.min(n.height / scale, 60);
    }
    if (at > page) target = at * pageBody;
    else if (
      need <= pageBody &&
      flow > at * pageBody + 0.5 &&
      flow + need > (at + 1) * pageBody + 0.5
    ) {
      at += 1;
      target = at * pageBody;
    }
    if (target >= 0) {
      const push = target - flow,
        base = Math.max(0, gap + push);
      waste += push;
      breaks += 1;
      flow = target;
      page = at;
      screen.push(
        items[i].rule +
          "{margin-top:" +
          (base + pageBreak).toFixed(2) +
          "px!important}",
      );
      paper.push(
        items[i].rule + "{margin-top:" + base.toFixed(2) + "px!important}",
      );
      marks.push({ hard: true, y: top + waste + breaks * pageBreak });
    }
    // A block taller than a page flows on: soft page boundaries inside it.
    const last = Math.max(page, Math.floor((flow + h - 0.5) / pageBody));
    for (let p = page + 1; p <= last; p++)
      marks.push({
        hard: false,
        y: pageMargin + p * pageBody + breaks * pageBreak,
      });
    page = last;
    previous = top + h;
  }

  const tail = marks.at(-1),
    lastTop = tail ? (tail.hard ? tail.y : tail.y - pageMargin) : 0,
    sheetHeight = lastTop + pageBody + pageMargin * 2,
    total = marks.length + 1;
  sheet.style.minHeight = sheetHeight.toFixed(2) + "px";
  area.style.minHeight = (sheetHeight - pageMargin * 2).toFixed(2) + "px";
  setPageRules(printSize + "\n" + screen.join("\n") + "\n@media print{" + paper.join("\n") + "}");
  $("pageCount").textContent =
    total + " " + t(total === 1 ? "pageOne" : "pageMany");

  const key = JSON.stringify([marks, sheetHeight]);
  if (key === pageKey) return;
  pageKey = key;
  const nodes = [];
  const sheetNode = (from, to) => {
    const n = document.createElement("div");
    n.className = "page-sheet";
    n.style.top = Math.round(from) + "px";
    n.style.height = Math.round(to - from) + "px";
    nodes.push(n);
  };
  const numberNode = (text, y) => {
    const n = document.createElement("span");
    n.className = "page-no";
    n.textContent = text;
    n.style.top = Math.round(y) + "px";
    nodes.push(n);
  };
  let from = 0;
  marks.forEach((m, i) => {
    const label = i + 1 + " / " + total;
    if (m.hard) {
      sheetNode(from, m.y - PAGE_GAP);
      numberNode(label, m.y - PAGE_GAP - pageMargin / 2);
      from = m.y;
    } else {
      const line = document.createElement("div"),
        tag = document.createElement("span");
      line.className = "page-soft";
      line.style.top = Math.round(m.y) + "px";
      tag.textContent = label;
      line.append(tag);
      nodes.push(line);
    }
  });
  sheetNode(from, sheetHeight);
  numberNode(total + " / " + total, sheetHeight - pageMargin / 2);
  layer.replaceChildren(...nodes);
}

function schedulePages() {
  if (!pageFrame) pageFrame = requestAnimationFrame(paginate);
}
area.addEventListener("load", schedulePages, true);
window.addEventListener("resize", schedulePages);
compactPages.addEventListener("change", schedulePages);
document.fonts?.ready.then(schedulePages);

// Print: document only. The browser header/footer (title, URL, date) is
// dropped by @page { margin: 0 }; the document title becomes the file name.
window.addEventListener("beforeprint", () => {
  printTitle = document.title;
  document.title = $("title").value.trim() || t("untitled");
  cancelAnimationFrame(pageFrame);
  pageFrame = 0;
  paginate();
});
window.addEventListener("afterprint", () => {
  if (printTitle !== null) document.title = printTitle;
  printTitle = null;
});

/* Status Bar Updates (Pages, Words, Characters) */
function status() {
  if (!$("outlinePane").hidden) renderOutline();
  if (!$("findBar").hidden) searchAgain(false);
  const raw = area.innerText || "";
  const wordCount = (raw.trim().match(/\S+/g) || []).length;
  const charCount = raw.replace(/\n/g, "").length;
  const pages = Math.max(1, Math.ceil(area.scrollHeight / ((pageMetrics.height - pageMetrics.margin * 2) * pointToPixel)));
  $("count").textContent = wordCount + " " + t("words");
  $("charCount").textContent = charCount + " " + t("chars");
  if (!$("sheet").classList.contains("paged"))
    $("pageCount").textContent =
      "~" + pages + " " + t(pages === 1 ? "pageOne" : "pageMany");
  schedulePages();
}

function setSaveState(state) {
  saveState = state;
  $("saved").dataset.state = state;
  $("saved").textContent = t(state);
}

function save() {
  clearTimeout(timer);
  if (!current || !dirty || queuedRevision === revision) return saveChain;

  const doc = current;
  const version = revision;
  doc.rows = snapshot();
  doc.title = $("title").value.trim() || t("untitled");
  rememberVersion(doc);
  const value = structuredClone(doc);
  queuedRevision = version;
  setSaveState("pending");
  saveChain = saveChain
    .catch(() => {})
    .then(() => store("put", value))
    .then(() => {
      if (current === doc && version === revision) {
        dirty = false;
        setSaveState("saved");
      }
    })
    .catch((cause) => {
      if (queuedRevision === version) queuedRevision = -1;
      if (current === doc && version === revision) setSaveState("failed");
      throw Error("storage", { cause });
    });
  return saveChain;
}

function markDirty() {
  dirty = true;
  revision++;
  setSaveState("pending");
  clearTimeout(timer);
  timer = setTimeout(() => save().catch(() => {}), 250);
}

function rememberPosition() {
  if (!current || current.scroll === scrollY) return;
  current.scroll = scrollY;
  markDirty();
}

async function flushSave() {
  rememberPosition();
  // Input can arrive while an IndexedDB transaction is committing.
  while (dirty) await save();
}

function changed() {
  if (!current) return;
  showReplacementCount(0);
  setFileStatus();
  recordHistory();
  current.lastEdit = editAnchor(getSelection()?.focusNode, getSelection()?.focusOffset) || current.lastEdit;
  current.modified = Date.now();
  markDirty();
  status();
}

function saveInBackground() {
  flushSave().catch(() => {});
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden) saveInBackground();
});
window.addEventListener("pagehide", saveInBackground);
window.addEventListener("beforeunload", (e) => {
  rememberPosition();
  if (dirty) {
    saveInBackground();
    e.preventDefault();
    e.returnValue = "";
  }
});

async function resumeDocument(d) {
  if (d.fmt === "pdf") {
    d.opened = Date.now();
    await store("put", d);
    await openPDF(d.file);
  } else await openDoc(d);
}

function editAnchor(node, offset) {
  if (!node || !area.contains(node)) return null;
  let block = node;
  while (block !== area && block.parentNode !== area) block = block.parentNode;
  if (block === area) {
    const index = Math.max(0, Math.min(offset, area.childNodes.length - 1));
    return { block: index, offset: 0 };
  }
  const range = document.createRange();
  range.setStart(block, 0);
  range.setEnd(node, offset);
  return { block: Array.prototype.indexOf.call(area.childNodes, block), offset: range.toString().length };
}

function anchoredRange(anchor, length = 0) {
  const block = area.childNodes[Math.min(anchor.block, area.childNodes.length - 1)];
  if (!block) return null;
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  const position = (offset) => {
    walker.currentNode = block;
    if (block.nodeType === Node.TEXT_NODE) return [block, Math.min(offset, block.length)];
    let last;
    while (walker.nextNode()) {
      last = walker.currentNode;
      if (offset <= last.length) return [last, offset];
      offset -= last.length;
    }
    return last ? [last, last.length] : [block, 0];
  };
  const range = document.createRange();
  range.setStart(...position(anchor.offset));
  range.setEnd(...position(anchor.offset + length));
  return range;
}

function revealRange(range) {
  if (!range) return;
  area.focus({ preventScroll: true });
  const live = getSelection();
  live.removeAllRanges();
  live.addRange(range);
  selection = range.cloneRange();
  const node = range.startContainer;
  (node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement)?.scrollIntoView({ block: "center" });
}

function goToLastEdit() {
  if (!current?.lastEdit) return error("noLastEdit");
  revealRange(anchoredRange(current.lastEdit));
}

function contentsBlock(title, entries, interactive = true) {
  const block = document.createElement("div");
  block.className = "document-toc";
  block.dataset.toc = "";
  block.contentEditable = "false";
  const heading = document.createElement("strong");
  heading.textContent = title;
  block.append(heading);
  const list = document.createElement("ul");
  for (const [index, entry] of entries.entries()) {
    const item = document.createElement("li"), button = document.createElement("button");
    button.type = "button";
    button.disabled = !interactive;
    button.dataset.level = entry.level;
    button.style.paddingInlineStart = (entry.level - 1) + "em";
    button.textContent = entry.text;
    button.dataset.headingIndex = index;
    item.append(button);
    list.append(item);
  }
  block.append(list);
  return block;
}

const documentHeadings = () => [...area.querySelectorAll("h1,h2,h3,h4,h5,h6")]
  .filter((node) => !node.closest('[contenteditable="false"]:not(#text)') && node.textContent.trim());

area.addEventListener("click", (event) => {
  const entry = event.target.closest("[data-toc] button[data-heading-index]");
  if (!entry) return;
  const headings = documentHeadings();
  const indexed = headings[Number(entry.dataset.headingIndex)];
  const target = indexed?.textContent.trim() === entry.textContent
    ? indexed : headings.find((heading) => heading.textContent.trim() === entry.textContent);
  target?.scrollIntoView({ block: "center" });
});

function insertContents() {
  if (reading) return;
  const headings = documentHeadings();
  if (!headings.length) return error("noOutline");
  const block = contentsBlock(t("contentsTitle"), headings.map((node) => ({
    text: node.textContent.trim(), level: Number(node.tagName[1]),
  })));
  const existing = area.querySelector("[data-toc]");
  if (existing) existing.replaceWith(block);
  else area.prepend(block);
  changed();
  block.scrollIntoView({ block: "center" });
}

async function addComment() {
  if (reading || !current) return;
  const doc = current;
  const range = restoreCaret().getRangeAt(0).cloneRange();
  const anchor = editAnchor(range.startContainer, range.startOffset);
  const quote = anchor ? anchoredRange(anchor, Math.min(300, range.toString().length))?.toString() || "" : "";
  if (!quote.trim()) return error("selectCommentText");
  const value = await fields("addComment", [{ label: "commentText" }]);
  const text = value?.[0].trim().slice(0, 2000);
  if (!text || current !== doc) return;
  (doc.comments ||= []).push({ id: crypto.randomUUID(), text, quote, anchor, resolved: false });
  markDirty();
  await openComments();
}

function findCommentRange(comment) {
  if (!comment.anchor) return null;
  const original = anchoredRange(comment.anchor, comment.quote.length);
  if (!comment.quote || original?.toString() === comment.quote) return original;
  const matches = [];
  for (const [index, block] of [...area.childNodes].entries()) {
    const offset = block.textContent.indexOf(comment.quote);
    if (offset >= 0 && block.textContent.indexOf(comment.quote, offset + 1) === -1)
      matches.push({ block: index, offset });
  }
  return matches.length === 1 ? anchoredRange(matches[0], comment.quote.length) : null;
}

function renderComments() {
  const list = $("commentsList");
  list.replaceChildren();
  const comments = current?.comments || [];
  if (!comments.length) list.textContent = t("noComments");
  for (const comment of comments) {
    const article = document.createElement("article");
    if (comment.quote) {
      const quote = document.createElement("blockquote");
      quote.textContent = comment.quote;
      article.append(quote);
    }
    const text = document.createElement("p");
    text.textContent = comment.text;
    article.append(text);
    const jump = document.createElement("button");
    jump.textContent = t("showCommentText");
    jump.onclick = () => {
      const range = findCommentRange(comment);
      if (!range) {
        jump.textContent = t("missingCommentText");
        return;
      }
      $("commentsBox").close();
      revealRange(range);
    };
    const resolve = document.createElement("button");
    resolve.textContent = t(comment.resolved ? "reopenComment" : "resolveComment");
    resolve.onclick = () => {
      comment.resolved = !comment.resolved;
      markDirty();
      renderComments();
    };
    article.append(jump, resolve);
    list.append(article);
  }
}

async function openComments() {
  if (!current) return;
  renderComments();
  await choose($("commentsBox"));
}

let libraryDocs = [];
let selectingDocs = false;
const selectedDocs = new Set();

function libraryStatus(message) {
  $("libraryStatus").hidden = !message;
  $("libraryStatus").textContent = message;
}

async function recent() {
  libraryDocs = (await store("getAll")).sort((a, b) => b.opened - a.opened);
  renderLibrary();
}

const libraryScopes = ["allDocuments", "favorites", "templates", "trash"];

function renderLibrary() {
  const scope = $("libraryScope").value || "allDocuments";
  const query = $("librarySearch").value.trim().toLocaleLowerCase(lang);
  const documents = libraryDocs.filter((doc) => !doc.trashed && !doc.template);
  const resume = !selectingDocs && scope === "allDocuments" && !query ? documents[0] : null;
  const list = libraryDocs.filter((doc) => {
    if (doc.id === resume?.id || !doc.title.toLocaleLowerCase(lang).includes(query)) return false;
    if (scope === "trash") return doc.trashed;
    if (doc.trashed) return false;
    if (scope === "templates") return doc.template;
    return !doc.template && (scope !== "favorites" || doc.favorite);
  });
  $("selectDocs").hidden = !selectingDocs && !list.length && !resume;
  $("selectDocs").textContent = t(selectingDocs ? "doneSelecting" : "selectDocs");
  $("selectDocs").setAttribute("aria-pressed", String(selectingDocs));
  $("bulkDocs").hidden = !selectingDocs;
  $("selectedDocs").textContent = t("selectedDocs") + ": " + selectedDocs.size;
  $("downloadSelected").disabled = $("trashSelected").disabled = !selectedDocs.size;
  $("trashSelected").textContent = t(scope === "trash" ? "restoreDocument" : "moveToTrash");
  $("list").replaceChildren();
  $("resume").hidden = !resume;
  $("recent").hidden = !list.length;
  $("empty").hidden = Boolean(resume || list.length);
  $("empty").textContent = t(query || scope !== "allDocuments" ? "noLibraryMatches" : "empty");
  $("new").classList.toggle("primary", !documents.length);
  $("libraryHeading").textContent = t(resume ? "recent" : scope);
  if (resume) {
    $("resumeName").textContent = resume.title;
    $("resumeBtn").onclick = navigate(() => resumeDocument(resume));
    $("resumeManage").onclick = navigate(() => manageDocument(resume));
  }

  for (const doc of list) {
    const row = document.createElement("div");
    row.className = "library-entry";
    const open = document.createElement("button");
    open.className = "library-open";
    for (const [tag, label] of [
      ["small", doc.fmt.toUpperCase()],
      ["b", doc.title],
      ["small", new Date(doc.modified).toLocaleDateString(lang)],
    ]) {
      const node = document.createElement(tag);
      node.textContent = label;
      open.append(node);
    }
    open.onclick = navigate(() => doc.trashed ? manageDocument(doc) : doc.template ? fromTemplate(doc) : resumeDocument(doc));
    const manage = document.createElement("button");
    manage.type = "button";
    manage.className = "library-manage";
    manage.textContent = doc.favorite ? "★ ⋯" : "⋯";
    manage.setAttribute("aria-label", t("manage") + " — " + doc.title);
    manage.onclick = navigate(() => manageDocument(doc));
    if (selectingDocs) {
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.value = doc.id;
      checkbox.checked = selectedDocs.has(doc.id);
      checkbox.setAttribute("aria-label", t("selectDocs") + " — " + doc.title);
      checkbox.onchange = () => selectDocument(doc.id, checkbox.checked);
      row.append(checkbox);
      open.onclick = () => selectDocument(doc.id, !selectedDocs.has(doc.id));
    }
    row.append(open);
    if (!selectingDocs) row.append(manage);
    $("list").append(row);
  }
}

async function manageDocument(doc) {
  $("manageTitle").textContent = doc.title;
  $("manageFavorite").hidden = Boolean(doc.trashed || doc.template);
  $("manageFavorite").textContent = t(doc.favorite ? "favoriteRemove" : "favoriteAdd");
  $("manageRename").hidden = Boolean(doc.trashed);
  $("manageTrash").textContent = t(doc.trashed ? "restoreDocument" : "moveToTrash");
  const action = await choose($("manageBox"));
  if (action === "favorite") doc.favorite = !doc.favorite;
  else if (action === "trash") doc.trashed = !doc.trashed;
  else if (action === "rename") {
    const value = await fields("rename", [{ label: "title", value: doc.title }]);
    if (!value?.[0].trim()) return;
    doc.title = value[0].trim().slice(0, 180);
    doc.modified = Date.now();
  } else return;
  await store("put", doc);
  await recent();
}

function selectDocument(id, enabled) {
  if (enabled) selectedDocs.add(id);
  else selectedDocs.delete(id);
  $("selectedDocs").textContent = t("selectedDocs") + ": " + selectedDocs.size;
  $("downloadSelected").disabled = $("trashSelected").disabled = !selectedDocs.size;
  for (const row of $("list").children) {
    const box = row.querySelector("input");
    if (box?.value === id) box.checked = enabled;
  }
}

$("selectDocs").onclick = () => {
  selectingDocs = !selectingDocs;
  selectedDocs.clear();
  renderLibrary();
};

function updateLibraryFilter() {
  selectedDocs.clear();
  renderLibrary();
}

$("librarySearch").oninput = updateLibraryFilter;
$("libraryScope").onchange = updateLibraryFilter;

$("trashSelected").onclick = navigate(async () => {
  const ids = [...selectedDocs];
  const trash = $("libraryScope").value !== "trash";
  const database = await db;
  await new Promise((ok, no) => {
    const tx = database.transaction("documents", "readwrite");
    const entries = tx.objectStore("documents");
    for (const id of ids) {
      const get = entries.get(id);
      get.onsuccess = () => {
        if (get.result) entries.put({ ...get.result, trashed: trash });
      };
    }
    tx.oncomplete = ok;
    tx.onabort = () => no(Error("storage", { cause: tx.error }));
  });
  selectedDocs.clear();
  await recent();
});

$("downloadSelected").onclick = navigate(async () => {
  const entries = Object.create(null);
  const docs = (await store("getAll")).filter((doc) => selectedDocs.has(doc.id));
  for (const doc of docs) {
    let name = exportFilename(doc.title, doc.fmt);
    for (let index = 2; Object.hasOwn(entries, name); index++)
      name = exportFilename(doc.title + " (" + index + ")", doc.fmt);
    const blob = doc.fmt === "pdf" ? doc.file : writeOffice(doc.rows, doc.fmt, doc.page);
    entries[name] = new Uint8Array(await blob.arrayBuffer());
  }
  if (docs.length) downloadBlob(pack(entries, "application/zip"), "sapira-docs-selection.zip");
});

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

$("backup").onclick = navigate(async () => {
  $("backupSummary").hidden = true;
  $("backupActions").hidden = false;
  $("restoreActions").hidden = true;
  const action = await choose($("backupBox"));
  if (action === "download") {
    downloadBlob(await makeBackup(await store("getAll")), "sapira-docs-backup.json");
  } else if (action === "upload") $("backupFile").click();
});

async function restoreDocuments(documents) {
  const database = await db;
  return new Promise((ok, no) => {
    const tx = database.transaction("documents", "readwrite");
    const entries = tx.objectStore("documents");
    const keys = entries.getAllKeys();
    let added = 0;
    keys.onsuccess = () => {
      const existing = new Set(keys.result);
      for (const doc of documents) {
        if (existing.has(doc.id)) continue;
        entries.add(doc);
        added++;
      }
    };
    tx.oncomplete = () => ok(added);
    tx.onabort = () => no(Error("storage", { cause: tx.error }));
  });
}

$("backupFile").onchange = navigate(async () => {
  const file = $("backupFile").files[0];
  $("backupFile").value = "";
  if (!file) return;
  const docs = await readBackup(file);
  const existing = new Set((await store("getAll")).map((doc) => doc.id));
  const duplicates = docs.filter((doc) => existing.has(doc.id)).length;
  $("backupSummary").hidden = false;
  $("backupSummary").textContent = t("backupNew") + ": " + (docs.length - duplicates) + " · " +
    t("backupDuplicates") + ": " + duplicates;
  $("backupActions").hidden = true;
  $("restoreActions").hidden = false;
  if (await choose($("backupBox")) !== "restore") return;
  const added = await restoreDocuments(docs);
  await recent();
  libraryStatus(t("backupRestored") + ": " + added);
});

function home() {
  if (current) {
    libraryDocs = [current, ...libraryDocs.filter((doc) => doc.id !== current.id)]
      .sort((a, b) => b.opened - a.opened);
  }
  current = null;
  document.body.classList.remove("editing-doc", "reading-mode");
  $("desk").hidden = true;
  $("shelf").hidden = false;
  scrollTo(0, 0);
  renderLibrary();
  recent().catch(() => error("failed"));
}

function setReading(on) {
  reading = on;
  area.contentEditable = on ? "false" : "true";
  $("title").readOnly = on;
  document.body.classList.toggle("reading-mode", on);
  $("readingNotice").hidden = !on;
  $("mode").hidden = on;
  $("replaceToggle").hidden = on;
  if (on) toggleReplacement(false);
}

function resumeEditing() {
  if (!current) return;
  setReading(false);
}

async function openDoc(d) {
  await flushSave();
  closeSearch(false);
  selection = null;
  setFormattingExpanded(false);
  current = d;
  setFileStatus();
  syncFileSave();
  dirty = false;
  revision++;
  $("error").hidden = true;
  document.body.classList.add("editing-doc");
  $("desk").hidden = false;
  $("shelf").hidden = true;
  $("title").value = d.title;
  applyPage(d.page);
  draw(d.rows);
  undoStack = [];
  redoStack = [];
  recordHistory();
  setReading(false);
  status();
  d.opened = Date.now();
  d.scroll ??= 0;
  requestAnimationFrame(() => {
    if (current === d) scrollTo(0, d.scroll ?? 0);
  });
  dirty = true;
  await save().catch(() => {});
  syncToolbar();
}

function choose(box) {
  box.returnValue = "cancel";
  return new Promise((ok) => {
    box.addEventListener("close", () => ok(box.returnValue), {
      once: true,
    });
    box.showModal();
  });
}

async function ask(box) {
  return (await choose(box)) === "yes";
}

async function openFile(f, handle) {
  if (!f) return;
  $("error").hidden = true;
  const fmt = fileFormat(f);
  if (fmt === "pdf") {
    const sourceId = sourceIdentity(f);
    const old = await store("get", sourceId).catch(() => null);
    const d = {
      ...old,
      id: old?.trashed ? crypto.randomUUID() : sourceId,
      trashed: false,
      fmt,
      file: f,
      title: (!old?.trashed && old?.title) || f.name,
      opened: Date.now(),
      modified: f.lastModified || Date.now(),
    };
    try {
      await store("put", d);
      await recent();
    } catch {
      error("failed");
    }
    await openPDF(f);
    return;
  }
  if (!["docx", "odt"].includes(fmt)) throw Error("format");
  const sourceId = sourceIdentity(f);
  const copies = await store("getAll").catch(() => []);
  const cached = copies
    .filter((d) => !d.trashed && !d.template && (d.sourceId ?? d.id) === sourceId)
    .sort((a, b) => b.opened - a.opened)[0];
  if (cached) {
    $("reopenName").textContent = cached.title;
    const selection = await choose($("reopenBox"));
    if (selection === "saved") {
      if (handle) {
        const fingerprint = await fileFingerprint(f);
        const previous = cached.fileLink;
        if (!previous || (previous.fingerprint === fingerprint && await previous.handle.isSameEntry(handle).catch(() => false))) {
          cached.fileLink = { handle, fingerprint, confirmed: Boolean(previous?.confirmed) };
        }
      }
      await openDoc(cached);
      return;
    }
    if (selection !== "new") return;
  }
  $("importName").textContent = f.name;
  if (!(await ask($("importBox")))) return;
  let page;
  const rows = await readOffice(f, fmt, (settings) => { page = settings; });
  await openDoc({
    id: copies.some((doc) => doc.id === sourceId) ? crypto.randomUUID() : sourceId,
    sourceId,
    title: f.name.replace(/\.[^.]+$/, ""),
    fmt,
    rows,
    page,
    ...(handle ? { fileLink: { handle, fingerprint: await fileFingerprint(f), confirmed: false } } : {}),
    modified: Date.now(),
  });
}

function attempt(fn) {
  return async (...args) => {
    try {
      return await fn(...args);
    } catch (e) {
      error(
        e.message === "storage" || e.name?.includes("Quota")
          ? "failed"
          : e.message === "backup"
            ? "backupInvalid"
            : e.message === "size"
            ? "size"
            : "invalid",
      );
    }
  };
}

function navigate(action) {
  return attempt(async (...args) => {
    if (navigating || fileSaving) return;
    navigating = true;
    try {
      await flushSave();
      return await action(...args);
    } finally {
      navigating = false;
    }
  });
}

const goToHomepage = navigate((href) => {
  window.top.location.href = href;
});
for (const link of document.querySelectorAll(".homepage-link")) {
  link.addEventListener("click", (event) => {
    if (!current || (window.top !== window && !host) ||
        event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    void goToHomepage(link.href);
  });
}

const openPickedDocument = navigate(openFile);
$("open").onclick = async () => {
  if (navigating || fileSaving) return;
  if (typeof window.showOpenFilePicker === "function") {
    try {
      const { file, handle } = await pickDocument();
      await openPickedDocument(file, handle);
      return;
    } catch (err) {
      if (err.name === "AbortError") return;
      if (err.name !== "SecurityError" && err.name !== "NotAllowedError") {
        error("invalid");
        return;
      }
    }
  }
  $("file").click();
};
$("file").onchange = navigate(async () => {
  const f = $("file").files[0];
  $("file").value = "";
  await openFile(f);
});
$("new").onclick = navigate(async () => {
  await openDoc({
    id: crypto.randomUUID(),
    title: t("untitled"),
    fmt: "docx",
    rows: [],
    modified: Date.now(),
  });
  $("title").select();
});
$("home").onclick = $("back").onclick = navigate(home);
$("title").oninput = area.oninput = changed;
$("mode").onclick = () => {
  setReading(true);
  $("resumeEditing").focus({ preventScroll: true });
};
$("resumeEditing").onclick = () => {
  resumeEditing();
  $("title").focus({ preventScroll: true });
};
function setFormattingExpanded(expanded) {
  $("format").classList.toggle("expanded", expanded);
  $("aa").setAttribute("aria-expanded", String(expanded));
  if (!expanded) $("format").scrollLeft = 0;
}

$("aa").onclick = () => setFormattingExpanded(!$("format").classList.contains("expanded"));

const visualViewport = window.visualViewport;
function updateKeyboardLayout() {
  const scale = visualViewport?.scale ?? 1;
  const visibleHeight = visualViewport?.height ?? innerHeight;
  const keyboardOpen = compactPages.matches && scale <= 1.05 && innerHeight - visibleHeight > 120;
  document.body.toggleAttribute("data-keyboard-open", keyboardOpen);
}
visualViewport?.addEventListener("resize", updateKeyboardLayout);
window.addEventListener("resize", updateKeyboardLayout);

let positionTimer;
window.addEventListener(
  "scroll",
  () => {
    if (!current) return;
    const page = current;
    clearTimeout(positionTimer);
    positionTimer = setTimeout(() => {
      if (current === page) rememberPosition();
    }, 200);
  },
  { passive: true },
);

/* Selection, Shapes & Real-Time Toolbar Sync */
let selection, selectedShape;
function clearShape() {
  if (selectedShape) selectedShape.removeAttribute("data-selected");
  selectedShape = null;
}

area.addEventListener("pointerdown", (e) => {
  clearShape();
  if (reading) return;
  const node = e.target.closest(".doc-shape");
  if (!node) return;
  selectedShape = node;
  node.dataset.selected = "true";
  const r = shapeRun(node);
  $("ink").value = r.color;
  $("ink").parentElement.style.setProperty("--ink-color", r.color);
  $("size").value = String(r.width);
});

function updateShape(key, value) {
  if (!selectedShape || !area.contains(selectedShape)) return false;
  const r = shapeRun(selectedShape);
  r[key] = value;
  const n = shapeNode(r.shape, r.color, r.width);
  const range = document.createRange();
  range.selectNode(selectedShape);
  selection = range;
  command("insertHTML", n.outerHTML);
  restoreShapeStyles();
  clearShape();
  return true;
}

function syncToolbar() {
  if (!current || reading) return;
  const sel = getSelection();
  if (!sel || !sel.anchorNode || !area.contains(sel.anchorNode)) return;

  // Sync toggle buttons (Bold, Italic, Underline, Lists, Alignments)
  const toggleCmds = [
    "bold",
    "italic",
    "underline",
    "insertUnorderedList",
    "insertOrderedList",
    "justifyLeft",
    "justifyCenter",
    "justifyRight",
    "justifyFull",
  ];
  for (const cmd of toggleCmds) {
    const btn = document.querySelector(`#tools [data-cmd="${cmd}"]`);
    if (!btn) continue;
    let active = false;
    try {
      active = document.queryCommandState(cmd);
    } catch {}
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", String(active));
  }

  const el =
    sel.anchorNode.nodeType === 1
      ? sel.anchorNode
      : sel.anchorNode.parentElement;
  if (!el) return;

  // Heading / Paragraph style
  const h = el.closest("h1,h2,h3,h4,h5,h6");
  $("style").value = h ? h.localName : "p";

  // Computed font, size & color (unless a shape is selected)
  if (!selectedShape) {
    const cs = getComputedStyle(el);
    const firstFont = (cs.fontFamily || "")
      .split(",")[0]
      .trim()
      .replace(/^['"]|['"]$/g, "")
      .toLowerCase();
    const matchedFont = fonts.find((f) => f.toLowerCase() === firstFont);
    $("font").value = matchedFont || "";

    const pt = Math.round((parseFloat(cs.fontSize) || 16) * 0.75);
    const hasSize = [...$("size").options].some((o) => o.value === String(pt));
    $("size").value = hasSize ? String(pt) : "";

    const hex = parseColor(cs.color);
    if (hex) {
      $("ink").value = hex;
      $("ink").parentElement.style.setProperty("--ink-color", hex);
    }
  }
  syncRuler();
}

function rememberSelection() {
  const live = getSelection();
  if (!live.rangeCount || !area.contains(live.anchorNode) || !area.contains(live.focusNode)) return false;
  selection = live.getRangeAt(0).cloneRange();
  return true;
}

document.addEventListener("selectionchange", () => {
  if (rememberSelection()) syncToolbar();
});

$("ribbon").addEventListener("pointerdown", rememberSelection, { capture: true });

/* Undo / Redo History */
let undoStack = [],
  redoStack = [],
  restoring = false;
function recordHistory() {
  if (restoring) return;
  const html = area.innerHTML;
  if (undoStack.at(-1)?.html === html) return;
  const sel = getSelection(),
    path = [];
  let n = sel.anchorNode;
  if (n && area.contains(n))
    while (n !== area) {
      path.unshift(Array.prototype.indexOf.call(n.parentNode.childNodes, n));
      n = n.parentNode;
    }
  undoStack.push({ html, path, offset: sel.anchorOffset });
  redoStack = [];
  let bytes = 0;
  for (let i = undoStack.length - 1; i >= 0; i--) {
    bytes += undoStack[i].html.length;
    if (
      (bytes > 12000000 || undoStack.length - i > 60) &&
      i < undoStack.length - 2
    ) {
      undoStack.splice(0, i + 1);
      break;
    }
  }
}

function travel(back) {
  if (back ? undoStack.length < 2 : !redoStack.length) return;
  if (back) redoStack.push(undoStack.pop());
  else undoStack.push(redoStack.pop());
  const state = undoStack.at(-1);
  restoring = true;
  try {
    clearShape();
    area.innerHTML = state.html;
    area.focus();
    let n = area;
    for (const i of state.path) n = n.childNodes[i] || n;
    const r = document.createRange();
    r.setStart(
      n,
      Math.min(state.offset, n.nodeType === 3 ? n.length : n.childNodes.length),
    );
    r.collapse(true);
    getSelection().removeAllRanges();
    getSelection().addRange(r);
    selection = r.cloneRange();
    changed();
    syncToolbar();
  } finally {
    restoring = false;
  }
}

area.addEventListener("keydown", (e) => {
  if (
    (e.ctrlKey || e.metaKey) &&
    !e.altKey &&
    ["z", "y"].includes(e.key.toLowerCase())
  ) {
    e.preventDefault();
    travel(e.key.toLowerCase() === "z" && !e.shiftKey);
  }
});
area.addEventListener("beforeinput", (e) => {
  if (e.cancelable && ["historyUndo", "historyRedo"].includes(e.inputType)) {
    e.preventDefault();
    travel(e.inputType === "historyUndo");
  }
});

function command(k, v) {
  if (k === "undo" || k === "redo") {
    travel(k === "undo");
    return;
  }
  restoreCaret();
  document.execCommand(k, false, v);
  normalizeSize();
  changed();
  syncToolbar();
}

document.querySelectorAll("[data-cmd]").forEach((n) => {
  n.onmousedown = (e) => e.preventDefault();
  n.onclick = () => command(n.dataset.cmd);
});

$("style").onchange = (e) => command("formatBlock", e.target.value);
let activeSize = 12;
function normalizeSize() {
  for (const n of area.querySelectorAll('font[size="7"]')) {
    n.removeAttribute("size");
    n.style.fontSize = activeSize + "pt";
  }
}
area.addEventListener("input", normalizeSize, true);
area.addEventListener("keydown", () => clearShape());

function restoreShapeStyles() {
  for (const n of area.querySelectorAll(".doc-shape")) {
    const r = shapeRun(n);
    n.style.setProperty("--fill", r.color);
    n.style.setProperty("--width", r.width + "pt");
  }
}

$("font").onchange = (e) => {
  if (e.target.value) command("fontName", e.target.value);
};
$("size").onchange = (e) => {
  if (e.target.value) {
    activeSize = points(e.target.value);
    if (!updateShape("width", activeSize)) command("fontSize", "7");
  }
};
$("ink").onchange = (e) => {
  const value = e.target.value;
  e.target.parentElement.style.setProperty("--ink-color", value);
  if (!updateShape("color", value)) command("foreColor", value);
};
$("shape").onchange = (e) => {
  const kind = e.target.value;
  if (!shapes.includes(kind)) return;
  const n = shapeNode(kind, $("ink").value, 48);
  n.setAttribute("aria-label", t(kind));
  clearShape();
  command("insertHTML", n.outerHTML + "&#8203;");
  restoreShapeStyles();
  e.target.value = "";
};

/* Quick toolbar buttons for Indent, Link, Image, Table */
$("outdentBtn").onmousedown = $("indentBtn").onmousedown = (e) =>
  e.preventDefault();
$("outdentBtn").onclick = () =>
  paragraphStyle(
    "marginLeft",
    (p) => Math.max(0, (parseFloat(p.style.marginLeft) || 0) - 18) + "pt",
  );
$("indentBtn").onclick = () =>
  paragraphStyle(
    "marginLeft",
    (p) => Math.min(108, (parseFloat(p.style.marginLeft) || 0) + 18) + "pt",
  );
$("quickLink").onclick = attempt(insertLink);
$("quickImage").onclick = () => $("imageFile").click();
$("quickTable").onclick = attempt(insertTable);

area.onpaste = (e) => {
  e.preventDefault();
  const file = Array.from(e.clipboardData.files).find((f) =>
    /^image\//.test(f.type),
  );
  if (file) attempt(insertImage)(file);
  else
    document.execCommand(
      "insertText",
      false,
      e.clipboardData.getData("text/plain"),
    );
};
document.execCommand("defaultParagraphSeparator", false, "p");

function exportFilename(title, format) {
  return (title.trim() || t("untitled")).replace(/[\\/:*?"<>|]/g, "-") + "." + format;
}

function setFileStatus(key) {
  fileStatusKey = key;
  $("fileStatus").hidden = !key;
  $("fileStatus").textContent = key ? t(key) : "";
}

function syncFileSave() {
  const available = Boolean(current?.fileLink || typeof window.showSaveFilePicker === "function");
  $("saveFile").hidden = !available;
  $("saveFile").disabled = fileSaving;
  $("download").classList.toggle("primary", !available);
}

$("saveFile").onclick = async () => {
  if (!current || navigating || fileSaving) return;
  const doc = current;
  fileSaving = true;
  setFileStatus();
  syncFileSave();
  let copy = false;
  try {
    const link = doc.fileLink;
    let handle;
    let expected = link?.fingerprint;
    let confirmOverwrite = Boolean(link && !link.confirmed);
    if (link) {
      handle = link.handle;
      if (typeof handle.requestPermission === "function" &&
          await handle.requestPermission({ mode: "readwrite" }) !== "granted") {
        setFileStatus("filePermission");
        return;
      }
    } else {
      handle = await pickDocumentDestination(doc.fmt, exportFilename($("title").value, doc.fmt));
      const destination = await handle.getFile();
      expected = await fileFingerprint(destination);
      confirmOverwrite = destination.size > 0;
    }
    if (confirmOverwrite) {
      $("writeFileName").textContent = handle.name;
      const action = await choose($("writeFileBox"));
      if (action === "copy") copy = true;
      if (action !== "yes") return;
    }
    const version = revision;
    const blob = writeOffice(snapshot(), doc.fmt, doc.page);
    const fingerprint = await fileFingerprint(blob);
    await writeDocumentFile(handle, blob, expected);
    const savedState = version === revision ? "fileSaved" : "fileSavedEarlier";
    doc.fileLink = { handle, fingerprint, confirmed: true };
    const savedFile = await handle.getFile().catch(() => null);
    if (savedFile) doc.sourceId = sourceIdentity(savedFile);
    markDirty();
    const linkedRevision = revision;
    await flushSave().catch(() => {});
    setFileStatus(revision === linkedRevision ? savedState : "fileSavedEarlier");
  } catch (err) {
    if (err.name === "AbortError") return;
    if (err.message === "fileChanged" || err.message === "fileType") setFileStatus(err.message);
    else if (err.name === "NotAllowedError" || err.name === "SecurityError") setFileStatus("filePermission");
    else setFileStatus("fileSaveError");
  } finally {
    fileSaving = false;
    syncFileSave();
    if (copy) $("download").click();
  }
};

$("download").onclick = attempt(async () => {
  const d = current;
  $("output").value = d.fmt;
  if (!(await ask($("exportBox")))) return;
  const fmt = $("output").value;
  const title = $("title").value;
  const blob = fmt === "pdf"
    ? await makePDF(snapshot(), title, d.page)
    : writeOffice(snapshot(), fmt, d.page);
  downloadBlob(blob, exportFilename(title, fmt));
});

$("lang").onchange = async (e) => {
  lang = e.target.value;
  try {
    localStorage.setItem("sapira.docs.lang", lang);
  } catch {}
  localize();
  if (!current) await recent();
  else {
    status();
    setSaveState(saveState);
  }
};

/* PDF Reader Integration */
async function openPDF(file) {
  if (host && parent.sapiraPDF) {
    await parent.sapiraPDF.open(file, file.name);
    return;
  }
  const box = $("pdfBox"),
    frame = $("pdfFrame");
  $("pdfName").textContent = file.name;
  box.showModal();
  frame.onload = async () => {
    frame.onload = null;
    if (!box.open) return;
    try {
      const reader = frame.contentWindow.sapiraPDF;
      if (!reader) throw Error();
      await reader.open(file, file.name);
      const inner = frame.contentDocument.querySelector("dialog.pdf-reader");
      if (inner)
        inner.addEventListener(
          "close",
          () => {
            if (box.open) box.close();
          },
          { once: true },
        );
    } catch {
      if (box.open) {
        pdfUrl = URL.createObjectURL(file);
        frame.src = pdfUrl + "#view=FitH";
      }
    }
  };
  frame.src = "../player/?docs-reader=1";
}
$("pdfClose").onclick = () => $("pdfBox").close();
$("pdfBox").addEventListener("close", () => {
  $("pdfFrame").onload = null;
  $("pdfFrame").src = "about:blank";
  if (pdfUrl) URL.revokeObjectURL(pdfUrl);
  pdfUrl = null;
});

/* Music Player Integration */
const media = host?.media || $("audio");
function musicState() {
  const file = host ? host.getFiles()[host.getCurrent()] : tracks[trackIndex];
  $("track").textContent = file ? file._streamTitle || file.name : "";
  $("play").hidden = !file;
  $("play").textContent = t(media.paused ? "play" : "pause");
  $("next").hidden = (host ? host.getFiles() : tracks).length < 2;
}
async function song(i) {
  if (!tracks.length) return;
  trackIndex = i % tracks.length;
  if (musicURL) URL.revokeObjectURL(musicURL);
  musicURL = URL.createObjectURL(tracks[trackIndex]);
  media.src = musicURL;
  musicState();
  await media.play();
}
$("music").onclick = () => {
  $("bar").hidden = !$("bar").hidden;
  musicState();
};
$("hideMusic").onclick = () => ($("bar").hidden = true);
$("pickMusic").onclick = () => $("songs").click();
$("songs").onchange = async () => {
  const files = Array.from($("songs").files);
  $("songs").value = "";
  if (!files.length) return;
  try {
    if (host) {
      host.addFiles(files);
      const idx = host.getFiles().indexOf(files[0]);
      if (idx >= 0) host.select(idx, true);
    } else {
      tracks = files;
      await song(0);
    }
  } catch {
    error("noAudio");
  }
  musicState();
};
$("play").onclick = () => {
  if (host) {
    parent.document.getElementById("play").click();
  } else if (media.paused) media.play().catch(() => error("noAudio"));
  else media.pause();
};
$("next").onclick = () => {
  if (host) parent.document.getElementById("next").click();
  else song(trackIndex + 1).catch(() => error("noAudio"));
};
for (const event of ["play", "pause", "loadedmetadata", "emptied"])
  media.addEventListener(event, musicState);
if (host) {
  $("exit").hidden = false;
  $("exit").onclick = () => parent.sapiraDocsClose?.();
  $("bar").hidden = media.paused;
  parent.document.addEventListener("sapira:queuechange", musicState);
  window.addEventListener(
    "pagehide",
    () => {
      parent.document.removeEventListener("sapira:queuechange", musicState);
      for (const event of ["play", "pause", "loadedmetadata", "emptied"])
        media.removeEventListener(event, musicState);
    },
    { once: true },
  );
} else
  media.addEventListener("ended", () => {
    if (trackIndex + 1 < tracks.length)
      song(trackIndex + 1).catch(() => error("noAudio"));
  });
window.sapiraDocs = { openFile: navigate(openFile), save: flushSave, resumeEditing };

/* Theme Engine */
const themeKeys = [
  "follow",
  "sapphire",
  "violet",
  "emerald",
  "amber",
  "monochrome",
  "ambient",
];
function preferenceValue(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
let themeChoice = preferenceValue("sapira.docs.theme") || "follow";
if (!themeKeys.includes(themeChoice)) themeChoice = "follow";
function applyTheme() {
  const root = document.documentElement;
  const source = host ? parent.document.documentElement : null;
  const inherited =
    source?.dataset.theme ||
    preferenceValue("sapira.web.theme") ||
    preferenceValue("sapira.landing.theme");
  const theme = themeChoice === "follow" ? inherited : themeChoice;
  root.dataset.theme = themeKeys.slice(1).includes(theme) ? theme : "sapphire";
  root.style.removeProperty("--chrome-accent");
  root.style.removeProperty("--wash");
  if (source && theme === "ambient" && source.dataset.theme === theme) {
    const palette = parent.getComputedStyle(source);
    for (const [name, target] of [
      ["--accent", "--chrome-accent"],
      ["--wash", "--wash"],
    ]) {
      const value = palette.getPropertyValue(name).trim();
      if (CSS.supports("color", value)) root.style.setProperty(target, value);
    }
  }
  document.querySelector("meta[name=theme-color]").content = getComputedStyle(
    root,
  )
    .getPropertyValue("--wash")
    .trim();
}
function localizeWorkspace() {
  localizeMenus();
  $("theme").replaceChildren(
    ...themeKeys.map((key) => new Option(t(key), key)),
  );
  $("theme").value = themeChoice;
  $("theme").setAttribute("aria-label", t("theme"));
  for (const option of $("style").options)
    if (option.dataset.level)
      option.textContent = t("level") + " " + option.dataset.level;
  $("query").placeholder = t("findDoc");
  $("query").setAttribute("aria-label", t("findDoc"));
  $("replacement").placeholder = t("replaceWith");
  $("replacement").setAttribute("aria-label", t("replaceWith"));
  if (!$("replacementStatus").hidden) showReplacementCount(replacementCount);
  for (const [id, key] of [
    ["prevHit", "prevHit"],
    ["nextHit", "nextHit"],
    ["endFind", "close"],
    ["outlineList", "outline"],
    ["aa", "format"],
    ["tools", "format"],
    ["previewPrev", "prevPage"],
    ["previewNext", "nextPage"],
  ])
    $(id).setAttribute("aria-label", t(key));
  if (!$("outlinePane").hidden) renderOutline();
}
$("theme").onchange = (e) => {
  themeChoice = e.target.value;
  try {
    localStorage.setItem("sapira.docs.theme", themeChoice);
  } catch {}
  applyTheme();
};
window.addEventListener("storage", (e) => {
  if (e.key === "sapira.docs.theme") {
    themeChoice = themeKeys.includes(e.newValue) ? e.newValue : "follow";
    $("theme").value = themeChoice;
  }
  applyTheme();
});
if (host)
  new MutationObserver(applyTheme).observe(parent.document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme", "style"],
  });
applyTheme();

/* Outline Sidebar */
function renderOutline() {
  const list = $("outlineList");
  list.replaceChildren();
  for (const h of area.querySelectorAll("h1,h2,h3,h4,h5,h6")) {
    if (!h.textContent.trim()) continue;
    const btn = document.createElement("button");
    btn.textContent = h.textContent;
    btn.style.setProperty("--level", Number(h.tagName[1]) - 1);
    btn.onclick = () => {
      if (matchMedia("(max-width:860px)").matches) toggleOutline(false);
      const range = document.createRange();
      range.selectNodeContents(h);
      range.collapse(true);
      area.focus({ preventScroll: true });
      const sel = getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      h.scrollIntoView({ block: "center" });
    };
    list.append(btn);
  }
  if (!list.children.length) list.textContent = t("noOutline");
}
function toggleOutline(show) {
  $("outlinePane").hidden = !show;
  $("outlineToggle").setAttribute("aria-expanded", String(show));
  if (show) renderOutline();
}
$("outlineToggle").onclick = () => toggleOutline($("outlinePane").hidden);

/* Find in Document */
let matches = [],
  hit = -1,
  replacementCount = 0;
function searchAgain(jump) {
  matches = [];
  hit = -1;
  const term = $("query").value;
  if (term) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      regex = new RegExp(escaped, "giu");
    function scan(nodes) {
      if (!nodes.length) return;
      let start = 0,
        idx = 0;
      const content = nodes.map((n) => n.data).join("");
      for (const m of content.matchAll(regex)) {
        while (idx < nodes.length - 1 && start + nodes[idx].length <= m.index)
          start += nodes[idx++].length;
        let end = idx,
          offset = start;
        while (
          end < nodes.length - 1 &&
          offset + nodes[end].length < m.index + m[0].length
        )
          offset += nodes[end++].length;
        const r = document.createRange();
        r.setStart(nodes[idx], m.index - start);
        r.setEnd(nodes[end], m.index + m[0].length - offset);
        matches.push(r);
      }
    }
    let group = [],
      block;
    const walker = document.createTreeWalker(area, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
      acceptNode(node) {
        const locked = node.parentElement?.closest('[contenteditable="false"]');
        if (locked && locked !== area) return NodeFilter.FILTER_REJECT;
        return node.nodeType === Node.TEXT_NODE || node.matches('br,img,[contenteditable="false"]')
          ? NodeFilter.FILTER_ACCEPT
          : NodeFilter.FILTER_SKIP;
      },
    });
    while (walker.nextNode()) {
      const n = walker.currentNode;
      if (n.nodeType === Node.ELEMENT_NODE) {
        scan(group);
        group = [];
        continue;
      }
      const b = n.parentElement.closest("p,div,li,h1,h2,h3,h4,h5,h6,td,th") || area;
      if (b !== block) {
        scan(group);
        group = [];
        block = b;
      }
      group.push(n);
    }
    scan(group);
  }
  $("prevHit").disabled = $("nextHit").disabled = !matches.length;
  $("replaceOne").disabled = $("replaceAll").disabled = reading || !matches.length;
  $("hits").textContent = term ? String(matches.length) : "";
  if (jump && matches.length) moveHit(1);
}
function moveHit(dir) {
  if (!matches.length) return;
  hit =
    hit < 0
      ? dir > 0
        ? 0
        : matches.length - 1
      : (hit + dir + matches.length) % matches.length;
  selectHit();
}
function selectHit() {
  const r = matches[hit];
  const sel = getSelection();
  sel.removeAllRanges();
  sel.addRange(r);
  selection = r.cloneRange();
  r.startContainer.parentElement.scrollIntoView({ block: "center" });
  $("hits").textContent = hit + 1 + " / " + matches.length;
}
function toggleReplacement(open) {
  $("replaceRow").hidden = !open;
  $("replaceToggle").setAttribute("aria-expanded", String(open));
  if (open) $("replacement").focus();
}

function showReplacementCount(count) {
  replacementCount = count;
  const status = $("replacementStatus");
  status.hidden = !count;
  status.textContent = count ? t("replacements") + ": " + count : "";
}

function replaceMatches(all) {
  if (!current || reading || !matches.length) return;
  const value = $("replacement").value;
  const ranges = all ? matches.slice().reverse() : [matches[Math.max(0, hit)]];
  let nextFrom;
  clearShape();
  // Work backwards so replacing one occurrence cannot shift an earlier occurrence.
  for (const range of ranges) {
    const { startContainer: text, startOffset: offset } = range;
    range.deleteContents();
    text.insertData(offset, value);
    nextFrom = document.createRange();
    nextFrom.setStart(text, offset + value.length);
    nextFrom.collapse(true);
  }
  selection = nextFrom;
  changed();
  if (!all) {
    hit = matches.findIndex((range) => range.compareBoundaryPoints(Range.START_TO_START, nextFrom) >= 0);
    if (hit >= 0) selectHit();
  }
  showReplacementCount(ranges.length);
}

function closeSearch(focus) {
  $("findBar").hidden = true;
  $("findToggle").setAttribute("aria-expanded", "false");
  $("query").value = "";
  $("replacement").value = "";
  toggleReplacement(false);
  showReplacementCount(0);
  matches = [];
  hit = -1;
  if (focus) $("findToggle").focus();
}
function openSearch() {
  $("findBar").hidden = false;
  $("findToggle").setAttribute("aria-expanded", "true");
  $("query").focus();
  $("query").select();
  searchAgain(false);
}
$("findToggle").onclick = () =>
  $("findBar").hidden ? openSearch() : closeSearch(true);
$("query").oninput = () => {
  showReplacementCount(0);
  searchAgain(false);
};
$("replaceToggle").onclick = () => toggleReplacement(!reading && $("replaceRow").hidden);
$("replaceOne").onclick = () => replaceMatches(false);
$("replaceAll").onclick = () => replaceMatches(true);
$("replacement").onkeydown = (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    replaceMatches(false);
  }
};
$("prevHit").onclick = () => moveHit(-1);
$("nextHit").onclick = () => moveHit(1);
$("query").onkeydown = (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    moveHit(e.shiftKey ? -1 : 1);
  }
};
$("endFind").onclick = () => closeSearch(true);
$("print").onclick = () => window.print();

document.addEventListener("keydown", (e) => {
  if (!current || document.querySelector("dialog[open]")) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
    e.preventDefault();
    openSearch();
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
    e.preventDefault();
    saveInBackground();
  }
  if (e.key === "Escape" && !$("findBar").hidden) {
    e.preventDefault();
    closeSearch(true);
  }
});

/* Caret, Drag-Drop, Clipboard & Paragraph Controls */
function restoreCaret() {
  area.focus({ preventScroll: true });
  const sel = getSelection();
  if (selection && area.contains(selection.commonAncestorContainer)) {
    sel.removeAllRanges();
    sel.addRange(selection);
  }
  if (!sel.rangeCount || !area.contains(sel.anchorNode)) {
    const r = document.createRange();
    r.selectNodeContents(area);
    r.collapse(false);
    sel.removeAllRanges();
    sel.addRange(r);
  }
  return sel;
}
function insertHTML(html) {
  restoreCaret();
  document.execCommand("insertHTML", false, html);
  changed();
}
async function insertImage(file) {
  const doc = current,
    range = selection?.cloneRange(),
    r = await picture(file);
  if (current !== doc || reading) return;
  selection = range;
  insertHTML(imgNode(r).outerHTML);
}
function setDropPoint(e) {
  const p = document.caretPositionFromPoint?.(e.clientX, e.clientY);
  const r = p
    ? document.createRange()
    : document.caretRangeFromPoint?.(e.clientX, e.clientY);
  if (p) {
    r.setStart(p.offsetNode, p.offset);
    r.collapse(true);
  }
  if (r && area.contains(r.startContainer)) selection = r;
}
let internalDrag = false;
area.addEventListener("dragstart", () => {
  internalDrag = true;
});
document.addEventListener("dragend", () => {
  internalDrag = false;
  document.body.classList.remove("dropping");
});
document.addEventListener("dragover", (e) => {
  if (e.dataTransfer.types.includes("Files")) {
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
    document.body.classList.add("dropping");
  }
});
window.addEventListener("dragleave", (e) => {
  if (!e.relatedTarget) document.body.classList.remove("dropping");
});
document.addEventListener(
  "drop",
  attempt(async (e) => {
    document.body.classList.remove("dropping");
    const files = Array.from(e.dataTransfer.files);
    if (!files.length) {
      if (internalDrag) return;
      if (
        area.contains(e.target) &&
        !reading &&
        e.dataTransfer.getData("text/html")
      ) {
        e.preventDefault();
        setDropPoint(e);
        command("insertText", e.dataTransfer.getData("text/plain"));
      }
      return;
    }
    e.preventDefault();
    if (current && !reading && files.every((f) => /^image\//.test(f.type))) {
      setDropPoint(e);
      for (const file of files) await insertImage(file);
    } else await openFile(files[0]);
  }),
);

async function clipboard(action) {
  const sel = restoreCaret();
  if (action !== "paste" && sel.isCollapsed) return;
  try {
    if (action === "paste") {
      const text = await navigator.clipboard.readText();
      command("insertText", text);
    } else if (!document.execCommand(action)) {
      await navigator.clipboard.writeText(sel.toString());
      if (action === "cut") command("delete");
    }
  } catch {
    error("clipboardHint");
  }
}

function paragraphs() {
  const sel = restoreCaret(),
    range = sel.getRangeAt(0);
  let blocks = [
    ...area.querySelectorAll("p,div,li,h1,h2,h3,h4,h5,h6,td"),
  ].filter((n) => !n.querySelector("p,div,li,td") && range.intersectsNode(n));
  if (!blocks.length) {
    command("formatBlock", "p");
    const n = getSelection().anchorNode;
    const p = (n.nodeType === 1 ? n : n.parentElement).closest("p");
    if (p) blocks = [p];
  }
  return blocks;
}
function paragraphStyle(prop, value) {
  for (const p of paragraphs()) p.style[prop] = value(p);
  changed();
  syncRuler();
}
function syncRuler() {
  const n = getSelection().anchorNode;
  if (!n || !area.contains(n)) return;
  const el = n.nodeType === 1 ? n : n.parentElement,
    p = el.closest("p,div,li,h1,h2,h3,h4,h5,h6,td");
  const v = parseFloat(p?.style.marginLeft) || 0;
  $("ruler").value = v;
  $("indentVal").textContent = v + " pt";
}
$("ruler").oninput = (e) => {
  const n = e.target.value;
  $("indentVal").textContent = n + " pt";
};
$("ruler").onchange = (e) => {
  const n = e.target.value;
  paragraphStyle("marginLeft", () => n + "pt");
};

async function fields(title, items) {
  const fields = $("fields");
  fields.replaceChildren();
  $("insertHeading").textContent = t(title);
  const controls = items.map(
    ({ label, type = "text", value = "", options }) => {
      const l = document.createElement("label");
      l.textContent = words[label] ? t(label) : label;
      const n = document.createElement(options ? "select" : "input");
      if (options) {
        for (const x of options) n.add(new Option(String(x), x));
      } else {
        n.type = type;
        if (type === "number") {
          n.min = 1;
          n.max = 16;
          n.required = true;
        }
      }
      if (value !== "") n.value = value;
      l.append(n);
      fields.append(l);
      return n;
    },
  );
  if (!(await ask($("insertBox")))) return null;
  return controls.map((n) => n.value);
}

async function insertLink() {
  const text = restoreCaret().toString();
  const values = await fields("hyperlink", [
    { label: "URL", value: "https://" },
    { label: "linkText", value: text },
  ]);
  if (!values) return;
  const href = safeLink(values[0]);
  if (!href) {
    $("error").hidden = false;
    $("error").textContent = "URL: https://, http://, mailto:";
    return;
  }
  const a = document.createElement("a");
  a.href = href;
  a.textContent = values[1] || href;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  insertHTML(a.outerHTML);
}

async function insertTable() {
  const v = await fields("table", [
    { label: "rows", type: "number", value: 2 },
    { label: "columns", type: "number", value: 3 },
  ]);
  if (!v) return;
  const table = document.createElement("table");
  for (let i = 0; i < Math.min(16, +v[0]); i++) {
    const tr = table.insertRow();
    for (let j = 0; j < Math.min(16, +v[1]); j++)
      tr.insertCell().innerHTML = "<p><br></p>";
  }
  insertHTML(table.outerHTML + "<p><br></p>");
}

$("imageFile").onchange = attempt(async () => {
  const f = $("imageFile").files[0];
  $("imageFile").value = "";
  if (f) await insertImage(f);
});
async function directPDF() {
  const title = $("title").value;
  downloadBlob(await makePDF(snapshot(), title, current.page), exportFilename(title, "pdf"));
}

const templates = {
  templateReport: [
    ["h1", ["Report", "Raport", "Relazione"]],
    ["h2", ["Summary", "Rezumat", "Sintesi"]],
    ["h2", ["Findings", "Constatări", "Risultati"]],
    ["h2", ["Next steps", "Pașii următori", "Prossimi passi"]],
  ],
  templateLetter: [
    ["h1", ["Letter", "Scrisoare", "Lettera"]],
    ["p", ["Date and recipient", "Data și destinatarul", "Data e destinatario"]],
    ["p", ["Dear …,", "Stimată doamnă / Stimate domn,", "Gentile …,"]],
    ["p", ["", "", ""]],
    ["p", ["Sincerely,", "Cu stimă,", "Cordiali saluti,"]],
  ],
  templateMinutes: [
    ["h1", ["Meeting minutes", "Proces-verbal", "Verbale"]],
    ["h2", ["Date and attendees", "Dată și participanți", "Data e partecipanti"]],
    ["h2", ["Decisions", "Decizii", "Decisioni"]],
    ["h2", ["Actions and deadlines", "Acțiuni și termene", "Azioni e scadenze"]],
  ],
};

async function fromTemplate(doc) {
  await openDoc({
    id: crypto.randomUUID(), title: doc.title, rows: structuredClone(doc.rows),
    page: pageSettings(doc.page), fmt: doc.fmt || "docx", modified: Date.now(),
  });
}

$("templates").onclick = navigate(async () => {
  const language = { en: 0, ro: 1, it: 2 }[lang];
  const builtIn = Object.entries(templates).map(([key, rows]) => ({
    title: t(key),
    rows: rows.flatMap(([kind, text]) => [{ kind, runs: [{ s: text[language] }] },
      ...(kind === "h2" ? [{ kind: "p", runs: [] }] : [])]),
  }));
  const items = [...builtIn, ...(await store("getAll")).filter((doc) => doc.template && !doc.trashed)];
  $("templateChoice").replaceChildren(...items.map((doc, index) => new Option(doc.title, index)));
  if (await ask($("templatesBox"))) await fromTemplate(items[$("templateChoice").selectedIndex]);
});

async function saveTemplate() {
  const value = await fields("templateSave", [{ label: "title", value: $("title").value }]);
  if (!value?.[0].trim()) return;
  await store("put", {
    id: crypto.randomUUID(), template: true, title: value[0].trim().slice(0, 180),
    fmt: current.fmt, rows: snapshot(), page: pageSettings(current.page),
    modified: Date.now(), opened: Date.now(),
  });
}

function selectedVersion() {
  return current.versions?.[$("historyChoice").selectedIndex];
}

function previewVersion() {
  const version = selectedVersion();
  const content = $("historyContent");
  if (version) draw(version.rows, content);
  else content.textContent = t("versionNone");
  $("historyCopy").disabled = !version;
}

function refreshHistory() {
  const versions = current.versions || [];
  $("historyChoice").replaceChildren(...versions.map((version, index) => new Option(
    new Date(version.date).toLocaleString(lang) + " · " + version.title, index)));
  $("historyChoice").disabled = !versions.length;
  previewVersion();
}

$("historyChoice").onchange = previewVersion;
$("historySave").onclick = attempt(async () => {
  if (!current) return;
  await flushSave();
  rememberVersion(current, true);
  markDirty();
  await save();
  refreshHistory();
});

async function openHistory() {
  await flushSave();
  refreshHistory();
  if (await choose($("historyBox")) !== "copy") return;
  const version = selectedVersion();
  if (version) await fromTemplate({ ...version, title: version.title + " · " + t("versionLabel"), fmt: current.fmt });
}

async function setupPage() {
  const page = pageSettings(current.page);
  $("pageFormat").value = page.format;
  $("orientation").value = page.landscape ? "landscape" : "portrait";
  $("margins").value = page.margin;
  $("pageHeader").value = page.header || "";
  $("pageFooter").value = page.footer || "";
  $("pageNumbers").checked = Boolean(page.pageNumbers);
  if (!(await ask($("pageBox")))) return;
  current.page = pageSettings({
    format: $("pageFormat").value, landscape: $("orientation").value === "landscape", margin: $("margins").value,
    header: $("pageHeader").value.trim(), footer: $("pageFooter").value.trim(), pageNumbers: $("pageNumbers").checked,
  });
  applyPage(current.page);
  current.modified = Date.now();
  markDirty();
}

let pdfPreview;

function previewStatus(key) {
  $("previewStatus").hidden = !key;
  $("previewStatus").textContent = key ? t(key) : "";
}

async function paintPreview(state, page) {
  const box = $("previewBox");
  if (pdfPreview !== state || !box.open) return;
  $("previewPrev").disabled = $("previewNext").disabled = true;
  previewStatus("previewLoading");
  try {
    const source = await state.document.getPage(page);
    if (pdfPreview !== state || !box.open) return;
    const viewport = source.getViewport({ scale: 1.5 });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", t("pageOne") + " " + page);
    state.task = source.render({ canvasContext: canvas.getContext("2d"), viewport });
    await state.task.promise;
    if (pdfPreview !== state || !box.open) return;
    state.page = page;
    $("previewPaper").replaceChildren(canvas);
    $("previewPaper").scrollTop = 0;
    $("previewPage").textContent = page + " / " + state.document.numPages;
    $("previewPrev").disabled = page <= 1;
    $("previewNext").disabled = page >= state.document.numPages;
    previewStatus();
  } catch {
    if (pdfPreview === state && box.open) previewStatus("previewError");
  }
}

async function previewPDF() {
  const title = $("title").value.trim() || t("untitled");
  const rows = snapshot();
  const settings = pageSettings(current.page);
  const state = {};
  pdfPreview = state;
  const box = $("previewBox");
  $("previewPaper").replaceChildren();
  $("previewPage").textContent = "";
  $("previewDownload").disabled = $("previewPrev").disabled = $("previewNext").disabled = true;
  previewStatus("previewLoading");
  box.showModal();
  try {
    const [blob, engine] = await Promise.all([
      makePDF(rows, title, settings),
      import("../player/vendor/pdfjs-5.6.205/pdf.min.mjs"),
    ]);
    if (pdfPreview !== state || !box.open) return;
    engine.GlobalWorkerOptions.workerSrc = new URL("../player/vendor/pdfjs-5.6.205/pdf.worker.min.mjs", import.meta.url).href;
    $("previewDownload").onclick = () => downloadBlob(blob, exportFilename(title, "pdf"));
    $("previewDownload").disabled = false;
    const data = new Uint8Array(await blob.arrayBuffer());
    if (pdfPreview !== state || !box.open) return;
    state.job = engine.getDocument({ data, isEvalSupported: false });
    state.document = await state.job.promise;
    await paintPreview(state, 1);
  } catch {
    if (pdfPreview === state && box.open) previewStatus("previewError");
  }
}

$("previewPrev").onclick = () => paintPreview(pdfPreview, pdfPreview.page - 1);
$("previewNext").onclick = () => paintPreview(pdfPreview, pdfPreview.page + 1);
$("previewBox").addEventListener("close", () => {
  const state = pdfPreview;
  pdfPreview = null;
  $("previewDownload").onclick = null;
  state?.task?.cancel();
  state?.job?.destroy().catch(() => {});
});

/* Desktop Menu Bar Definitions */
const menus = {
  fileMenu: {
    new: () => $("new").click(),
    open: () => $("open").click(),
    saveFile: () => $("saveFile").click(),
    copy: () => $("download").click(),
    pdfPreview: previewPDF,
    pdf: directPDF,
    history: openHistory,
    templateSave: saveTemplate,
    print: () => window.print(),
  },
  editMenu: {
    undo: () => command("undo"),
    redo: () => command("redo"),
    cut: () => clipboard("cut"),
    copySel: () => clipboard("copy"),
    paste: () => clipboard("paste"),
    bold: () => command("bold"),
    italic: () => command("italic"),
    underline: () => command("underline"),
  },
  insertMenu: {
    hyperlink: insertLink,
    contents: insertContents,
    addComment,
    table: insertTable,
    image: () => $("imageFile").click(),
    symbol: async () => {
      const v = await fields("symbol", [
        {
          label: "symbol",
          options: Array.from("©®™€£¥§¶°±×÷≠≤≥∞πΩαβµ→←✓•…—ăâîșțĂÂÎȘȚ"),
        },
      ]);
      if (v) command("insertText", v[0]);
    },
  },
  layout: {
    pageSetup: setupPage,
    decrease: () =>
      paragraphStyle(
        "marginLeft",
        (p) => Math.max(0, (parseFloat(p.style.marginLeft) || 0) - 18) + "pt",
      ),
    increase: () =>
      paragraphStyle(
        "marginLeft",
        (p) => Math.min(108, (parseFloat(p.style.marginLeft) || 0) + 18) + "pt",
      ),
    spacing: async () => {
      const v = await fields("spacing", [
        { label: "spacing", options: [1, 1.15, 1.5, 2, 2.5, 3] },
      ]);
      if (v) paragraphStyle("lineHeight", () => v[0]);
    },
  },
  viewMenu: {
    lastEdit: goToLastEdit,
    comments: openComments,
    outline: () => toggleOutline($("outlinePane").hidden),
    toggleRuler: () => {
      $("rulerBox").hidden = !$("rulerBox").hidden;
    },
    warmPaper: () => {
      document.body.classList.toggle("warm-paper");
    },
    zoomReset: () => applyZoom("1"),
  },
};

function localizeMenus() {
  const bar = $("editMenus");
  const scope = $("libraryScope");
  const previousScope = scope.value || "allDocuments";
  scope.replaceChildren(...libraryScopes.map((key) => new Option(t(key), key)));
  scope.value = previousScope;
  scope.setAttribute("aria-label", t("libraryScope"));
  $("librarySearch").placeholder = t("librarySearch");
  $("librarySearch").setAttribute("aria-label", t("librarySearch"));
  $("historyChoice").setAttribute("aria-label", t("versionLabel"));
  const mobile = $("mobileMenu");
  bar.replaceChildren();
  mobile.setAttribute("aria-label", t("commands"));
  mobile.replaceChildren(new Option(t("commands"), "", true, true));
  for (const [name, items] of Object.entries(menus)) {
    const box = document.createElement("details"),
      head = document.createElement("summary"),
      panel = document.createElement("div");
    head.textContent = t(name);
    box.append(head, panel);
    const group = document.createElement("optgroup");
    group.label = t(name);
    for (const [key, fn] of Object.entries(items)) {
      if (key === "saveFile" && typeof window.showSaveFilePicker !== "function" && !current?.fileLink) continue;
      group.append(new Option(t(key), name + ":" + key));
      const b = document.createElement("button");
      b.textContent = t(key);
      b.dataset.action = key;
      b.onclick = attempt(async () => {
        box.open = false;
        await fn();
      });
      panel.append(b);
    }
    box.ontoggle = () => {
      if (box.open)
        for (const other of bar.children) if (other !== box) other.open = false;
    };
    bar.append(box);
    mobile.append(group);
  }
}

$("mobileMenu").onchange = attempt((e) => {
  const [menu, command] = e.target.value.split(":");
  e.target.value = "";
  return menus[menu]?.[command]?.();
});

document.addEventListener("pointerdown", (e) => {
  if (!$("editMenus").contains(e.target))
    for (const m of $("editMenus").children) m.open = false;
});
$("editMenus").addEventListener("focusout", (e) => {
  const m = e.target.closest("details");
  if (m && e.relatedTarget && !m.contains(e.relatedTarget)) m.open = false;
});
$("editMenus").addEventListener("keydown", (e) => {
  const m = e.target.closest("details");
  if (!m) return;
  if (e.key === "Escape") {
    e.preventDefault();
    m.open = false;
    m.firstChild.focus();
    return;
  }
  if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
  e.preventDefault();
  m.open = true;
  const items = [...m.querySelectorAll("button")],
    i = items.indexOf(e.target);
  const index =
    e.key === "Home"
      ? 0
      : e.key === "End"
        ? items.length - 1
        : e.key === "ArrowDown"
          ? (i + 1) % items.length
          : i <= 0
            ? items.length - 1
            : i - 1;
  items[index].focus();
});

localize();
recent().catch(() => error("failed"));
