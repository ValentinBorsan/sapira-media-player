import { isImage, safeLink } from "./content.js?v=69a7b027f2";
import { aligns, color, fontName, points, shapes } from "./formatting.js?v=6934510164";

const formats = { a4: [595, 842], letter: [612, 792], a5: [420, 595] };
const margins = { narrow: 32, normal: 54, wide: 72 };
const maxBackupBytes = 128 * 1024 * 1024;

export function pageSettings(value) {
  return {
    format: Object.hasOwn(formats, value?.format) ? value.format : "a4",
    landscape: value?.landscape === true,
    margin: Object.hasOwn(margins, value?.margin) ? value.margin : "normal",
    ...(value?.header ? { header: string(value.header, 180) } : {}),
    ...(value?.footer ? { footer: string(value.footer, 180) } : {}),
    ...(value?.pageNumbers === true ? { pageNumbers: true } : {}),
  };
}

export function pageDimensions(value) {
  const page = pageSettings(value);
  const [short, long] = formats[page.format];
  return { width: page.landscape ? long : short, height: page.landscape ? short : long, margin: margins[page.margin] };
}

export function pageFromDimensions(width, height, margin) {
  const format = Object.keys(formats).find((key) => {
    const [short, long] = formats[key];
    return Math.abs(Math.min(width, height) - short) < 2 && Math.abs(Math.max(width, height) - long) < 2;
  });
  const matchingMargin = Object.keys(margins).find((key) => Math.abs(margins[key] - margin) < 2);
  return pageSettings({ format, landscape: width > height, margin: matchingMargin });
}

const string = (value, limit) => typeof value === "string" ? value.slice(0, limit) : "";
const number = (value, max) => Number.isFinite(value) ? Math.min(max, Math.max(0, value)) : 0;

export function exportContents(rows) {
  return rows.flatMap((row) => row.kind === "toc"
    ? [{ kind: "h2", runs: [{ s: row.title }] }, ...row.entries.map(({ text, level }) =>
      ({ kind: "p", indent: Math.max(0, level - 1) * 10, runs: [{ s: text }] }))]
    : [row.kind === "table"
      ? { ...row, cells: row.cells.map((line) => line.map(exportContents)) }
      : row]);
}

function cleanAnchor(value) {
  return value && Number.isInteger(value.block) && Number.isInteger(value.offset)
    ? { block: number(value.block, 1000000), offset: number(value.offset, 100000000) }
    : undefined;
}

function cleanRows(rows, depth = 0) {
  if (!Array.isArray(rows) || depth > 12) throw Error("backup");
  return rows.map((row) => {
    if (row?.kind === "toc") {
      if (!Array.isArray(row.entries)) throw Error("backup");
      return { kind: "toc", title: string(row.title, 180), entries: row.entries.map((entry) => ({
        text: string(entry?.text, 2048), level: Math.max(1, number(entry?.level, 6)),
      })) };
    }
    if (row?.kind === "table") {
      if (!Array.isArray(row.cells)) throw Error("backup");
      return { kind: "table", cells: row.cells.map((line) => {
        if (!Array.isArray(line)) throw Error("backup");
        return line.map((cell) => cleanRows(cell, depth + 1));
      }) };
    }
    if (!Array.isArray(row?.runs)) throw Error("backup");
    return {
      kind: /^(p|h[1-6]|ol|ul)$/.test(row.kind) ? row.kind : "p",
      align: aligns.includes(row.align) ? row.align : undefined,
      indent: number(row.indent, 108),
      spacing: number(row.spacing, 3),
      runs: row.runs.map((r) => {
        if (!r || typeof r !== "object") throw Error("backup");
        if (isImage(r.image)) return { image: r.image, width: number(r.width, 1800), height: number(r.height, 1800), alt: string(r.alt, 2048) };
        if (shapes.includes(r.shape)) return { shape: r.shape, width: points(r.width), color: color(r.color) };
        return {
          s: typeof r.s === "string" ? r.s : "",
          font: fontName(r.font), size: points(r.size), color: color(r.color), href: safeLink(r.href),
          b: r.b === true, i: r.i === true, u: r.u === true,
        };
      }),
    };
  });
}

function asDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export async function makeBackup(documents) {
  if (documents.reduce((sum, doc) => sum + (doc.file?.size || 0), 0) > maxBackupBytes * .75)
    throw Error("size");
  const entries = [];
  for (const doc of documents) {
    if (doc.fmt === "pdf") {
      const { file, ...metadata } = doc;
      const data = await asDataURL(file);
      entries.push({ ...metadata, pdf: data.slice(data.indexOf(",") + 1), filename: file.name });
    } else {
      const { fileLink, ...portable } = doc;
      entries.push(portable);
    }
  }
  const blob = new Blob([JSON.stringify({ format: "sapira-docs", version: 1, documents: entries })], {
    type: "application/json",
  });
  if (blob.size > maxBackupBytes) throw Error("size");
  return blob;
}

export async function readBackup(file) {
  if (file.size > maxBackupBytes) throw Error("size");
  let value;
  try {
    value = JSON.parse(await file.text());
  } catch {
    throw Error("backup");
  }
  if (value?.format !== "sapira-docs" || value.version !== 1 || !Array.isArray(value.documents))
    throw Error("backup");

  const ids = new Set();
  return value.documents.map((entry) => {
    if (!["docx", "odt", "pdf"].includes(entry?.fmt) || typeof entry.id !== "string" ||
        !entry.id || entry.id.length > 1024 || ids.has(entry.id)) throw Error("backup");
    ids.add(entry.id);
    const doc = {
      id: entry.id,
      title: string(entry.title, 180) || "Untitled",
      fmt: entry.fmt,
      modified: number(entry.modified, Date.now()),
      opened: number(entry.opened, Date.now()),
      scroll: number(entry.scroll, 100000000),
      sourceId: string(entry.sourceId, 1024) || undefined,
      favorite: entry.favorite === true,
      trashed: entry.trashed === true,
      template: entry.fmt !== "pdf" && entry.template === true,
    };
    if (entry.fmt === "pdf") {
      try {
        if (typeof entry.pdf !== "string") throw Error();
        const raw = atob(entry.pdf);
        if (!raw.slice(0, 1024).includes("%PDF-")) throw Error();
        const name = string(entry.filename, 250) || "Document.pdf";
        doc.file = new File([Uint8Array.from(raw, (char) => char.charCodeAt(0))], name, { type: "application/pdf" });
      } catch {
        throw Error("backup");
      }
    } else {
      doc.rows = cleanRows(entry.rows);
      doc.lastEdit = cleanAnchor(entry.lastEdit);
      doc.comments = (Array.isArray(entry.comments) ? entry.comments : []).map((comment) => ({
        id: string(comment?.id, 120), text: string(comment?.text, 2000),
        quote: string(comment?.quote, 300), anchor: cleanAnchor(comment?.anchor),
        resolved: comment?.resolved === true,
      })).filter((comment) => comment.id && comment.text);
      doc.page = pageSettings(entry.page);
      doc.versions = Array.isArray(entry.versions)
        ? entry.versions.slice(0, 8).map((version) => ({
          title: string(version?.title, 180) || doc.title,
          date: number(version?.date, Date.now()),
          rows: cleanRows(version?.rows),
          page: pageSettings(version?.page),
        }))
        : [];
    }
    return doc;
  });
}

export function rememberVersion(doc, force = false) {
  const versions = doc.versions ?? [];
  const previous = versions[0];
  const date = doc.modified || Date.now();
  if (!force && previous && date - previous.date < 60000) return;
  const rows = JSON.stringify(doc.rows);
  const page = pageSettings(doc.page);
  if (previous?.title === doc.title && JSON.stringify(previous.rows) === rows &&
      JSON.stringify(previous.page) === JSON.stringify(page)) return;
  if (!force && !previous && !doc.rows.some((row) => row.kind !== "p" || row.runs?.some((run) => run.s?.trim() || run.image || run.shape))) return;
  const next = { title: doc.title, date: Date.now(), rows: structuredClone(doc.rows), page };
  const keep = [next, ...versions].slice(0, 8);
  let size = 0;
  doc.versions = keep.filter((version, index) => {
    size += JSON.stringify(version.rows).length;
    return index === 0 || size <= 8000000;
  });
}
