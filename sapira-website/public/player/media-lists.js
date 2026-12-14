/* Local sidecar formats used by the queue and library. */
const SapiraMediaLists = (() => {
  const cleanPath = value => String(value).normalize('NFC').replace(/\\/g,'/').replace(/^\.\//,'').toLowerCase();
  function match(path, candidates) {
    const target = cleanPath(path);
    const exact = candidates.filter(item => cleanPath(item.webkitRelativePath || item.name) === target);
    if (exact.length === 1) return exact[0];
    const base = target.split('/').pop();
    const matches = candidates.filter(item => cleanPath(item.name) === base);
    return matches.length === 1 ? matches[0] : null;
  }
  function parseM3U(text) {
    const lines = text.trim().split(/\r\n?|\n/).map(line => line.trim());
    if (lines.some(line => /^#EXT-X-/i.test(line))) throw new Error('hls');
    const entries = [];
    let title = '';
    for (const line of lines) {
      if (/^#EXTINF:/i.test(line)) title = line.slice(line.indexOf(',') + 1);
      else if (line && !line.startsWith('#')) {
        entries.push({path:line,title});
        title = '';
      }
    }
    return entries;
  }
  function stream(path) {
    if (!/^https?:\/\//i.test(path)) return null;
    try {const url = new URL(path);return url.username || url.password ? null : url.href;} catch {return null;}
  }
  function parseCue(text) {
    const tracks = [];
    let path = '', track = null;
    for (const line of text.trim().split(/\r\n?|\n/)) {
      const field = line.trim().match(/^(FILE|TRACK|TITLE|INDEX)\s+(.+)$/i);
      if (!field) continue;
      const [,type,value] = field;
      switch (type.toUpperCase()) {
        case 'FILE':
          path = value.match(/^(?:"([^"]+)"|(.+?))\s+\S+$/)?.slice(1).find(Boolean) || '';
          track = null;break;
        case 'TRACK': {
          const number = value.match(/^(\d+)\s+AUDIO$/i)?.[1];
          track = number && path ? {path,number,title:'',start:null} : null;
          if (track) tracks.push(track);
          break;
        }
        case 'TITLE': if (track) track.title = value.replace(/^"(.*)"$/,'$1');break;
        case 'INDEX': {
          const at = value.match(/^01\s+(\d+):([0-5]\d):(\d{2})$/);
          if (track && at && +at[3]<75) track.start = +at[1]*60 + +at[2] + +at[3]/75;
          break;
        }
      }
    }
    return tracks.filter(track => Number.isFinite(track.start));
  }
  const translations = {
    en:['Add the audio files named in the list.','Unmatched entries','HLS manifests must be opened as streams.','Album tracks','Could not read the file.','Import M3U','Export M3U'],
    ro:['Adaugă fișierele audio indicate în listă.','Intrări neasociate','Deschide manifestul HLS ca flux.','Piesele albumului','Fișierul nu a putut fi citit.','Importă M3U','Exportă M3U'],
    it:['Aggiungi i file audio indicati nella lista.','Voci non associate','Apri il manifesto HLS come flusso.','Brani dell’album','Impossibile leggere il file.','Importa M3U','Esporta M3U']
  };
  const t = i => (translations[window.__sapiraCore.getLanguage()] || translations.en)[i];
  const chapters = new WeakMap();
  async function attachCue(sheet, files) {
    try {
      const tracks = parseCue(await sheet.text()), grouped = new Map();
      let missing = 0;
      for (const track of tracks) {
        const file = match(track.path, files.filter(f=>!f._isStream));
        if (!file) {missing++;continue;}
        if (!grouped.has(file)) grouped.set(file,[]);
        grouped.get(file).push(track);
      }
      for (const [file, tracks] of grouped) chapters.set(file, tracks);
      document.dispatchEvent(new Event('sapira:cue'));
      window.__sapiraCore.showToast(grouped.size ? 'CUE · '+(tracks.length-missing)+(missing?' · '+t(1)+' '+missing:'') : t(0));
    } catch {window.__sapiraCore.showToast(t(4));}
  }
  return {match,parseM3U,stream,parseCue,t,attachCue,chapters};
})();
