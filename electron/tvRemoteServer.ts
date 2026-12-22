import { randomBytes } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import { networkInterfaces } from 'node:os';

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
  | 'openMusic'
  | 'openStories'
  | 'openPodcasts'
  | 'openCinema'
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
  interfaceMode: 'classic' | 'pure';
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
  interfaceMode: 'classic',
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
  'openMusic',
  'openStories',
  'openPodcasts',
  'openCinema',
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

export function buildRemoteHtml(nonce: string): string {
  return `<!doctype html>
<html lang="ro" data-interface="classic" data-theme="sapphire">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<title>Sapira TV Remote</title>
<style>
:root{color-scheme:dark;--bg:#070d1a;--card:#0c1426;--btn:#121c33;--border:rgba(186,214,255,.2);--text:#f3f7ff;--dim:#a5b4cd;--muted:#7586a3;--accent:#6cb4ff;--accent-rgb:108,180,255;--on-accent:#07101f;--radius:18px;--shadow:0 18px 46px rgba(0,0,0,.3)}
:root[data-interface="classic"][data-theme="emerald"]{--accent:#4ade9d;--accent-rgb:74,222,157;--on-accent:#041d14}
:root[data-interface="classic"][data-theme="amber"]{--accent:#f6b756;--accent-rgb:246,183,86;--on-accent:#221403}
:root[data-interface="classic"][data-theme="ruby"]{--accent:#fb7185;--accent-rgb:251,113,133;--on-accent:#26060d}
:root[data-interface="classic"][data-theme="violet"]{--accent:#c084fc;--accent-rgb:192,132,252;--on-accent:#1a0729}
:root[data-interface="pure"]{color-scheme:light;--bg:#f6f3ec;--card:#fff;--btn:#f5f2eb;--border:rgba(24,28,38,.18);--text:#181c26;--dim:#525969;--muted:#687181;--accent:#2d63b8;--accent-rgb:45,99,184;--on-accent:#fff;--shadow:0 12px 32px rgba(24,28,38,.08)}
:root[data-interface="pure"][data-theme="emerald"]{--accent:#0f7657;--accent-rgb:15,118,87}
:root[data-interface="pure"][data-theme="amber"]{--accent:#9a570e;--accent-rgb:154,87,14}
:root[data-interface="pure"][data-theme="ruby"]{--accent:#b81d46;--accent-rgb:184,29,70}
:root[data-interface="pure"][data-theme="violet"]{--accent:#6d3cc2;--accent-rgb:109,60,194}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html{min-height:100%;background:var(--bg)}
body{margin:0 auto;min-height:100dvh;max-width:510px;padding:20px 18px 28px;display:flex;flex-direction:column;gap:14px;color:var(--text);background:radial-gradient(circle at 50% -12%,rgba(var(--accent-rgb),.14),transparent 48%),var(--bg);font:500 15px/1.35 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;transition:background-color .2s ease,color .2s ease}
.top{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:36px}
.brand{font-size:12px;letter-spacing:.18em;color:var(--text);font-weight:800;white-space:nowrap}
.brand-mark{color:var(--accent)}
.top-meta{display:flex;align-items:center;gap:7px}
.mode{font:700 10px ui-monospace,monospace;letter-spacing:.08em;color:var(--dim)}
.pill{font-size:10px;font-weight:800;letter-spacing:.06em;padding:6px 9px;border-radius:99px;background:rgba(var(--accent-rgb),.11);border:1px solid rgba(var(--accent-rgb),.3);color:var(--accent);white-space:nowrap}
.pill.offline{color:var(--muted);background:var(--btn);border-color:var(--border)}
.card{background:var(--card);border:1px solid var(--border);border-radius:var(--radius);padding:20px;box-shadow:var(--shadow)}
.eyebrow{display:block;color:var(--accent);font:700 10px ui-monospace,monospace;letter-spacing:.16em;text-transform:uppercase;margin-bottom:12px}
.title{font-size:clamp(20px,6vw,27px);line-height:1.15;font-weight:750;margin:0 0 7px;overflow-wrap:anywhere;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
.sub{font-size:13px;color:var(--dim);margin:0 0 20px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bar{height:7px;border-radius:99px;background:rgba(var(--accent-rgb),.15);overflow:hidden}
.fill{height:100%;width:0%;border-radius:inherit;background:var(--accent);transition:width .35s linear}
.times{display:flex;justify-content:space-between;font:600 11px ui-monospace,monospace;color:var(--dim);margin-top:9px}
.grid3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}
.sections-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}
.sections-grid button{min-height:46px;padding:8px 3px;font-size:12px}
button{appearance:none;border:1px solid var(--border);background:var(--btn);color:var(--text);border-radius:14px;padding:12px 7px;font:650 13px/1.25 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;min-height:54px;min-width:0;touch-action:manipulation;transition:transform .12s ease,border-color .15s ease,background-color .15s ease}
button span{font-size:11px;font-weight:550;color:var(--dim)}
button:active{transform:scale(.96);border-color:var(--accent)}
button:focus-visible{outline:2px solid var(--accent);outline-offset:3px}
button:disabled{opacity:.7;cursor:default}
.play{background:var(--accent);border-color:var(--accent);color:var(--on-accent);font-weight:800;font-size:15px;box-shadow:0 8px 20px rgba(var(--accent-rgb),.28)}
.small{min-height:48px;font-size:12px}
.lbl{font:700 10px ui-monospace,monospace;letter-spacing:.13em;text-transform:uppercase;color:var(--dim);margin:7px 0 -5px}
.dpad{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;max-width:245px;margin:0 auto;width:100%}
.dpad button{min-height:52px;padding:9px;font-size:17px}
.dpad .ok{background:rgba(var(--accent-rgb),.12);border-color:rgba(var(--accent-rgb),.5);color:var(--accent);font-weight:800}
.dpad .sp{visibility:hidden}
@media(max-width:360px){body{padding-inline:12px}.grid3{gap:6px}button{font-size:12px}.mode{display:none}}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{transition:none!important}}
</style>
</head>
<body>
<div class="top"><span class="brand"><span class="brand-mark">◈</span> SAPIRA · REMOTE</span><div class="top-meta"><span class="mode" id="mode">CLASSIC</span><span class="pill" id="st">LAN LIVE</span></div></div>
<div class="card">
  <span class="eyebrow" id="l-now">NOW PLAYING</span>
  <p class="title" id="t">Sapira Media Player</p>
  <p class="sub" id="s">Connected</p>
  <div class="bar"><div class="fill" id="f"></div></div>
  <div class="times"><span id="c">0:00</span><span id="d">0:00</span></div>
</div>
<div class="lbl" id="l-sections">SECTIONS</div>
<div class="sections-grid">
  <button data-a="openMusic" id="l-music">Music</button>
  <button data-a="openRadio">Radio</button>
  <button data-a="openJamendo">Jamendo</button>
  <button data-a="openStories">Stories</button>
  <button data-a="openPodcasts" id="l-podcasts">Podcasts</button>
  <button data-a="openCinema">Cinema</button>
</div>
<button class="small" id="bs" data-a="toggleBigScreen">📺 TV Mode</button>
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
  ro:{now:'ACUM REDĂ',sections:'SECȚIUNI',music:'Muzică',podcasts:'Podcasturi',nav:'Navigare canale',playSec:'Redare',prev:'Înapoi',next:'Următor',play:'▶ Redă',pause:'⏸ Pauză',fs:'Ecran complet',vol:'Volum și subtitrări',mute:'🔇 Mut',muted:'Mut',tvOn:'📺 TV activ',tvOff:'📺 Mod TV',playing:'● REDARE',ready:'● PREGĂTIT'},
  it:{now:'IN RIPRODUZIONE',sections:'SEZIONI',music:'Musica',podcasts:'Podcast',nav:'Navigazione canali',playSec:'Riproduzione',prev:'Prec.',next:'Succ.',play:'▶ Play',pause:'⏸ Pausa',fs:'Schermo intero',vol:'Volume e sottotitoli',mute:'🔇 Muto',muted:'Muto',tvOn:'📺 TV attiva',tvOff:'📺 Mod. TV',playing:'● IN RIPROD.',ready:'● PRONTO'},
  en:{now:'NOW PLAYING',sections:'SECTIONS',music:'Music',podcasts:'Podcasts',nav:'Channel navigation',playSec:'Playback',prev:'Prev',next:'Next',play:'▶ Play',pause:'⏸ Pause',fs:'Fullscreen',vol:'Volume and subtitles',mute:'🔇 Mute',muted:'Muted',tvOn:'📺 TV on',tvOff:'📺 TV mode',playing:'● PLAYING',ready:'● READY'}
};
const fmt=s=>{if(!Number.isFinite(s)||s<=0)return'0:00';s=Math.floor(s);const m=Math.floor(s/60),r=s%60;return m+':'+String(r).padStart(2,'0')};
async function send(a){try{await fetch('./cmd',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:a})});pull();}catch{}}
document.querySelectorAll('button[data-a]').forEach(b=>b.addEventListener('click',()=>send(b.dataset.a)));
async function pull(){
  try{
    const r=await fetch('./state',{cache:'no-store'});
    if(!r.ok)throw Error('Remote offline');
    const x=await r.json();
    const root=document.documentElement;
    root.dataset.interface=x.interfaceMode==='pure'?'pure':'classic';
    root.dataset.theme=['sapphire','emerald','amber','ruby','violet'].includes(x.theme)?x.theme:'sapphire';
    root.lang=['ro','en','it'].includes(x.language)?x.language:'en';
    const d=L[x.language]||L.en;
    document.getElementById('mode').textContent=root.dataset.interface.toUpperCase();
    document.getElementById('l-now').textContent=d.now;
    document.getElementById('l-sections').textContent=d.sections;
    document.getElementById('l-music').textContent=d.music;
    document.getElementById('l-podcasts').textContent=d.podcasts;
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
    const status=document.getElementById('st');
    status.classList.remove('offline');
    status.textContent=x.isPlaying?d.playing:d.ready;
  }catch{const status=document.getElementById('st');status.textContent='OFFLINE';status.classList.add('offline');}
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
    // QR generation is only needed when the remote is enabled. Keep its module
    // off the desktop startup path.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const qr: { toDataURL(text: string, opts?: Record<string, unknown>): Promise<string> } = require('qrcode');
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
