import { memo, useEffect, useState, type RefObject } from 'react';

interface WelcomeCompanionProps {
  /** Must be true ONLY when showBassOnWelcome && isWelcomeScene && !hasActiveMedia && !isPlaying && !modalOpen && !fullscreen */
  enabled: boolean;
  containerRef: RefObject<HTMLElement | null>;
}

const MIN_STAGE_WIDTH = 1150;
const MIN_STAGE_HEIGHT = 740;

/**
 * Dedicated decorative Welcome Companion (Bass).
 * - Does not mount or load the WebP asset when disabled or space is insufficient.
 * - Zero timers, zero continuous animations, zero interactive elements.
 * - Same transparent WebP in Pure & Classic without color filters or card chrome.
 */
export const WelcomeCompanion = memo(function WelcomeCompanion({
  enabled,
  containerRef,
}: WelcomeCompanionProps) {
  const [enoughSpace, setEnoughSpace] = useState(false);

  useEffect(() => {
    if (!enabled) {
      setEnoughSpace(false);
      return;
    }
    const el = containerRef.current;
    if (!el) return;

    const measure = () => {
      const rect = el.getBoundingClientRect();
      // Compare against container or window height (titlebar takes ~52px)
      const w = Math.max(rect.width, window.innerWidth);
      const h = Math.max(rect.height, window.innerHeight);
      setEnoughSpace(w >= MIN_STAGE_WIDTH && h >= MIN_STAGE_HEIGHT);
    };

    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [enabled, containerRef]);

  if (!enabled || !enoughSpace) return null;

  return (
    <div className="sapira-welcome-companion-slot" aria-hidden="true">
      <img
        className="sapira-welcome-companion-img"
        src="./welcome-assets/Bass-Welcome-small.webp"
        alt=""
        draggable={false}
        decoding="async"
      />
    </div>
  );
});
