import { randomBytes } from 'node:crypto';
import { createReadStream, promises as fs } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';

const escapeText = (value: string) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

export function createTransfer(host: string, files: string[], chooseFolder: (name: string, size: number) => Promise<string | undefined>) {
  const route = '/' + randomBytes(24).toString('hex') + '/';
  const nonce = randomBytes(18).toString('hex');
  let receiving = false;
  const server = createServer(async (req, res) => {
    const fail = (status: number) => { res.writeHead(status); res.end(); };
    const address = server.address();
    if (!address || typeof address === 'string' || req.headers.host !== host + ':' + address.port ||
        !req.url?.startsWith(route)) return fail(404);
    const action = req.url.slice(route.length);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'; connect-src 'self'; style-src 'unsafe-inline'; script-src 'nonce-" + nonce + "'");
    try {
      if (req.method === 'GET' && !action) {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(`<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">
          <title>Sapira Connect</title><style>body{background:#101420;color:white;font:16px system-ui;margin:32px auto;padding:16px;max-width:560px}
          a,button,input{display:block;color:#ffda99;background:#202638;border:0;border-radius:12px;padding:14px;margin:12px 0;max-width:90%;overflow-wrap:anywhere}button{font:inherit}</style>
          <h1>Sapira Connect</h1><p>Private Wi-Fi only · Unencrypted HTTP</p>
          ${files.map((file, i) => '<a download href="./' + i + '">↓ ' + escapeText(path.basename(file)) + '</a>').join('')}
          <h2>Send to computer</h2><input id="pick" type="file"><button id="send">Upload · max 2 GB</button>
          <p role="status" id="progress"></p><script nonce="${nonce}">
          const send=document.querySelector('#send'), statusBox=document.querySelector('#progress');
          send.onclick=async()=>{
            const file=document.querySelector('#pick').files[0];
            if(!file || !file.size || file.size>2000000000){statusBox.textContent='Select a file up to 2 GB.';return}
            send.disabled=true;statusBox.textContent='Choose a destination on your computer…';
            try{const response=await fetch('./upload',{method:'POST',headers:{'X-Sapira-File':encodeURIComponent(file.name)},body:file});
              statusBox.textContent=response.ok?'Saved on computer.':'Transfer declined or failed.'}
            catch{statusBox.textContent='Connection interrupted.'}finally{send.disabled=false}
          }</script>`);
        return;
      }
      if (req.method === 'GET' && /^\d+$/.test(action) && files[Number(action)]) {
        const file = files[Number(action)];
        const stat = await fs.stat(file);
        if (!stat.isFile()) return fail(404);
        res.writeHead(200, {
          'Content-Type': 'application/octet-stream',
          'Content-Length': stat.size,
          'Content-Disposition': "attachment; filename*=UTF-8''" + encodeURIComponent(path.basename(file)).replaceAll("'", '%27'),
        });
        await pipeline(createReadStream(file), res);
        return;
      }
      if (req.method !== 'POST' || action !== 'upload' || req.headers.origin !== 'http://' + req.headers.host) return fail(403);
      if (receiving) return fail(409);
      const size = Number(req.headers['content-length']);
      if (!Number.isSafeInteger(size) || size <= 0 || size > 2_000_000_000) return fail(413);
      const name = decodeURIComponent(String(req.headers['x-sapira-file'] || ''));
      if (!/^[^./\\:\x00-\x1f][^/\\:\x00-\x1f]{0,179}$/u.test(name) ||
          !/\.(mp3|m4a|aac|ogg|opus|flac|wav|mp4|m4v|mkv|mov|avi|webm|jpg|jpeg|png|heic|webp|m3u8?|pls|srt|vtt|pdf)$/i.test(name)) return fail(400);
      receiving = true;
      try {
        const folder = await chooseFolder(name, size);
        if (!folder || req.destroyed || !server.listening) return fail(403);
        const destination = path.join(folder, name);
        const handle = await fs.open(destination, 'wx', 0o600);
        try {
          await pipeline(req, handle.createWriteStream());
          res.end('OK');
        } catch (error) {
          await fs.unlink(destination).catch(() => {});
          throw error;
        }
      } finally { receiving = false; }
    } catch {
      if (!res.headersSent && !res.destroyed) fail(500);
      else res.destroy();
    }
  });
  server.requestTimeout = 600_000;
  return { server, route };
}
