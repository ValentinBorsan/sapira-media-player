import { useEffect, useState } from 'react';
import { Check, Cpu, ExternalLink, FolderOpen, RotateCcw, ShieldCheck, Sliders, X } from 'lucide-react';
import type { CodecLibrarySnapshot, SapiraEngineConfig } from '../types/media';
import { tr, type SapiraLanguage } from '../utils/i18n';

interface CodecLibraryModalProps {
  open: boolean;
  language: SapiraLanguage;
  onClose: () => void;
}

export function CodecLibraryModal({ open, language, onClose }: CodecLibraryModalProps) {
  const [snapshot, setSnapshot] = useState<CodecLibrarySnapshot | null>(null);
  const [tab, setTab] = useState<'video' | 'audio' | 'engine'>('video');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !window.sapira?.getCodecLibrary) return;
    let active = true;
    void window.sapira
      .getCodecLibrary()
      .then((res) => {
        if (active && res) setSnapshot(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [open, onClose]);

  const applyPatch = async (patch: Partial<SapiraEngineConfig>) => {
    if (!window.sapira?.setEngineConfig) return;
    setSaving(true);
    try {
      const updated = await window.sapira.setEngineConfig(patch);
      if (updated) setSnapshot(updated);
    } finally {
      setSaving(false);
    }
  };

  const handlePickCustomFfmpeg = async () => {
    if (!window.sapira?.pickCustomFfmpeg) return;
    setSaving(true);
    try {
      const updated = await window.sapira.pickCustomFfmpeg();
      if (updated) setSnapshot(updated);
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  const cfg = snapshot?.config;

  return (
    <div className="modal-backdrop" onClick={onClose} onKeyDown={(e) => e.stopPropagation()}>
      <div
        className="plugins-modal-shell codec-lib-shell"
        role="dialog"
        aria-modal="true"
        aria-label="Sapira Codec Library"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="plugins-modal-header">
          <div className="plugins-header-brand">
            <div className="plugins-header-icon">
              <Cpu size={19} />
            </div>
            <div>
              <div className="plugins-header-title-row">
                <h2>Sapira Codec Library</h2>
                <span className="plugins-count-pill">ADAPTIVE ENGINE v2.1</span>
              </div>
              <p className="library-subtitle">
                {tr(language, {
                  ro: 'Alege codecurile Video & Audio preferate, profilul de performanță sau un pachet FFmpeg custom',
                  en: 'Choose preferred Video & Audio codecs, performance profile, or a custom FFmpeg codec pack',
                  it: 'Scegli i codec Video & Audio preferiti, il profilo o un pacchetto FFmpeg personalizzato',
                })}
              </p>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </header>

        <div className="plugins-filter-bar" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'video'}
            className={`plugins-filter-pill ${tab === 'video' ? 'is-active' : ''}`}
            onClick={() => setTab('video')}
          >
            {tr(language, { ro: 'Codecuri Video', en: 'Video Codecs', it: 'Codec Video' })}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'audio'}
            className={`plugins-filter-pill ${tab === 'audio' ? 'is-active' : ''}`}
            onClick={() => setTab('audio')}
          >
            {tr(language, { ro: 'Codecuri Audio', en: 'Audio Codecs', it: 'Codec Audio' })}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'engine'}
            className={`plugins-filter-pill ${tab === 'engine' ? 'is-active' : ''}`}
            onClick={() => setTab('engine')}
          >
            <Sliders size={12} />
            <span>{tr(language, { ro: 'Profil & FFmpeg Custom', en: 'Profile & Custom FFmpeg', it: 'Profilo e FFmpeg' })}</span>
          </button>
        </div>

        <div className="plugins-grid-scroll">
          {!snapshot ? (
            <div className="pptx-empty" style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '28px 0' }}>
              {tr(language, {
                ro: 'Se detectează biblioteca de codecuri hardware…',
                en: 'Scanning hardware codec library…',
                it: 'Scansione libreria codec hardware…',
              })}
            </div>
          ) : tab === 'video' ? (
            snapshot.videoCodecs.map((codec) => {
              const selected = cfg?.videoCodec === codec.id;
              return (
                <article
                  key={codec.id}
                  className={`plugin-card codec-card ${selected ? 'is-enabled' : ''} ${!codec.available ? 'is-unavailable' : ''}`}
                >
                  <div className="plugin-card-head">
                    <div className="codec-tier-badge">{codec.tier.toUpperCase()}</div>
                    <div className="plugin-head-meta">
                      <div className="plugin-title-row">
                        <strong>{codec.name}</strong>
                        <span className="library-ext-tag">{codec.id}</span>
                      </div>
                      <span className="tv-channel-note">{codec.note}</span>
                    </div>
                  </div>
                  <div className="plugin-card-foot">
                    <span className={codec.available ? 'tv-live-tag' : 'tv-channel-note'}>
                      {codec.available
                        ? tr(language, { ro: '● DISPONIBIL', en: '● AVAILABLE', it: '● DISPONIBILE' })
                        : tr(language, { ro: '○ INDISPONIBIL PE SISTEM', en: '○ NOT AVAILABLE', it: '○ NON DISPONIBILE' })}
                    </span>
                    <button
                      type="button"
                      disabled={!codec.available || saving || selected}
                      className={`library-btn ${selected ? 'primary' : ''}`}
                      onClick={() => void applyPatch({ videoCodec: codec.id })}
                    >
                      {selected ? <Check size={12} /> : null}
                      <span>
                        {selected
                          ? tr(language, { ro: 'Activ', en: 'Active', it: 'Attivo' })
                          : tr(language, { ro: 'Selectează', en: 'Select', it: 'Seleziona' })}
                      </span>
                    </button>
                  </div>
                </article>
              );
            })
          ) : tab === 'audio' ? (
            snapshot.audioCodecs.map((codec) => {
              const selected = cfg?.audioCodec === codec.id;
              return (
                <article
                  key={codec.id}
                  className={`plugin-card codec-card ${selected ? 'is-enabled' : ''} ${!codec.available ? 'is-unavailable' : ''}`}
                >
                  <div className="plugin-card-head">
                    <div className="codec-tier-badge">{codec.tier.toUpperCase()}</div>
                    <div className="plugin-head-meta">
                      <div className="plugin-title-row">
                        <strong>{codec.name}</strong>
                        <span className="library-ext-tag">{codec.id}</span>
                      </div>
                      <span className="tv-channel-note">{codec.note}</span>
                    </div>
                  </div>
                  <div className="plugin-card-foot">
                    <span className={codec.available ? 'tv-live-tag' : 'tv-channel-note'}>
                      {codec.available
                        ? tr(language, { ro: '● DISPONIBIL', en: '● AVAILABLE', it: '● DISPONIBILE' })
                        : tr(language, { ro: '○ INDISPONIBIL', en: '○ NOT AVAILABLE', it: '○ NON DISPONIBILE' })}
                    </span>
                    <button
                      type="button"
                      disabled={!codec.available || saving || selected}
                      className={`library-btn ${selected ? 'primary' : ''}`}
                      onClick={() => void applyPatch({ audioCodec: codec.id })}
                    >
                      {selected ? <Check size={12} /> : null}
                      <span>
                        {selected
                          ? tr(language, { ro: 'Activ', en: 'Active', it: 'Attivo' })
                          : tr(language, { ro: 'Selectează', en: 'Select', it: 'Seleziona' })}
                      </span>
                    </button>
                  </div>
                </article>
              );
            })
          ) : (
            <div className="codec-engine-panel">
              <div className="codec-panel-group">
                <div className="vrec-clips-title">
                  {tr(language, { ro: 'Profil Performanță & Calitate', en: 'Performance & Quality Profile', it: 'Profilo Prestazioni e Qualità' })}
                </div>
                <div className="codec-profile-row">
                  {(
                    [
                      ['auto', tr(language, { ro: 'Auto Adaptive', en: 'Auto Adaptive', it: 'Auto Adattivo' }), '4K 16M · 1080p 8.5M'],
                      ['studio', tr(language, { ro: 'Studio Max', en: 'Studio Max', it: 'Studio Max' }), '+35% Bitrate · Calitate Maximă'],
                      ['eco', tr(language, { ro: 'Eco Battery', en: 'Eco Battery', it: 'Eco Batteria' }), '-40% Bitrate · Consum Redus'],
                    ] as const
                  ).map(([id, label, desc]) => (
                    <button
                      key={id}
                      type="button"
                      className={`codec-profile-card ${cfg?.profile === id ? 'is-active' : ''}`}
                      onClick={() => void applyPatch({ profile: id })}
                    >
                      <strong>{label}</strong>
                      <span>{desc}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="codec-panel-group">
                <div className="vrec-clips-title">
                  {tr(language, { ro: 'Procesare Inteligentă Engine', en: 'Smart Engine Processing', it: 'Elaborazione Motore' })}
                </div>
                <label className="codec-toggle-row">
                  <span>
                    <strong>HDR10 / HLG → SDR Tone Mapping</strong>
                    <small>
                      {tr(language, {
                        ro: 'Conversie de culoare Hable pentru filme 4K HDR pe ecrane SDR',
                        en: 'Hable color tone-mapping for 4K HDR movies on SDR displays',
                        it: 'Tone-mapping colore Hable per film 4K HDR su schermi SDR',
                      })}
                    </small>
                  </span>
                  <input
                    type="checkbox"
                    checked={cfg?.hdrTonemap !== false}
                    onChange={(e) => void applyPatch({ hdrTonemap: e.target.checked })}
                  />
                </label>
                <label className="codec-toggle-row">
                  <span>
                    <strong>Cinema 5.1 / 7.1 → Stereo Downmix</strong>
                    <small>
                      {tr(language, {
                        ro: 'Păstrează dialogurile clare (canal central) la filme cu AC3 / DTS / TrueHD',
                        en: 'Keeps center dialogue clear on AC3 / DTS / TrueHD surround movies',
                        it: 'Mantiene chiari i dialoghi centrali sui film surround AC3 / DTS / TrueHD',
                      })}
                    </small>
                  </span>
                  <input
                    type="checkbox"
                    checked={cfg?.cinemaDownmix !== false}
                    onChange={(e) => void applyPatch({ cinemaDownmix: e.target.checked })}
                  />
                </label>
              </div>

              <div className="codec-panel-group">
                <div className="vrec-clips-title">
                  {tr(language, { ro: 'Pachet Codecuri Extern (Custom FFmpeg)', en: 'External Codec Pack (Custom FFmpeg)', it: 'Pacchetto Codec Esterno (FFmpeg)' })}
                </div>
                <div className="codec-ffmpeg-box">
                  <code>{snapshot.ffmpegPath || 'FFmpeg not detected'}</code>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button type="button" className="library-btn primary" onClick={() => void handlePickCustomFfmpeg()}>
                      <FolderOpen size={13} />
                      <span>{tr(language, { ro: 'Alege binar FFmpeg…', en: 'Pick FFmpeg binary…', it: 'Scegli binario FFmpeg…' })}</span>
                    </button>
                    {cfg?.customFfmpegPath && (
                      <button
                        type="button"
                        className="library-btn"
                        onClick={() => void applyPatch({ customFfmpegPath: null })}
                      >
                        <RotateCcw size={13} />
                        <span>{tr(language, { ro: 'Reset', en: 'Reset', it: 'Ripristina' })}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        <footer className="plugins-footer" style={{ justifyContent: 'space-between' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
            <ShieldCheck size={14} style={{ color: 'var(--accent)', flexShrink: 0 }} />
            <span>
              {tr(language, {
                ro: 'Sapira Adaptive Engine v2.0 · Fallback automat GPU → CPU activ.',
                en: 'Sapira Adaptive Engine v2.0 · Automatic GPU → CPU fallback active.',
                it: 'Sapira Adaptive Engine v2.0 · Fallback automatico GPU → CPU attivo.',
              })}
            </span>
          </span>
          <a
            href={`https://sapiraplayer.com/${language}/guide/#engine`}
            target="_blank"
            rel="noopener noreferrer"
            className="library-btn"
            style={{ textDecoration: 'none' }}
          >
            <span>{tr(language, { ro: 'Ghid', en: 'Guide', it: 'Guida' })}</span>
            <ExternalLink size={12} />
          </a>
        </footer>
      </div>
    </div>
  );
}
