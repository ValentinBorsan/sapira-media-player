'use strict';

const latin = new TextDecoder('iso-8859-1');
const utf8 = new TextDecoder();
const maxTagBytes = 12 * 1024 * 1024;
const imageTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const ascii = (bytes) => latin.decode(bytes);
const syncSafe = (bytes) => bytes.reduce((value, byte) => (value << 7) | (byte & 127), 0);

function tagText(bytes, encoding) {
  const decoder = [latin, new TextDecoder(bytes[0] === 255 ? 'utf-16le' : 'utf-16be'),
    new TextDecoder('utf-16be'), utf8][encoding] ?? utf8;
  return decoder.decode(bytes).replace(/^\uFEFF/, '').split('\0')[0].trim().slice(0, 300);
}

function readId3Artwork(bytes, legacy) {
  const encoding = bytes[0];
  const mimeEnd = legacy ? 4 : bytes.indexOf(0, 1);
  if (mimeEnd < 1) return;
  const type = legacy
    ? { JPG: 'image/jpeg', PNG: 'image/png' }[ascii(bytes.subarray(1, 4))]
    : ascii(bytes.subarray(1, mimeEnd)).toLowerCase();
  if (!imageTypes.includes(type)) return;
  const description = mimeEnd + (legacy ? 1 : 2);
  const width = encoding === 1 || encoding === 2 ? 2 : 1;
  for (let index = description; index + width < bytes.length; index += width) {
    if (bytes[index] === 0 && (width === 1 || bytes[index + 1] === 0)) {
      return new Blob([bytes.subarray(index + width)], { type });
    }
  }
}

function readId3(bytes) {
  const version = bytes[3];
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const info = {};
  const legacy = version === 2;
  const headerLength = legacy ? 6 : 10;
  const tagEnd = Math.min(bytes.length, 10 + syncSafe(bytes.subarray(6, 10)));
  if (![2, 3, 4].includes(version) || (bytes[5] & 128)) return info;
  let offset = 10;
  if (!legacy && (bytes[5] & 64) && bytes.length >= 14) {
    offset += version === 4 ? syncSafe(bytes.subarray(10, 14)) : 4 + view.getUint32(10);
  }
  while (offset + headerLength <= tagEnd) {
    const name = ascii(bytes.subarray(offset, offset + (legacy ? 3 : 4)));
    const size = legacy ? (bytes[offset + 3] << 16) | (bytes[offset + 4] << 8) | bytes[offset + 5]
      : version === 4 ? syncSafe(bytes.subarray(offset + 4, offset + 8)) : view.getUint32(offset + 4);
    const end = offset + headerLength + size;
    if (!size || end > tagEnd) break;
    const frame = bytes.subarray(offset + headerLength, end);
    const flags = legacy ? 0 : bytes[offset + 9];
    offset = end;
    if (flags) continue;
    if (name === 'TIT2' || name === 'TT2') info.title = tagText(frame.subarray(1), frame[0]);
    if (name === 'TPE1' || name === 'TP1') info.artist = tagText(frame.subarray(1), frame[0]);
    const field = { TALB: 'album', TAL: 'album', TCON: 'genre', TCO: 'genre', TDRC: 'year', TYER: 'year', TYE: 'year', TRCK: 'track', TRK: 'track' }[name];
    if (field) info[field] = tagText(frame.subarray(1), frame[0]);
    if ((name === 'APIC' || name === 'PIC') && !info.cover) info.cover = readId3Artwork(frame, legacy);
  }
  return info;
}

function readFlac(bytes) {
  const info = {};
  let offset = 4;
  while (offset + 4 <= bytes.length) {
    const header = bytes[offset];
    const type = header & 127;
    const length = (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3];
    offset += 4;
    if (offset + length > bytes.length) break;
    const view = new DataView(bytes.buffer, offset, length);
    let position = 0;
    const number = (little = false) => { const value = view.getUint32(position, little); position += 4; return value; };
    const take = (size) => {
      if (position + size > length) throw new RangeError('Invalid FLAC metadata size');
      const start = offset + position;
      position += size;
      return bytes.subarray(start, start + size);
    };
    if (type === 4) {
      take(number(true));
      const count = Math.min(number(true), 1000);
      for (let index = 0; index < count; index++) {
        const entry = utf8.decode(take(number(true)));
        const split = entry.indexOf('=');
        const name = entry.slice(0, split).toLowerCase();
        const field = { title: 'title', artist: 'artist', album: 'album', genre: 'genre', date: 'year', year: 'year', tracknumber: 'track' }[name];
        if (split > 0 && field) info[field] = entry.slice(split + 1).trim().slice(0, 300);
      }
    } else if (type === 6 && !info.cover) {
      number();
      const mime = ascii(take(number()));
      take(number());
      take(16);
      const picture = take(number());
      if (imageTypes.includes(mime) && picture.length) info.cover = new Blob([picture], { type: mime });
    }
    if (header & 128) break;
    offset += length;
  }
  return info;
}

async function readMediaDetails(file) {
  const header = new Uint8Array(await file.slice(0, 10).arrayBuffer());
  const id3 = ascii(header.subarray(0, 3)) === 'ID3';
  const flac = ascii(header.subarray(0, 4)) === 'fLaC';
  if (!id3 && !flac) return {};
  const bytes = new Uint8Array(await file.slice(0, maxTagBytes).arrayBuffer());
  return id3 ? readId3(bytes) : readFlac(bytes);
}

function parseSubtitles(source) {
  const stamp = '(?:\\d+:)?[0-5]\\d:[0-5]\\d[.,]\\d{3}';
  const timing = new RegExp(`^\\s*(${stamp})\\s+-->\\s+(${stamp})(?:\\s|$)`);
  const seconds = (value) => value.replace(',', '.').split(':').reduce((sum, part) => sum * 60 + Number(part), 0);
  const captions = [];
  for (const block of source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split(/\n[ \t]*\n/)) {
    const lines = block.split('\n');
    if (/^(WEBVTT\b|NOTE\b|STYLE\b|REGION\b)/.test(lines[0])) continue;
    const timeIndex = timing.test(lines[0]) ? 0 : 1;
    const match = lines[timeIndex]?.match(timing);
    if (!match) continue;
    const start = seconds(match[1]);
    const end = seconds(match[2]);
    const text = lines.slice(timeIndex + 1).join('\n').trim();
    if (end > start && text) captions.push({ start, end, text });
    if (captions.length === 10000) break;
  }
  return captions;
}

// Pure serializer; unknown durations use -1 rather than the current track's duration.
function sapiraSerializeM3U(items) {
  const lines = ['#EXTM3U'];
  for (const {title, artist, duration, location} of items) {
    const path = String(location || '');
    if (!path || /[\r\n]/.test(path) || path.trimStart().startsWith('#')) continue;
    const label = `${artist ? artist + ' - ' : ''}${title || ''}`.replace(/[\r\n]/g, ' ');
    const seconds = Number.isFinite(duration) && duration >= 0 ? Math.round(duration) : -1;
    lines.push(`#EXTINF:${seconds},${label}`, path);
  }
  return lines.join('\n');
}
