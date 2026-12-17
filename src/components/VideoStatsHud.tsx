import { useEffect, useState } from 'react';
import { formatFileSize, formatTime } from '../utils/format';

interface VideoStatsHudProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  visible: boolean;
  trackName: string;
  fileSize?: number;
  playbackRate: number;
  zoom: number;
  rotation: number;
  nightVoiceBoost: boolean;
  engineRoute?: string;
}

interface LiveStats {
  width: number;
  height: number;
  totalFrames: number;
  droppedFrames: number;
  fpsEstimate: number;
  currentTime: number;
  duration: number;
}

export function VideoStatsHud({
  videoRef,
  visible,
  trackName,
  fileSize,
  playbackRate,
  zoom,
  rotation,
  nightVoiceBoost,
  engineRoute,
}: VideoStatsHudProps) {
  const [stats, setStats] = useState<LiveStats>({
    width: 0,
    height: 0,
    totalFrames: 0,
    droppedFrames: 0,
    fpsEstimate: 0,
    currentTime: 0,
    duration: 0,
  });

  useEffect(() => {
    if (!visible) return;
    let prevFrames = 0;
    let prevTs = performance.now();

    const sample = () => {
      const v = videoRef.current;
      if (!v) return;
      const now = performance.now();
      const q = typeof v.getVideoPlaybackQuality === 'function' ? v.getVideoPlaybackQuality() : null;
      const totalFrames = q?.totalVideoFrames ?? 0;
      const droppedFrames = q?.droppedVideoFrames ?? 0;
      const dt = (now - prevTs) / 1000;
      let fpsEstimate = 0;
      if (dt > 0.25 && totalFrames >= prevFrames && !v.paused) {
        fpsEstimate = Math.round(((totalFrames - prevFrames) / dt) * 10) / 10;
      }
      prevFrames = totalFrames;
      prevTs = now;

      setStats({
        width: v.videoWidth || 0,
        height: v.videoHeight || 0,
        totalFrames,
        droppedFrames,
        fpsEstimate,
        currentTime: v.currentTime || 0,
        duration: Number.isFinite(v.duration) ? v.duration : 0,
      });
    };

    sample();
    const id = window.setInterval(sample, 650);
    return () => window.clearInterval(id);
  }, [visible, videoRef]);

  if (!visible) return null;

  const aspect =
    stats.width > 0 && stats.height > 0
      ? (stats.width / stats.height).toFixed(2)
      : '—';

  return (
    <aside className="video-stats-hud" aria-label="Video Stats HUD">
      <div className="vsh-head">
        <span>SAPIRA ADAPTIVE ENGINE · HUD</span>
        {nightVoiceBoost && <span className="vsh-badge">NIGHT DRC</span>}
      </div>
      <div className="vsh-file" title={trackName}>{trackName}</div>
      <div className="vsh-grid">
        {engineRoute ? (
          <>
            <span>Engine Route</span>
            <strong>{engineRoute}</strong>
          </>
        ) : null}
        <span>Resolution</span>
        <strong>{stats.width > 0 ? `${stats.width}×${stats.height} (${aspect}:1)` : '—'}</strong>
        <span>Playback FPS</span>
        <strong>{stats.fpsEstimate > 0 ? `${stats.fpsEstimate} fps` : 'Paused / —'}</strong>
        <span>Dropped Frames</span>
        <strong className={stats.droppedFrames > 10 ? 'vsh-warn' : ''}>
          {stats.droppedFrames} / {stats.totalFrames}
        </strong>
        <span>Timecode</span>
        <strong>{formatTime(stats.currentTime)} / {formatTime(stats.duration)}</strong>
        <span>Speed · Framing</span>
        <strong>
          {playbackRate.toFixed(2)}× · {Math.round(zoom * 100)}%{rotation ? ` · ${rotation}°` : ''}
        </strong>
        {fileSize ? (
          <>
            <span>File Size</span>
            <strong>{formatFileSize(fileSize)}</strong>
          </>
        ) : null}
      </div>
    </aside>
  );
}
