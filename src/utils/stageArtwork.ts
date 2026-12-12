export type StageArtwork = 'rock' | 'funk' | 'dance' | 'glass';

interface ArtworkSignal {
  time: number;
  kick: number;
  mid: number;
  treble: number;
  moving: boolean;
}

const guitarBody = new Path2D(
  'M139 151 C117 166 121 132 101 134 C85 136 101 165 82 178 C59 190 44 205 49 231 ' +
  'C55 268 93 284 127 268 C152 256 151 229 166 212 C179 197 167 186 157 191 ' +
  'C142 198 139 188 146 176 Z'
);
const guitarNeck = new Path2D('M130 178 L237 78 L249 90 L144 193 Z');
const guitarHead = new Path2D('M235 79 L252 56 L273 45 L283 55 L249 91 Z');

function line(ctx: CanvasRenderingContext2D, points: [number, number][]) {
  ctx.beginPath();
  points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.stroke();
}

function box(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, radius: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
  ctx.stroke();
}

function guitar(ctx: CanvasRenderingContext2D, { time, kick, mid, treble }: ArtworkSignal) {
  const lacquer = ctx.createLinearGradient(51, 132, 170, 265);
  lacquer.addColorStop(0, '#ff926b');
  lacquer.addColorStop(.4, '#a12034');
  lacquer.addColorStop(1, '#310f23');
  ctx.fillStyle = lacquer;
  ctx.strokeStyle = '#fda68b';
  ctx.lineWidth = 2;
  ctx.fill(guitarBody);
  ctx.stroke(guitarBody);

  ctx.fillStyle = '#302026';
  ctx.strokeStyle = '#c49f8c';
  ctx.lineWidth = 1.3;
  ctx.fill(guitarNeck);
  ctx.stroke(guitarNeck);
  ctx.fill(guitarHead);
  ctx.stroke(guitarHead);

  for (let fret = 0; fret < 16; fret++) {
    const p = 1 - Math.pow(.92, fret + 1);
    line(ctx, [[130 + 107 * p, 178 - 100 * p], [144 + 105 * p, 193 - 103 * p]]);
  }

  ctx.save();
  ctx.translate(109, 211);
  ctx.rotate(-.74);
  ctx.fillStyle = '#2c1e28';
  ctx.strokeStyle = '#f6cdb9';
  box(ctx, -19, -13, 8, 24, 2);
  box(ctx, 1, -12, 8, 23, 2);
  box(ctx, 23, -11, 8, 21, 2);
  ctx.restore();

  for (let string = 0; string < 6; string++) {
    const offset = (string - 2.5) * 2.35;
    const strength = string < 2 ? kick : string < 4 ? mid : treble;
    const bend = Math.sin(time * (27 + string * 6) + string) * strength * 10;
    ctx.strokeStyle = strength > .22 ? '#fff1db' : '#cbb2a8';
    ctx.lineWidth = 1.65 - string * .15;
    ctx.beginPath();
    ctx.moveTo(92 + offset, 227 + offset);
    ctx.bezierCurveTo(143 + offset + bend, 180 + offset + bend,
      205 + offset - bend, 124 + offset - bend, 260 + offset, 64 + offset);
    ctx.stroke();
  }
}

function keys(ctx: CanvasRenderingContext2D, { time, kick, mid, treble }: ArtworkSignal) {
  ctx.fillStyle = '#20192c';
  ctx.strokeStyle = '#ffc18e';
  ctx.lineWidth = 1.5;
  box(ctx, 39, 93, 242, 144, 14);
  ctx.fillStyle = '#35223d';
  ctx.strokeStyle = '#816080';
  box(ctx, 53, 105, 214, 36, 6);
  for (let pad = 0; pad < 8; pad++) {
    const energy = [kick, mid, treble][pad % 3];
    ctx.fillStyle = `rgba(255, ${132 + pad * 11}, 112, ${.16 + energy * .83})`;
    ctx.strokeStyle = '#f5bc8a77';
    box(ctx, 64 + pad * 24, 114, 16, 15, 3);
  }

  for (let key = 0; key < 12; key++) {
    const energy = [kick, mid, treble][key % 3];
    const press = energy * Math.max(0, Math.sin(time * 10 - key * .9));
    const x = 54 + key * 17.7;
    ctx.fillStyle = press > .18 ? '#ffbd83' : '#eadcd1';
    ctx.strokeStyle = '#211728';
    box(ctx, x, 151 + press * 5, 17.5, 72 - press * 5, 3);
    if (![2, 6, 9, 11].includes(key)) {
      ctx.fillStyle = '#21182c';
      box(ctx, x + 12.5, 151, 9, 42, 2);
    }
  }
}

function drumMachine(ctx: CanvasRenderingContext2D, { time, kick, mid, treble, moving }: ArtworkSignal) {
  const panel = ctx.createLinearGradient(64, 54, 247, 264);
  panel.addColorStop(0, '#344563');
  panel.addColorStop(.45, '#202943');
  panel.addColorStop(1, '#101629');
  ctx.fillStyle = panel;
  ctx.strokeStyle = '#91b5e3';
  ctx.lineWidth = 1.4;
  ctx.shadowColor = '#080b18';
  ctx.shadowBlur = 20;
  box(ctx, 48, 47, 224, 222, 15);
  ctx.shadowBlur = 0;

  // Screen shows the strength of the measured frequency bands.
  ctx.fillStyle = '#0c182b';
  ctx.strokeStyle = '#5b7ba0';
  box(ctx, 69, 68, 109, 39, 5);
  const levels = [kick, kick * .7 + mid * .3, mid, mid * .65 + treble * .35, treble];
  levels.forEach((level, index) => {
    const height = 3 + level * 23;
    ctx.fillStyle = index < 2 ? '#a999ff' : '#7ee5ff';
    ctx.fillRect(81 + index * 17, 98 - height, 10, height);
  });

  // Encoders and their graduated rings.
  for (let knob = 0; knob < 2; knob++) {
    const x = 203 + knob * 33;
    const angle = -Math.PI * .74 + levels[knob * 2] * Math.PI * 1.2;
    ctx.beginPath();
    ctx.arc(x, 87, 12, 0, Math.PI * 2);
    ctx.fillStyle = '#0e1728';
    ctx.fill();
    ctx.strokeStyle = '#8fa6c3';
    ctx.stroke();
    ctx.strokeStyle = '#c8e3ff';
    line(ctx, [[x, 87], [x + Math.cos(angle) * 8, 87 + Math.sin(angle) * 8]]);
  }

  const padColors = ['149, 123, 255', '111, 160, 255', '83, 207, 255', '107, 240, 216'];
  const percussion = [kick, mid, mid * .4 + treble * .6, treble];
  const sweep = moving ? (time * 3) % 4 : -1;
  for (let row = 0; row < 4; row++) {
    const energy = percussion[row];
    for (let col = 0; col < 4; col++) {
      const idleGlow = moving ? Math.max(0, 1 - Math.abs(sweep - col)) * .19 : 0;
      const hit = energy * (.58 + .42 * Math.max(0, Math.cos(time * 15 - col * 1.5 - row)));
      const glow = Math.min(1, idleGlow + hit);
      const x = 70 + col * 47;
      const y = 122 + row * 29;
      ctx.fillStyle = `rgba(${padColors[row]}, ${.15 + glow * .65})`;
      ctx.strokeStyle = `rgba(${padColors[row]}, ${.42 + glow * .52})`;
      ctx.shadowColor = ctx.strokeStyle;
      ctx.shadowBlur = glow * 13;
      box(ctx, x, y + hit * 3, 39, 22 - hit * 3, 4);
    }
  }
  ctx.shadowBlur = 0;

  for (let tick = 0; tick < 16; tick++) {
    const active = moving && Math.floor(sweep * 4) === tick;
    ctx.fillStyle = active ? '#d2f3ff' : '#6984ae59';
    ctx.fillRect(70 + tick * 11.9, 247, 6, 3);
  }
}

function glass(ctx: CanvasRenderingContext2D, { time, kick, mid, moving }: ArtworkSignal) {
  const rotation = moving ? time * .8 : 0;
  ctx.translate(160, 155);
  const sheen = ctx.createRadialGradient(-42, -50, 3, 0, 0, 126);
  sheen.addColorStop(0, '#f4ffff');
  sheen.addColorStop(.26, '#b9afff');
  sheen.addColorStop(.63, '#383573');
  sheen.addColorStop(.92, '#7ccfff');
  sheen.addColorStop(1, '#e8daff');
  ctx.fillStyle = sheen;
  ctx.strokeStyle = '#d1d2ff';
  ctx.lineWidth = 1.6;
  ctx.shadowColor = '#958cff';
  ctx.shadowBlur = 17 + kick * 22;
  ctx.beginPath();
  for (let i = 0; i <= 160; i++) {
    const a = i / 160 * Math.PI * 2;
    const r = 83 + Math.sin(a * 3 + rotation) * (12 + kick * 24)
      + Math.cos(a * 5 - rotation * 1.8) * (5 + mid * 12);
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

const artwork = {
  rock: { draw: guitar, tint: '#481e2a' },
  funk: { draw: keys, tint: '#49253d' },
  dance: { draw: drumMachine, tint: '#1e355d' },
  glass: { draw: glass, tint: '#35315a' },
};

export function paintStageArtwork(canvas: HTMLCanvasElement, deck: StageArtwork, signal: ArtworkSignal) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.save();
  ctx.scale(canvas.width / 320, canvas.height / 320);
  const { draw, tint } = artwork[deck];
  const lightX = 160 + (signal.moving ? Math.sin(signal.time * 1.2) * 28 : 0);
  const backdrop = ctx.createRadialGradient(lightX, 135, 5, 160, 154, 218);
  backdrop.addColorStop(0, tint);
  backdrop.addColorStop(1, '#0a0c17');
  ctx.fillStyle = backdrop;
  ctx.fillRect(0, 0, 320, 320);
  ctx.strokeStyle = '#d0ccff20';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(15, 15, 290, 290, 15);
  ctx.stroke();
  draw(ctx, signal);
  ctx.restore();
}
