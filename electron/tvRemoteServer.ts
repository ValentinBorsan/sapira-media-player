import { randomBytes } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import { networkInterfaces } from 'node:os';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const qr: { toDataURL(text: string, opts?: Record<string, unknown>): Promise<string> } = require('qrcode');

export type TvRemoteAction =
  | 'togglePlay'
  | 'prev'
  | 'next'
  | 'seekBack'
  | 'seekForward'
  | 'volDown'
  | 'volUp'
  | 'toggleMute'
  | 'toggleFullscreen'
  | 'toggleBigScreen'
  | 'subDelayMinus'
  | 'subDelayPlus'
  | 'openRadio'
  | 'openJamendo'
  | 'navUp'
  | 'navDown'
  | 'navLeft'
  | 'navRight'
  | 'navSelect'
  | 'navBack';

export interface TvRemoteState {
  title: string;
  subtitle: string;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  isFullscreen: boolean;
  bigScreen: boolean;
  subDelayMs: number;
  theme: string;
  language: string;
}

export interface TvRemoteSessionInfo {
  running: boolean;
  url: string;
  host: string;
  port: number;
  qrDataUrl: string;
}

let remoteServer: Server | null = null;
let remoteSession: TvRemoteSessionInfo | null = null;
let remoteRoute = '';
let commandHandler: ((action: TvRemoteAction) => void) | null = null;

let latestState: TvRemoteState = {
  title: 'Sapira Media Player',
  subtitle: 'Ready on Big Screen',
  isPlaying: false,
  currentTime: 0,
  duration: 0,
  volume: 0.85,
  muted: false,
  isFullscreen: false,
  bigScreen: false,
  subDelayMs: 0,
  theme: 'sapphire',
  language: 'ro',
};

const VALID_ACTIONS = new Set<TvRemoteAction>([
  'togglePlay',
  'prev',
  'next',
  'seekBack',
  'seekForward',
  'volDown',
  'volUp',
  'toggleMute',
  'toggleFullscreen',
  'toggleBigScreen',
  'subDelayMinus',
  'subDelayPlus',
  'openRadio',
  'openJamendo',
  'navUp',
  'navDown',
  'navLeft',
  'navRight',
  'navSelect',
  'navBack',
]);

function pickPrivateLanAddress(): string | null {
  const ifaces = Object.values(networkInterfaces()).flat();
  const candidates = ifaces
    .filter(
      (entry): entry is NonNullable<typeof entry> =>
        Boolean(entry) &&
        entry!.family === 'IPv4' &&
        !entry!.internal &&
        /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(entry!.address)
    )
    .map((e) => e.address);
  return candidates[0] || null;
}

export function updateTvRemoteState(next: Partial<TvRemoteState>): void {
  latestState = { ...latestState, ...next };
}

export function setTvRemoteCommandHandler(fn: (action: TvRemoteAction) => void): void {
  commandHandler = fn;
}

export function getTvRemoteSession(): TvRemoteSessionInfo | null {
  return remoteSession;
}

export function stopTvRemoteServer(): void {
  if (remoteServer) {
    try {
      remoteServer.close();
      remoteServer.closeAllConnections?.();
    } catch {
      // ignore
    }
    remoteServer = null;
  }
  remoteSession = null;
  remoteRoute = '';
}

function buildRemoteHtml(nonce: string): string {
  return `<!doctype html>
<html lang="ro" data-theme="sapphire">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<title>Sapira TV Remote</title>
<style>
:root{--bg1:#0c1730;--bg2:#04060e;--card:rgba(12,18,34,.86);--btn:rgba(19,27,48,.92);--border:rgba(147,197,253,.22);--accent:#93c5fd;--accent2:#67e8f9;--text:#eef6ff;--dim:#8ba3be;--radius:15px;--play-bg:linear-gradient(135deg,#93c5fd,#67e8f9);--play-fg:#040814;--glow:rgba(147,197,253,.32)}
:root[data-theme="violet"]{--bg1:#211138;--bg2:#07040e;--card:rgba(20,12,34,.88);--btn:rgba(31,18,52,.92);--border:rgba(227,180,255,.24);--accent:#e3b4ff;--accent2:#f472b6;--dim:#b79cc9;--play-bg:linear-gradient(135deg,#f472b6,#c084fc);--glow:rgba(227,180,255,.34)}
:root[data-theme="emerald"]{--bg1:#0a2920;--bg2:#030b09;--card:rgba(9,24,20,.88);--btn:rgba(14,38,31,.92);--border:rgba(131,242,202,.24);--accent:#83f2ca;--accent2:#34d399;--dim:#88bca9;--play-bg:linear-gradient(135deg,#34d399,#5eead4);--glow:rgba(52,211,153,.34)}
:root[data-theme="amber"]{--bg1:#2b1b0a;--bg2:#0a0603;--card:rgba(28,18,9,.88);--btn:rgba(44,28,14,.92);--border:rgba(255,209,140,.26);--accent:#ffd18c;--accent2:#f59e0b;--dim:#c4a580;--play-bg:linear-gradient(135deg,#fb923c,#fde047);--glow:rgba(251,191,36,.34)}
:root[data-theme="monochrome"]{--bg1:#1b1f27;--bg2:#050608;--card:rgba(20,23,29,.9);--btn:rgba(32,36,44,.94);--border:rgba(226,232,240,.2);--accent:#e2e8f0;--accent2:#ffffff;--dim:#94a3b8;--play-bg:linear-gradient(135deg,#cbd5e1,#ffffff);--glow:rgba(226,232,240,.28)}
:root[data-theme="cybernova"]{--bg1:#061b33;--bg2:#02040b;--card:rgba(6,13,28,.92);--btn:rgba(8,18,38,.94);--border:rgba(0,245,255,.36);--accent:#00f5ff;--accent2:#ff2bd6;--text:#e6fbff;--dim:#6fa9bf;--radius:6px;--play-bg:linear-gradient(135deg,#00f5ff,#7c3aed 55%,#ff2bd6);--play-fg:#02040b;--glow:rgba(0,245,255,.45)}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
body{margin:0;min-height:100dvh;background:radial-gradient(circle at 20% 0%,var(--bg1),var(--bg2) 64%);color:var(--text);font:500 15px/1.35 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;display:flex;flex-direction:column;padding:18px;gap:14px;max-width:460px;margin-inline:auto;transition:background .3s ease}
:root[data-theme="cybernova"] body{background-image:radial-gradient(circle at 18% 8%,rgba(0,245,255,.16),transparent 48%),radial-gradient(circle at 86% 90%,rgba(255,43,214,.16),transparent 52%),linear-gradient(rgba(0,245,255,.04) 1px,transparent 1px),linear-gradient(90deg,rgba(0,245,255,.04) 1px,transparent 1px);background-size:100% 100%,100% 100%,30px 30px,30px 30px}
.top{display:flex;align-items:center;justify-content:space-between}
.brand{font-size:12px;letter-spacing:.22em;color:var(--accent);font-weight:700}
.pill{font-size:11px;padding:4px 10px;border-radius:999px;background:rgba(255,255,255,.06);border:1px solid var(--border);color:var(--accent)}
.card{background:var(--card);border:1px solid var(--border);border-radius:var(--radius);padding:16px;box-shadow:0 16px 40px rgba(0,0,0,.5)}
.title{font-size:18px;font-weight:700;margin:0 0 4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
:root[data-theme="cybernova"] .title{text-transform:uppercase;letter-spacing:.05em;text-shadow:0 0 14px rgba(0,245,255,.4)}
.sub{font-size:12.5px;color:var(--dim);margin:0 0 12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bar{height:5px;border-radius:999px;background:rgba(255,255,255,.1);overflow:hidden}
.fill{height:100%;width:0%;background:linear-gradient(90deg,var(--accent),var(--accent2));transition:width .35s linear}
.times{display:flex;justify-content:space-between;font:600 11px ui-monospace,monospace;color:var(--dim);margin-top:6px}
.grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.grid2{display:grid;grid-template-columns:repeat(2,1fr);gap:10px}
button{appearance:none;border:1px solid var(--border);background:var(--btn);color:var(--text);border-radius:var(--radius);padding:15px 10px;font:600 13.5px inherit;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;min-height:58px;transition:transform .12s,border-color .15s,background .15s}
:root[data-theme="cybernova"] button{text-transform:uppercase;letter-spacing:.06em;font-size:12px}
button:active{transform:scale(.96);border-color:var(--accent);box-shadow:0 0 18px var(--glow)}
.play{background:var(--play-bg);color:var(--play-fg);border:0;font-weight:800;font-size:15px;box-shadow:0 0 24px var(--glow)}
.small{min-height:44px;padding:10px;font-size:12.5px}
.lbl{font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:var(--dim);margin:2px 0 -6px}
.dpad{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;max-width:250px;margin:0 auto;width:100%}
.dpad button{min-height:48px;padding:10px;font-size:15px}
.dpad .ok{background:rgba(255,255,255,.1);border-color:var(--accent);color:var(--accent);font-weight:800}
.dpad .sp{visibility:hidden}
</style>
</head>
<body>
<div class="top"><span class="brand">SAPIRA · TV REMOTE</span><span class="pill" id="st">LAN LIVE</span></div>
<div class="card">
  <p class="title" id="t">Sapira Media Player</p>
  <p class="sub" id="s">Connected</p>
  <div class="bar"><div class="fill" id="f"></div></div>
  <div class="times"><span id="c">0:00</span><span id="d">0:00</span></div>
</div>
<div class="grid3">
  <button class="small" data-a="openRadio">📻 Radio</button>
  <button class="small" data-a="openJamendo">🎵 Jamendo</button>
  <button class="small" id="bs" data-a="toggleBigScreen">📺 TV Mode</button>
</div>
<div class="lbl" id="l-nav">Navigation</div>
<div class="dpad">
  <button class="sp" tabindex="-1"></button>
  <button data-a="navUp" aria-label="Up">▲</button>
  <button data-a="navBack" aria-label="Back">↩</button>
  <button data-a="navLeft" aria-label="Left">◀</button>
  <button class="ok" data-a="navSelect">OK</button>
  <button data-a="navRight" aria-label="Right">▶</button>
  <button class="sp" tabindex="-1"></button>
  <button data-a="navDown" aria-label="Down">▼</button>
  <button class="sp" tabindex="-1"></button>
</div>
<div class="lbl" id="l-play">Playback</div>
<div class="grid3">
  <button data-a="prev">⏮<span id="l-prev">Prev</span></button>
  <button class="play" id="pb" data-a="togglePlay">▶ Play</button>
  <button data-a="next">⏭<span id="l-next">Next</span></button>
  <button data-a="seekBack">⏪<span>-10s</span></button>
  <button data-a="toggleFullscreen">⛶<span id="l-fs">Fullscreen</span></button>
  <button data-a="seekForward">⏩<span>+10s</span></button>
</div>
<div class="lbl" id="l-vol">Volume &amp; Subtitles</div>
<div class="grid3">
  <button class="small" data-a="volDown">🔉 -</button>
  <button class="small" id="mb" data-a="toggleMute">🔇 Mute</button>
  <button class="small" data-a="volUp">🔊 +</button>
</div>
<div class="grid3">
  <button class="small" data-a="subDelayMinus">CC -100ms</button>
  <button class="small" id="vb" disabled>Vol 85%</button>
  <button class="small" data-a="subDelayPlus">CC +100ms</button>
</div>
<script nonce="${nonce}">
const L={
  ro:{nav:'Navigare Canale',playSec:'Redare',prev:'Înapoi',next:'Următor',play:'▶ Redă',pause:'⏸ Pauză',fs:'Ecran complet',vol:'Volum & Subtitrări',mute:'🔇 Mut',muted:'Mut',tvOn:'📺 TV Activ',tvOff:'📺 Mod TV',playing:'● REDARE',ready:'● PREGĂTIT'},
  it:{nav:'Navigazione Canali',playSec:'Riproduzione',prev:'Prec.',next:'Succ.',play:'▶ Play',pause:'⏸ Pausa',fs:'Schermo intero',vol:'Volume & Sottotitoli',mute:'🔇 Muto',muted:'Muto',tvOn:'📺 TV Attiva',tvOff:'📺 Mod. TV',playing:'● IN RIPROD.',ready:'● PRONTO'},
  en:{nav:'Channel Navigation',playSec:'Playback',prev:'Prev',next:'Next',play:'▶ Play',pause:'⏸ Pause',fs:'Fullscreen',vol:'Volume & Subtitles',mute:'🔇 Mute',muted:'Muted',tvOn:'📺 TV ON',tvOff:'📺 TV Mode',playing:'● PLAYING',ready:'● READY'}
};
const fmt=s=>{if(!Number.isFinite(s)||s<=0)return'0:00';s=Math.floor(s);const m=Math.floor(s/60),r=s%60;return m+':'+String(r).padStart(2,'0')};
async function send(a){try{await fetch('./cmd',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:a})});pull();}catch{}}
document.querySelectorAll('button[data-a]').forEach(b=>b.addEventListener('click',()=>send(b.dataset.a)));
async function pull(){
  try{
    const r=await fetch('./state',{cache:'no-store'});
    if(!r.ok)return;
    const x=await r.json();
    if(x.theme)document.documentElement.dataset.theme=x.theme;
    const d=L[x.language]||L.en;
    document.getElementById('l-nav').textContent=d.nav;
    document.getElementById('l-play').textContent=d.playSec;
    document.getElementById('l-prev').textContent=d.prev;
    document.getElementById('l-next').textContent=d.next;
    document.getElementById('l-fs').textContent=d.fs;
    document.getElementById('l-vol').textContent=d.vol;
    document.getElementById('mb').textContent=d.mute;
    document.getElementById('t').textContent=x.title||'Sapira Media Player';
    document.getElementById('s').textContent=x.subtitle||'';
    document.getElementById('c').textContent=fmt(x.currentTime);
    document.getElementById('d').textContent=x.duration>0?fmt(x.duration):'LIVE';
    const pct=x.duration>0?Math.min(100,Math.max(0,(x.currentTime/x.duration)*100)):0;
    document.getElementById('f').style.width=pct+'%';
    document.getElementById('pb').textContent=x.isPlaying?d.pause:d.play;
    document.getElementById('vb').textContent=x.muted?d.muted:'Vol '+Math.round((x.volume||0)*100)+'%';
    document.getElementById('bs').textContent=x.bigScreen?d.tvOn:d.tvOff;
    document.getElementById('st').textContent=x.isPlaying?d.playing:d.ready;
  }catch{document.getElementById('st').textContent='OFFLINE';}
}
pull();
setInterval(pull,1200);
</script>
</body>
</html>`;
}

export async function startTvRemoteServer(): Promise<TvRemoteSessionInfo | { error: string }> {
  if (remoteServer && remoteSession) {
    return remoteSession;
  }

  const host = pickPrivateLanAddress();
  if (!host) {
    return { error: 'No private Wi-Fi / LAN network detected.' };
  }

  remoteRoute = '/' + randomBytes(20).toString('hex') + '/';
  const nonce = randomBytes(16).toString('hex');
  const html = buildRemoteHtml(nonce);

  const server = createServer((req, res) => {
    const fail = (status: number) => {
      res.writeHead(status);
      res.end();
    };
    const addr = server.address();
    if (
      !addr ||
      typeof addr === 'string' ||
      req.headers.host !== `${host}:${addr.port}` ||
      !req.url?.startsWith(remoteRoute)
    ) {
      return fail(404);
    }

    const actionPath = req.url.slice(remoteRoute.length).split('?')[0];
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (req.method === 'GET' && actionPath === '') {
      res.setHeader(
        'Content-Security-Policy',
        `default-src 'none'; frame-ancestors 'none'; connect-src 'self'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'`
      );
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
      return;
    }

    if (req.method === 'GET' && actionPath === 'state') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(latestState));
      return;
    }

    if (req.method === 'POST' && actionPath === 'cmd') {
      if (req.headers.origin !== `http://${req.headers.host}`) {
        return fail(403);
      }
      const maxBodyBytes = 512;
      const declaredLength = Number(req.headers['content-length'] || 0);
      if (declaredLength > maxBodyBytes) return fail(413);
      let body = '';
      let bodyBytes = 0;
      let tooLarge = false;
      req.on('data', (chunk) => {
        bodyBytes += Buffer.byteLength(chunk);
        if (bodyBytes > maxBodyBytes) {
          tooLarge = true;
          req.pause();
          fail(413);
          req.destroy();
          return;
        }
        body += String(chunk);
      });
      req.on('end', () => {
        if (tooLarge) return;
        try {
          const parsed = JSON.parse(body) as { action?: string };
          if (parsed.action && VALID_ACTIONS.has(parsed.action as TvRemoteAction)) {
            commandHandler?.(parsed.action as TvRemoteAction);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end('{"ok":true}');
            return;
          }
        } catch {
          // ignore
        }
        fail(400);
      });
      return;
    }

    fail(404);
  });

  try {
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, host, resolve);
    });
    const addr = server.address();
    if (!addr || typeof addr === 'string') {
      server.close();
      return { error: 'Could not bind LAN port.' };
    }
    const url = `http://${host}:${addr.port}${remoteRoute}`;
    const qrDataUrl = await qr.toDataURL(url, { margin: 1, width: 220 });
    remoteServer = server;
    remoteSession = {
      running: true,
      url,
      host,
      port: addr.port,
      qrDataUrl,
    };
    return remoteSession;
  } catch {
    try {
      server.close();
    } catch {
      // ignore
    }
    return { error: 'Could not start TV Remote LAN server.' };
  }
}
