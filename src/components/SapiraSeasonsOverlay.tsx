import { memo, useEffect, useState } from 'react';
import type { SapiraInterfaceMode } from '../utils/i18n';
import {
  resolveSeasonsDecoration,
  type SeasonsSettings,
  type SeasonSurface,
} from '../utils/officialExtensions';

interface SapiraSeasonsOverlayProps {
  enabled: boolean;
  settings: SeasonsSettings;
  interfaceMode: SapiraInterfaceMode;
  surface: SeasonSurface;
  fullscreen: boolean;
  bigScreen: boolean;
  zen: boolean;
  modalOpen: boolean;
}

function msUntilNextLocalMidnight(): number {
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 2, 0);
  return Math.max(1000, next.getTime() - now.getTime());
}

export const SapiraSeasonsOverlay = memo(function SapiraSeasonsOverlay({
  enabled,
  settings,
  interfaceMode,
  surface,
  fullscreen,
  bigScreen,
  zen,
  modalOpen,
}: SapiraSeasonsOverlayProps) {
  const [dateTick, setDateTick] = useState(() => Date.now());
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  );

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return;
    const onChange = () => setReducedMotion(mq.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  // Schedule single local midnight update + resume/focus date check ONLY when enabled & auto mode
  useEffect(() => {
    if (!enabled || settings.mode !== 'auto') return;

    let timerId = 0;
    const scheduleMidnight = () => {
      window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        setDateTick(Date.now());
        scheduleMidnight();
      }, msUntilNextLocalMidnight());
    };

    const onWake = () => {
      if (!document.hidden) {
        setDateTick(Date.now());
        scheduleMidnight();
      }
    };

    scheduleMidnight();
    window.addEventListener('focus', onWake);
    document.addEventListener('visibilitychange', onWake);
    return () => {
      window.clearTimeout(timerId);
      window.removeEventListener('focus', onWake);
      document.removeEventListener('visibilitychange', onWake);
    };
  }, [enabled, settings.mode]);

  if (!enabled) return null;

  const resolved = resolveSeasonsDecoration(
    settings,
    {
      surface,
      fullscreen,
      bigScreen,
      zen,
      modalOpen,
      reducedMotion,
    },
    new Date(dateTick)
  );

  if (!resolved.visible || resolved.placements.length === 0) return null;

  return (
    <div
      className="sapira-seasons-overlay"
      aria-hidden="true"
      data-theme={interfaceMode}
      data-season={resolved.season}
      data-intensity={resolved.intensity}
      data-animated={String(resolved.animated)}
    >
      {resolved.placements.map((p) => (
        <img
          key={`${resolved.season}-${p.anchor}-${p.asset}`}
          src={`./seasons-assets/${p.asset}`}
          alt=""
          draggable={false}
          decoding="async"
          data-anchor={p.anchor}
        />
      ))}
    </div>
  );
});
