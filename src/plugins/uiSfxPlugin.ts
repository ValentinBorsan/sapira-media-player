// Sapira Official Plugin: Tactile UI SFX (Web Audio procedural micro-sounds, OFF by default)

type SfxKind = 'click' | 'select' | 'toggleOn' | 'toggleOff' | 'play' | 'scrub';

let audioCtx: AudioContext | null = null;
let lastPlayedAt = 0;

function getCtx(): AudioContext | null {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  } catch {
    return null;
  }
}

export function playUiSfx(kind: SfxKind): void {
  const nowMs = performance.now();
  const minGap = kind === 'scrub' ? 55 : 28;
  if (nowMs - lastPlayedAt < minGap) return;
  lastPlayedAt = nowMs;

  const ctx = getCtx();
  if (!ctx) return;
  const t = ctx.currentTime;

  try {
    if (kind === 'click') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(620, t);
      osc.frequency.exponentialRampToValueAtTime(240, t + 0.024);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.055, t + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.028);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.032);
    } else if (kind === 'select') {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();
      osc1.type = 'sine';
      osc2.type = 'sine';
      osc1.frequency.setValueAtTime(740, t);
      osc1.frequency.exponentialRampToValueAtTime(988, t + 0.038);
      osc2.frequency.setValueAtTime(1480, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.048, t + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);
      osc1.start(t);
      osc2.start(t);
      osc1.stop(t + 0.06);
      osc2.stop(t + 0.06);
    } else if (kind === 'toggleOn' || kind === 'toggleOff') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const f0 = kind === 'toggleOn' ? 520 : 720;
      const f1 = kind === 'toggleOn' ? 820 : 440;
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(f1, t + 0.055);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.055, t + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.065);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.07);
    } else if (kind === 'play') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(210, t);
      osc.frequency.exponentialRampToValueAtTime(96, t + 0.038);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.075, t + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.05);
    } else if (kind === 'scrub') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1180, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.022, t + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.014);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.018);
    }
  } catch {
    // Ignore audio context errors
  }
}

export function installUiSfxRuntime(): () => void {
  const onPointerDown = (e: PointerEvent) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;

    const rangeEl = target.closest('input[type="range"]');
    if (rangeEl) {
      playUiSfx('scrub');
      return;
    }

    const interactive = target.closest('button, [role="tab"], [role="menuitem"], .stage-art-tab, .mode-tab, .pill-btn');
    if (!interactive) return;

    const cls = interactive.className || '';
    const role = interactive.getAttribute('role') || '';
    if (
      /play|pause/i.test(String(cls)) ||
      interactive.getAttribute('data-action') === 'play' ||
      /play|redă|pauză|pause/i.test(interactive.getAttribute('aria-label') || '')
    ) {
      playUiSfx('play');
    } else if (
      role === 'tab' ||
      interactive.hasAttribute('aria-pressed') ||
      interactive.hasAttribute('data-deck') ||
      /tab|pill|chip|scene/i.test(String(cls))
    ) {
      playUiSfx('select');
    } else {
      playUiSfx('click');
    }
  };

  const onChange = (e: Event) => {
    const target = e.target as HTMLInputElement | HTMLSelectElement | null;
    if (!target) return;
    if (target.tagName === 'SELECT') {
      playUiSfx('select');
    } else if (target.tagName === 'INPUT' && (target as HTMLInputElement).type === 'checkbox') {
      playUiSfx((target as HTMLInputElement).checked ? 'toggleOn' : 'toggleOff');
    }
  };

  document.addEventListener('pointerdown', onPointerDown, true);
  document.addEventListener('change', onChange, true);

  return () => {
    document.removeEventListener('pointerdown', onPointerDown, true);
    document.removeEventListener('change', onChange, true);
  };
}
