import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Captions,
  Check,
  Download,
  Film,
  Globe,
  KeyRound,
  ListOrdered,
  Loader2,
  Mic,
  Repeat,
  Scissors,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  OnlineSubtitleResult,
  ProbedChapter,
  SubtitleCue,
  VideoAdjustments,
} from '../types/media';
import {
  captionColorHex,
  captionFontFamily,
  type CinemaPlusSettings,
  defaultCinemaSettings,
  PICTURE_PRESETS,
  type PicturePresetId,
} from '../utils/cinemaPlus';
import { formatTime } from '../utils/format';
import { tr, type SapiraLanguage } from '../utils/i18n';
import { parseSubtitles } from '../utils/subtitles';
import { PanelModal, PanelSegmented, PanelTabs, type PanelTabItem } from './SapiraPanelKit';

interface CinemaPlusModalProps {
  open: boolean;
  language: SapiraLanguage;
  currentTime: number;
  duration: number;
  settings: CinemaPlusSettings;
  primaryCues: SubtitleCue[];
  primaryOffset: number;
  secondaryCues: SubtitleCue[];
  secondaryName: string | null;
  secondaryOffset: number;
  embeddedChapters: ProbedChapter[];
  manualChapters: ProbedChapter[];
  videoZoom?: number;
  videoRotation?: number;
  videoMirror?: boolean;
  videoFlipY?: boolean;
  isUltrawideCrop?: boolean;
  nightVoiceBoost?: boolean;
  contactSheetBusy?: boolean;
  onChangeZoom?: (zoom: number) => void;
  onRotateVideo?: () => void;
  onToggleMirror?: () => void;
  onToggleFlipY?: () => void;
  onToggleUltrawide?: () => void;
  onResetFraming?: () => void;
  onStepFrame?: (delta: number) => void;
  onCaptureSnapshot?: () => void;
  onGenerateContactSheet?: () => void;
  onToggleNightVoiceBoost?: () => void;
  onOpenVideoEditor?: () => void;
  onClose: () => void;
  onChangeSettings: (next: CinemaPlusSettings) => void;
  onApplyPicturePreset: (
    preset: Exclude<PicturePresetId, 'custom'>,
    values: Pick<VideoAdjustments, 'brightness' | 'contrast' | 'saturation'>
  ) => void;
  onLoadPrimarySubtitle: () => void;
  onSetPrimarySubtitle?: (cues: SubtitleCue[], name: string) => void;
  activeMediaName?: string | null;
  activeMediaPath?: string | null;
  onPrimaryOffsetChange: (offset: number) => void;
  onSetSecondarySubtitle: (cues: SubtitleCue[], name: string | null) => void;
  onSecondaryOffsetChange: (offset: number) => void;
  onAddManualChapter: (title: string) => void;
  onRemoveManualChapter: (start: number) => void;
  onSeekTo: (time: number) => void;
  onLoopCue: (start: number, end: number) => void;
}

type CinemaTab = 'subtitles' | 'online' | 'picture' | 'chapters' | 'dialogue';

const ONLINE_SUB_LANGS = [
  { code: 'ro', label: 'RO' },
  { code: 'en', label: 'EN' },
  { code: 'it', label: 'IT' },
  { code: 'fr', label: 'FR' },
  { code: 'es', label: 'ES' },
  { code: 'de', label: 'DE' },
];

function quickCleanTitle(name: string): string {
  return name
    .replace(/\.[a-z0-9]{2,4}$/i, '')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/[._]+/g, ' ')
    .replace(
      /\b(2160p|1080p|720p|480p|4k|uhd|hdr10?|bluray|bdrip|web-?dl|webrip|hdtv|remux|x264|x265|hevc|av1|aac|ac3|dts|10bit)\b.*$/i,
      ''
    )
    .replace(/\s+/g, ' ')
    .trim();
}

export function CinemaPlusModal({
  open,
  language,
  currentTime,
  duration,
  settings,
  primaryCues,
  primaryOffset,
  secondaryCues,
  secondaryName,
  secondaryOffset,
  embeddedChapters,
  manualChapters,
  videoZoom = 1,
  videoRotation = 0,
  videoMirror = false,
  videoFlipY = false,
  isUltrawideCrop = false,
  nightVoiceBoost = false,
  contactSheetBusy = false,
  onChangeZoom,
  onRotateVideo,
  onToggleMirror,
  onToggleFlipY,
  onToggleUltrawide,
  onResetFraming,
  onStepFrame,
  onCaptureSnapshot,
  onGenerateContactSheet,
  onToggleNightVoiceBoost,
  onOpenVideoEditor,
  onClose,
  onChangeSettings,
  onApplyPicturePreset,
  onLoadPrimarySubtitle,
  onSetPrimarySubtitle,
  activeMediaName,
  activeMediaPath,
  onPrimaryOffsetChange,
  onSetSecondarySubtitle,
  onSecondaryOffsetChange,
  onAddManualChapter,
  onRemoveManualChapter,
  onSeekTo,
  onLoopCue,
}: CinemaPlusModalProps) {
  const [tab, setTab] = useState<CinemaTab>('subtitles');
  const [chapterTitle, setChapterTitle] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchTrack, setSearchTrack] = useState<'primary' | 'secondary'>('primary');
  const [syncPickedCue, setSyncPickedCue] = useState<SubtitleCue | null>(null);
  const secondSubInputRef = useRef<HTMLInputElement | null>(null);

  // Online Subtitles state
  const [onlineQuery, setOnlineQuery] = useState('');
  const [onlineLang, setOnlineLang] = useState<string>(language);
  const [onlineResults, setOnlineResults] = useState<OnlineSubtitleResult[]>([]);
  const [onlineLoading, setOnlineLoading] = useState(false);
  const [onlineSearched, setOnlineSearched] = useState(false);
  const [onlineHash, setOnlineHash] = useState<string | null>(null);
  const [onlineWarnings, setOnlineWarnings] = useState<string[]>([]);
  const [onlineMessage, setOnlineMessage] = useState<{ text: string; isError?: boolean } | null>(null);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [saveAlongside, setSaveAlongside] = useState(true);
  const [showApiKeyBox, setShowApiKeyBox] = useState(false);
  const [osApiKey, setOsApiKey] = useState('');
  const [hasOsApiKey, setHasOsApiKey] = useState(false);
  const [apiKeySaved, setApiKeySaved] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (activeMediaName) {
      setOnlineQuery((prev) => (prev ? prev : quickCleanTitle(activeMediaName)));
    }
    setOnlineLang(language);
    if (window.sapira?.getOnlineSubtitlesConfig) {
      void window.sapira.getOnlineSubtitlesConfig().then((cfg) => {
        const key = cfg?.openSubtitlesApiKey || '';
        setOsApiKey(key);
        setHasOsApiKey(Boolean(key));
      });
    }
  }, [open, activeMediaName, language]);

  const handleOnlineSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!window.sapira?.searchOnlineSubtitles) return;
    const q = onlineQuery.trim();
    if (!q && !activeMediaPath) return;
    setOnlineLoading(true);
    setOnlineMessage(null);
    setOnlineWarnings([]);
    try {
      const res = await window.sapira.searchOnlineSubtitles({
        query: q,
        filePath: activeMediaPath || undefined,
        language: onlineLang,
      });
      setOnlineResults(res.results || []);
      setOnlineHash(res.movieHash || null);
      setHasOsApiKey(Boolean(res.hasOpenSubtitlesKey));
      setOnlineWarnings(res.warnings || []);
      setOnlineSearched(true);
    } catch {
      setOnlineMessage({
        text: tr(language, {
          ro: 'Nu am putut interoga serverele de subtitrări.',
          en: 'Could not reach subtitle servers.',
          it: 'Impossibile contattare i server sottotitoli.',
        }),
        isError: true,
      });
    } finally {
      setOnlineLoading(false);
    }
  };

  const handleDownloadOnlineSub = async (
    item: OnlineSubtitleResult,
    target: 'primary' | 'secondary'
  ) => {
    if (!window.sapira?.downloadOnlineSubtitle) return;
    const key = `${item.provider}:${item.id}:${target}`;
    setDownloadingKey(key);
    setOnlineMessage(null);
    try {
      const res = await window.sapira.downloadOnlineSubtitle({
        provider: item.provider,
        id: item.id,
        fileId: item.fileId,
        language: item.language || onlineLang,
        videoPath: activeMediaPath || undefined,
        saveAlongside: saveAlongside && Boolean(activeMediaPath),
      });
      if (!res.ok || !res.content) {
        setOnlineMessage({
          text:
            res.error ||
            tr(language, {
              ro: 'Descărcarea subtitrării a eșuat.',
              en: 'Subtitle download failed.',
              it: 'Download del sottotitolo non riuscito.',
            }),
          isError: true,
        });
        return;
      }
      const cues = parseSubtitles(res.content);
      if (cues.length === 0) {
        setOnlineMessage({
          text: tr(language, {
            ro: 'Fișierul descărcat nu conține linii valide de subtitrare.',
            en: 'Downloaded file has no valid subtitle cues.',
            it: 'Il file scaricato non contiene sottotitoli validi.',
          }),
          isError: true,
        });
        return;
      }
      const subName = res.name || `${item.release || item.title}.srt`;
      if (target === 'secondary') {
        onSetSecondarySubtitle(cues, subName);
      } else if (onSetPrimarySubtitle) {
        onSetPrimarySubtitle(cues, subName);
      }
      setOnlineMessage({
        text: res.savedPath
          ? tr(language, {
              ro: `Încărcat (${cues.length} linii) și salvat lângă film.`,
              en: `Loaded (${cues.length} lines) and saved alongside video.`,
              it: `Caricato (${cues.length} righe) e salvato accanto al video.`,
            })
          : tr(language, {
              ro: `Subtitrare încărcată (${cues.length} linii).`,
              en: `Subtitle loaded (${cues.length} lines).`,
              it: `Sottotitolo caricato (${cues.length} righe).`,
            }),
      });
    } catch {
      setOnlineMessage({
        text: tr(language, {
          ro: 'Eroare la descărcare.',
          en: 'Download error.',
          it: 'Errore durante il download.',
        }),
        isError: true,
      });
    } finally {
      setDownloadingKey(null);
    }
  };

  const handleSaveApiKey = async () => {
    if (!window.sapira?.saveOnlineSubtitlesConfig) return;
    const saved = await window.sapira.saveOnlineSubtitlesConfig({ openSubtitlesApiKey: osApiKey });
    setOsApiKey(saved.openSubtitlesApiKey);
    setHasOsApiKey(Boolean(saved.openSubtitlesApiKey));
    setApiKeySaved(true);
    setTimeout(() => setApiKeySaved(false), 1800);
  };

  const searchResults = useMemo(() => {
    const cues = searchTrack === 'secondary' ? secondaryCues : primaryCues;
    const offset = searchTrack === 'secondary' ? secondaryOffset : primaryOffset;
    const q = searchQuery.trim().toLowerCase();
    const words = q.split(/\s+/).filter(Boolean);
    const matches = words.length
      ? cues.filter((c) => words.every((w) => c.text.toLowerCase().includes(w)))
      : cues;
    return matches.slice(0, 80).map((cue) => ({
      cue,
      effectiveStart: Math.max(0, cue.start + offset),
      effectiveEnd: Math.max(0.5, cue.end + offset),
    }));
  }, [primaryCues, secondaryCues, primaryOffset, secondaryOffset, searchQuery, searchTrack]);

  if (!open) return null;

  const handleSecondSubFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseSubtitles(text);
      if (parsed.length > 0) {
        onSetSecondarySubtitle(parsed, file.name);
      }
    } catch {
      // ignore
    }
  };

  const cinemaTabItems: Array<PanelTabItem<CinemaTab>> = [
    {
      id: 'subtitles',
      label: tr(language, { ro: 'Subtitrări', en: 'Subtitles', it: 'Sottotitoli' }),
      icon: <Captions size={14} />,
    },
    ...(window.sapira?.searchOnlineSubtitles
      ? [
          {
            id: 'online' as const,
            label: tr(language, { ro: 'Online', en: 'Online', it: 'Online' }),
            icon: <Globe size={14} />,
          },
        ]
      : []),
    {
      id: 'picture',
      label: tr(language, { ro: 'Imagine și zoom', en: 'Picture & Zoom', it: 'Immagine e Zoom' }),
      icon: <Film size={14} />,
    },
    {
      id: 'chapters',
      label: tr(language, { ro: 'Capitole', en: 'Chapters', it: 'Capitoli' }),
      icon: <ListOrdered size={14} />,
      badge: embeddedChapters.length + manualChapters.length,
    },
    {
      id: 'dialogue',
      label: tr(language, { ro: 'Dialog și sincronizare', en: 'Dialogue & Sync', it: 'Dialoghi e Sync' }),
      icon: <Search size={14} />,
    },
  ];

  const previewPositionStyle: React.CSSProperties =
    settings.position === 'top'
      ? { top: '12%', bottom: 'auto' }
      : settings.position === 'middle'
        ? { top: '50%', bottom: 'auto', transform: 'translateY(-50%)' }
        : { top: 'auto', bottom: '12%' };

  return (
    <PanelModal
      open={open}
      title="Cinema Plus"
      subtitle={tr(language, {
        ro: 'Imagine, subtitrări și redare video',
        en: 'Picture, subtitles, and video playback',
        it: 'Immagine, sottotitoli e riproduzione video',
      })}
      ariaLabel="Cinema Plus"
      onClose={onClose}
      headerActions={
        onOpenVideoEditor ? (
          <button
            type="button"
            className="sp-btn is-sm is-selected"
            onClick={() => {
              onClose();
              onOpenVideoEditor();
            }}
          >
            <Scissors size={13} />
            <span>{tr(language, { ro: 'Editor video', en: 'Video editor', it: 'Editor video' })}</span>
          </button>
        ) : undefined
      }
      tabs={
        <PanelTabs
          items={cinemaTabItems}
          activeId={tab}
          ariaLabel="Cinema Plus"
          onSelect={setTab}
        />
      }
      footer={
        <>
          <span>
            {tr(language, {
              ro: 'Formate de subtitrare: SRT · VTT · ASS · SSA',
              en: 'Subtitle formats: SRT · VTT · ASS · SSA',
              it: 'Formati sottotitoli: SRT · VTT · ASS · SSA',
            })}
          </span>
          <button type="button" className="sp-btn is-sm" onClick={onClose}>
            {tr(language, { ro: 'Închide', en: 'Close', it: 'Chiudi' })}
          </button>
        </>
      }
    >
      <input
        ref={secondSubInputRef}
        type="file"
        accept=".srt,.vtt,.ass,.ssa"
        hidden
        onChange={handleSecondSubFile}
      />

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {tab === 'subtitles' && (
          <div className="sp-cinema-grid">
            {/* Left column: Tracks & Style */}
            <div>
              <section className="sp-section">
                <h2 className="sp-section-title">
                  {tr(language, { ro: 'Piste', en: 'Tracks', it: 'Tracce' })}
                </h2>

                <div className="sp-track-card">
                  <div style={{ minWidth: 0 }}>
                    <strong>
                      {tr(language, { ro: 'Subtitrare principală', en: 'Primary subtitle', it: 'Sottotitolo principale' })}
                    </strong>
                    <small>
                      {primaryCues.length > 0
                        ? `${primaryCues.length} ${tr(language, { ro: 'replici încărcate', en: 'cues loaded', it: 'righe caricate' })}`
                        : tr(language, { ro: 'Niciun fișier încărcat', en: 'No file loaded', it: 'Nessun file caricato' })}
                    </small>
                  </div>
                  <button type="button" className="sp-btn is-sm is-primary" onClick={onLoadPrimarySubtitle}>
                    <Upload size={13} />
                    <span>{tr(language, { ro: 'Încarcă', en: 'Load', it: 'Carica' })}</span>
                  </button>
                </div>

                <div className="sp-track-card">
                  <div style={{ minWidth: 0 }}>
                    <strong>
                      {tr(language, { ro: 'Subtitrare secundară', en: 'Secondary subtitle', it: 'Sottotitolo secondario' })}
                    </strong>
                    <small>
                      {secondaryName
                        ? `${secondaryName} (${secondaryCues.length})`
                        : tr(language, { ro: 'Opțională · bilingv', en: 'Optional · bilingual', it: 'Opzionale · bilingue' })}
                    </small>
                  </div>
                  <div style={{ display: 'inline-flex', gap: 6, flexShrink: 0 }}>
                    <button
                      type="button"
                      className="sp-btn is-sm"
                      onClick={() => secondSubInputRef.current?.click()}
                    >
                      <Upload size={13} />
                      <span>{tr(language, { ro: 'Încarcă', en: 'Load', it: 'Carica' })}</span>
                    </button>
                    {secondaryCues.length > 0 && (
                      <button
                        type="button"
                        className="sp-btn is-sm is-danger"
                        onClick={() => onSetSecondarySubtitle([], null)}
                        aria-label={tr(language, { ro: 'Elimină subtitrarea secundară', en: 'Remove secondary subtitle', it: 'Rimuovi sottotitolo secondario' })}
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
              </section>

              <section className="sp-section">
                <h2 className="sp-section-title">
                  {tr(language, { ro: 'Stil', en: 'Style', it: 'Stile' })}
                </h2>

                <div className="sp-two" style={{ marginBottom: 14 }}>
                  <div className="sp-field">
                    <div className="sp-field-top">
                      <span>{tr(language, { ro: 'Mărime', en: 'Size', it: 'Dimensione' })}</span>
                      <span className="sp-value">{settings.scalePct}%</span>
                    </div>
                    <input
                      type="range"
                      min={75}
                      max={175}
                      step={5}
                      value={settings.scalePct}
                      onChange={(e) =>
                        onChangeSettings({ ...settings, scalePct: Number(e.target.value) })
                      }
                    />
                  </div>

                  <div className="sp-field">
                    <div className="sp-field-top">
                      <span>{tr(language, { ro: 'Fundal', en: 'Backdrop', it: 'Sfondo' })}</span>
                      <span className="sp-value">{settings.bgOpacity}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={settings.bgOpacity}
                      onChange={(e) =>
                        onChangeSettings({ ...settings, bgOpacity: Number(e.target.value) })
                      }
                    />
                  </div>
                </div>

                <div className="sp-field">
                  <div className="sp-field-top">
                    <span>{tr(language, { ro: 'Culoare', en: 'Color', it: 'Colore' })}</span>
                  </div>
                  <PanelSegmented
                    value={settings.color}
                    ariaLabel={tr(language, { ro: 'Culoare subtitrare', en: 'Subtitle color', it: 'Colore sottotitoli' })}
                    options={[
                      { id: 'white', label: tr(language, { ro: 'Alb', en: 'White', it: 'Bianco' }) },
                      { id: 'yellow', label: tr(language, { ro: 'Galben', en: 'Yellow', it: 'Giallo' }) },
                      { id: 'cyan', label: 'Cyan' },
                    ]}
                    onChange={(color) => onChangeSettings({ ...settings, color })}
                  />
                </div>

                <div className="sp-field">
                  <div className="sp-field-top">
                    <span>Font</span>
                  </div>
                  <PanelSegmented
                    value={settings.font}
                    ariaLabel="Font"
                    options={[
                      { id: 'sans', label: 'Sans' },
                      { id: 'serif', label: 'Serif' },
                      { id: 'mono', label: 'Mono' },
                    ]}
                    onChange={(font) => onChangeSettings({ ...settings, font })}
                  />
                </div>

                <div className="sp-field">
                  <div className="sp-field-top">
                    <span>{tr(language, { ro: 'Poziție', en: 'Position', it: 'Posizione' })}</span>
                  </div>
                  <PanelSegmented
                    value={settings.position}
                    ariaLabel={tr(language, { ro: 'Poziție subtitrare', en: 'Subtitle position', it: 'Posizione sottotitoli' })}
                    options={[
                      { id: 'bottom', label: tr(language, { ro: 'Jos', en: 'Bottom', it: 'In basso' }) },
                      { id: 'middle', label: tr(language, { ro: 'Centru', en: 'Middle', it: 'Centro' }) },
                      { id: 'top', label: tr(language, { ro: 'Sus', en: 'Top', it: 'In alto' }) },
                    ]}
                    onChange={(position) => onChangeSettings({ ...settings, position })}
                  />
                </div>
              </section>
            </div>

            {/* Right column: Live 16:10 Frame Preview & Track Sync */}
            <div>
              <section className="sp-section">
                <h2 className="sp-section-title">
                  {tr(language, { ro: 'Previzualizare', en: 'Preview', it: 'Anteprima' })}
                </h2>
                <div className="sp-sub-preview">
                  <div
                    className="sp-sub-caption"
                    style={{
                      ...previewPositionStyle,
                      color: captionColorHex(settings.color),
                      backgroundColor: `rgba(4, 6, 12, ${settings.bgOpacity / 100})`,
                      fontFamily: captionFontFamily(settings.font),
                      fontSize: `${Math.round((20 * settings.scalePct) / 100)}px`,
                    }}
                  >
                    {tr(language, {
                      ro: 'O clipă care rămâne în memorie.',
                      en: 'A moment that stays in memory.',
                      it: 'Un istante che resta nella memoria.',
                    })}
                  </div>
                </div>
                <div className="sp-preview-note">
                  <span>
                    {tr(language, { ro: 'Exemplu de subtitrare', en: 'Subtitle preview', it: 'Esempio sottotitolo' })}
                  </span>
                  <button
                    type="button"
                    className="sp-btn is-sm is-ghost"
                    onClick={() =>
                      onChangeSettings({ ...defaultCinemaSettings(), picture: settings.picture })
                    }
                  >
                    {tr(language, { ro: 'Resetează stilul', en: 'Reset style', it: 'Ripristina stile' })}
                  </button>
                </div>
              </section>

              <section className="sp-section">
                <h2 className="sp-section-title">
                  {tr(language, { ro: 'Sincronizare piste', en: 'Track synchronization', it: 'Sincronizzazione tracce' })}
                </h2>

                <div className="sp-field">
                  <div className="sp-field-top">
                    <span>{tr(language, { ro: 'Pista principală', en: 'Primary track', it: 'Traccia principale' })}</span>
                    <span className="sp-value">
                      {primaryOffset >= 0 ? `+${primaryOffset.toFixed(1)} s` : `${primaryOffset.toFixed(1)} s`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-15}
                    max={15}
                    step={0.1}
                    value={primaryOffset}
                    onChange={(e) => onPrimaryOffsetChange(Number(e.target.value))}
                  />
                </div>

                <div className="sp-field">
                  <div className="sp-field-top">
                    <span>{tr(language, { ro: 'Pista secundară', en: 'Secondary track', it: 'Traccia secondaria' })}</span>
                    <span className="sp-value">
                      {secondaryOffset >= 0 ? `+${secondaryOffset.toFixed(1)} s` : `${secondaryOffset.toFixed(1)} s`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-15}
                    max={15}
                    step={0.1}
                    value={secondaryOffset}
                    onChange={(e) => onSecondaryOffsetChange(Number(e.target.value))}
                    disabled={secondaryCues.length === 0}
                  />
                </div>

                <button
                  type="button"
                  className="sp-btn is-sm"
                  onClick={() => {
                    onPrimaryOffsetChange(0);
                    onSecondaryOffsetChange(0);
                  }}
                >
                  {tr(language, { ro: 'Resetează decalajele', en: 'Reset delays', it: 'Azzera ritardi' })}
                </button>
              </section>
            </div>
          </div>
        )}

          {tab === 'picture' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
                {(Object.keys(PICTURE_PRESETS) as Array<Exclude<PicturePresetId, 'custom'>>).map(
                  (key) => (
                    <button
                      key={key}
                      type="button"
                      className={`drawer-chip-btn ${settings.picture === key ? 'accent' : ''}`}
                      style={{ height: 42, justifyContent: 'center', fontSize: 13 }}
                      onClick={() => {
                        onChangeSettings({ ...settings, picture: key });
                        onApplyPicturePreset(key, PICTURE_PRESETS[key]);
                      }}
                    >
                      {key.charAt(0).toUpperCase() + key.slice(1)}
                    </button>
                  )
                )}
              </div>

              {/* Zoom, Pan, Rotate, Flip & Ultrawide 21:9 */}
              <div className="cinema-sub-card">
                <div className="cinema-sub-head">
                  <span>
                    {tr(language, {
                      ro: `Încadrare & Zoom (${Math.round(videoZoom * 100)}%)`,
                      en: `Framing & Zoom (${Math.round(videoZoom * 100)}%)`,
                      it: `Inquadratura & Zoom (${Math.round(videoZoom * 100)}%)`,
                    })}
                  </span>
                  {onResetFraming && (videoZoom !== 1 || videoRotation !== 0 || videoMirror || videoFlipY || isUltrawideCrop) && (
                    <button type="button" className="drawer-chip-btn" onClick={onResetFraming}>
                      Reset
                    </button>
                  )}
                </div>
                {onChangeZoom && (
                  <input
                    type="range"
                    min={100}
                    max={250}
                    step={5}
                    value={Math.round(videoZoom * 100)}
                    onChange={(e) => onChangeZoom(Number(e.target.value) / 100)}
                    style={{ width: '100%', accentColor: 'var(--accent)' }}
                  />
                )}
                <div style={{ fontSize: 11.5, color: 'var(--text-dim)' }}>
                  {tr(language, {
                    ro: 'Când zoom-ul este peste 100%, poți trage direct imaginea cu mouse-ul (Pan).',
                    en: 'When zoom is above 100%, drag directly on the video with your mouse to pan.',
                    it: 'Oltre il 100% di zoom puoi trascinare il video con il mouse (Pan).',
                  })}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {onRotateVideo && (
                    <button type="button" className={`drawer-chip-btn ${videoRotation !== 0 ? 'accent' : ''}`} onClick={onRotateVideo}>
                      {tr(language, { ro: `Rotire (${videoRotation}°)`, en: `Rotate (${videoRotation}°)`, it: `Ruota (${videoRotation}°)` })}
                    </button>
                  )}
                  {onToggleMirror && (
                    <button type="button" className={`drawer-chip-btn ${videoMirror ? 'accent' : ''}`} onClick={onToggleMirror}>
                      Flip H
                    </button>
                  )}
                  {onToggleFlipY && (
                    <button type="button" className={`drawer-chip-btn ${videoFlipY ? 'accent' : ''}`} onClick={onToggleFlipY}>
                      Flip V
                    </button>
                  )}
                  {onToggleUltrawide && (
                    <button type="button" className={`drawer-chip-btn ${isUltrawideCrop ? 'accent' : ''}`} onClick={onToggleUltrawide}>
                      21:9 De-Letterbox
                    </button>
                  )}
                </div>
              </div>

              {/* Frame-by-Frame & Snapshot Studio */}
              <div className="cinema-sub-card">
                <div className="cinema-sub-head">
                  <span>
                    {tr(language, {
                      ro: 'Cadru cu cadru & Snapshot Studio',
                      en: 'Frame-by-Frame & Snapshot Studio',
                      it: 'Fotogramma per fotogramma & Snapshot',
                    })}
                  </span>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {onStepFrame && (
                    <>
                      <button type="button" className="drawer-chip-btn" onClick={() => onStepFrame(-1)} title=",">
                        ◀ -1 Frame (,)
                      </button>
                      <button type="button" className="drawer-chip-btn" onClick={() => onStepFrame(1)} title=".">
                        +1 Frame (.) ▶
                      </button>
                    </>
                  )}
                  {onCaptureSnapshot && (
                    <button type="button" className="drawer-chip-btn accent" onClick={onCaptureSnapshot}>
                      Snapshot PNG
                    </button>
                  )}
                  {onGenerateContactSheet && (
                    <button
                      type="button"
                      className="drawer-chip-btn"
                      disabled={contactSheetBusy}
                      onClick={onGenerateContactSheet}
                    >
                      {contactSheetBusy
                        ? tr(language, { ro: 'Se generează 3×3…', en: 'Generating 3×3…', it: 'Generazione 3×3…' })
                        : 'Contact Sheet 3×3'}
                    </button>
                  )}
                </div>
              </div>

              {/* Night Cinema Voice Boost */}
              {onToggleNightVoiceBoost && (
                <div className="cinema-sub-card">
                  <div className="cinema-sub-head">
                    <span>
                      {tr(language, {
                        ro: 'Night Cinema Voice Boost (Compresor dialog)',
                        en: 'Night Cinema Voice Boost (Dialogue DRC)',
                        it: 'Night Cinema Voice Boost (Compressore dialoghi)',
                      })}
                    </span>
                    <button
                      type="button"
                      className={`drawer-chip-btn ${nightVoiceBoost ? 'accent' : ''}`}
                      onClick={onToggleNightVoiceBoost}
                    >
                      {nightVoiceBoost
                        ? tr(language, { ro: 'Activ', en: 'On', it: 'Attivo' })
                        : tr(language, { ro: 'Oprit', en: 'Off', it: 'Spento' })}
                    </button>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-dim)' }}>
                    {tr(language, {
                      ro: 'Atenuează exploziile/efectele puternice și ridică claritatea dialogului (1–3.5 kHz) pentru vizionat noaptea.',
                      en: 'Compresses loud explosions/effects and boosts vocal clarity (1–3.5 kHz) for late-night viewing.',
                      it: 'Comprime gli effetti troppo forti e migliora la chiarezza dei dialoghi (1–3.5 kHz) di notte.',
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'chapters' && (
            <>
              {duration > 0 && (
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    type="text"
                    className="drawer-input"
                    placeholder={tr(language, {
                      ro: `Nume capitol la ${formatTime(currentTime)}…`,
                      en: `Chapter title at ${formatTime(currentTime)}…`,
                      it: `Nome capitolo a ${formatTime(currentTime)}…`,
                    })}
                    value={chapterTitle}
                    onChange={(e) => setChapterTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && chapterTitle.trim()) {
                        onAddManualChapter(chapterTitle.trim());
                        setChapterTitle('');
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="drawer-chip-btn accent"
                    onClick={() => {
                      if (!chapterTitle.trim()) return;
                      onAddManualChapter(chapterTitle.trim());
                      setChapterTitle('');
                    }}
                  >
                    + {formatTime(currentTime)}
                  </button>
                </div>
              )}

              {embeddedChapters.length === 0 && manualChapters.length === 0 ? (
                <p style={{ fontSize: 13, color: 'var(--text-dim)' }}>
                  {tr(language, {
                    ro: 'Niciun capitol încorporat sau manual. Adaugă un reper mai sus.',
                    en: 'No embedded or manual chapters yet. Add one above.',
                    it: 'Nessun capitolo incorporato o manuale. Aggiungine uno sopra.',
                  })}
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {embeddedChapters.map((ch) => (
                    <div
                      key={`emb-${ch.start}-${ch.title}`}
                      className="playlist-card"
                      style={{ padding: '8px 11px', cursor: 'pointer' }}
                      onClick={() => {
                        onSeekTo(ch.start);
                        onClose();
                      }}
                    >
                      <div className="playlist-card-info">
                        <span className="queue-item-name">
                          <strong style={{ color: 'var(--accent)', fontFamily: 'var(--font-mono)' }}>
                            {formatTime(ch.start)}
                          </strong>{' '}
                          · {ch.title}
                        </span>
                        <span className="queue-item-meta">MKV / MP4 Chapter</span>
                      </div>
                    </div>
                  ))}
                  {manualChapters.map((ch) => (
                    <div key={`man-${ch.start}`} className="playlist-card" style={{ padding: '8px 11px' }}>
                      <div
                        className="playlist-card-info"
                        style={{ cursor: 'pointer' }}
                        onClick={() => {
                          onSeekTo(ch.start);
                          onClose();
                        }}
                      >
                        <span className="queue-item-name">
                          <strong style={{ color: 'var(--accent)', fontFamily: 'var(--font-mono)' }}>
                            {formatTime(ch.start)}
                          </strong>{' '}
                          · {ch.title}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="queue-mini-btn danger"
                        onClick={() => onRemoveManualChapter(ch.start)}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {tab === 'dialogue' && (
            <>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <div className="search-input-wrap" style={{ flex: 1 }}>
                  <Search size={14} className="search-icon" />
                  <input
                    type="text"
                    className="drawer-input search"
                    placeholder={tr(language, {
                      ro: 'Caută o replică în film…',
                      en: 'Search movie dialogue…',
                      it: 'Cerca nei dialoghi del film…',
                    })}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
                {secondaryCues.length > 0 && (
                  <div className="pill-group">
                    <button
                      type="button"
                      className={`pill-opt ${searchTrack === 'primary' ? 'selected' : ''}`}
                      onClick={() => setSearchTrack('primary')}
                    >
                      #1
                    </button>
                    <button
                      type="button"
                      className={`pill-opt ${searchTrack === 'secondary' ? 'selected' : ''}`}
                      onClick={() => setSearchTrack('secondary')}
                    >
                      #2
                    </button>
                  </div>
                )}
              </div>

              {syncPickedCue && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '9px 12px',
                    borderRadius: 12,
                    background: 'rgba(var(--accent-rgb), 0.12)',
                    border: '1px solid var(--accent)',
                  }}
                >
                  <span style={{ fontSize: 12.5 }}>
                    <strong>Sync:</strong> „{syncPickedCue.text.slice(0, 56)}”
                  </span>
                  <div style={{ display: 'inline-flex', gap: 6 }}>
                    <button
                      type="button"
                      className="btn-bright"
                      style={{ height: 30, padding: '0 12px', fontSize: 12 }}
                      onClick={() => {
                        const newOffset = Number((currentTime - syncPickedCue.start).toFixed(2));
                        if (searchTrack === 'secondary') onSecondaryOffsetChange(newOffset);
                        else onPrimaryOffsetChange(newOffset);
                        setSyncPickedCue(null);
                      }}
                    >
                      <Mic size={12} />
                      {tr(language, { ro: 'Se aude acum!', en: 'I hear it now!', it: 'La sento ora!' })}
                    </button>
                    <button
                      type="button"
                      className="drawer-chip-btn"
                      onClick={() => setSyncPickedCue(null)}
                    >
                      ×
                    </button>
                  </div>
                </div>
              )}

              {searchResults.length === 0 ? (
                <p style={{ fontSize: 13, color: 'var(--text-dim)' }}>
                  {tr(language, {
                    ro: 'Încarcă o subtitrare pentru a căuta sau sincroniza replici.',
                    en: 'Load subtitles first to search or voice-sync dialogue lines.',
                    it: 'Carica i sottotitoli per cercare o sincronizzare le battute.',
                  })}
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  {searchResults.map(({ cue, effectiveStart, effectiveEnd }, idx) => (
                    <div key={`${idx}-${cue.start}`} className="playlist-card" style={{ padding: '7px 10px' }}>
                      <div
                        className="playlist-card-info"
                        style={{ cursor: 'pointer' }}
                        onClick={() => {
                          onSeekTo(effectiveStart);
                          onClose();
                        }}
                      >
                        <span className="queue-item-meta" style={{ color: 'var(--accent)' }}>
                          {formatTime(effectiveStart)}
                        </span>
                        <span className="queue-item-name" style={{ whiteSpace: 'normal' }}>
                          {cue.text}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="drawer-chip-btn"
                        title={tr(language, {
                          ro: 'Sincronizează subtitrarea pe această replică',
                          en: 'Sync subtitle delay to this line',
                          it: 'Sincronizza i sottotitoli su questa battuta',
                        })}
                        onClick={() => setSyncPickedCue(cue)}
                      >
                        <Mic size={11} />
                        Sync
                      </button>
                      <button
                        type="button"
                        className="drawer-chip-btn"
                        onClick={() => {
                          onLoopCue(effectiveStart, effectiveEnd);
                          onClose();
                        }}
                      >
                        <Repeat size={11} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {tab === 'online' && (
            <>
              <form
                onSubmit={handleOnlineSearch}
                style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}
              >
                <input
                  type="text"
                  className="stream-input"
                  style={{ flex: 1, minWidth: 200 }}
                  value={onlineQuery}
                  onChange={(e) => setOnlineQuery(e.target.value)}
                  placeholder={tr(language, {
                    ro: 'Titlu film sau serial (ex: Dune Part Two, Breaking Bad S01E01)…',
                    en: 'Movie or series title (e.g. Dune Part Two, Breaking Bad S01E01)…',
                    it: 'Titolo film o serie (es. Dune Parte Due, Breaking Bad S01E01)…',
                  })}
                />
                <button
                  type="submit"
                  className="drawer-chip-btn accent"
                  disabled={onlineLoading}
                  style={{ padding: '7px 14px' }}
                >
                  {onlineLoading ? <Loader2 size={13} className="spin" /> : <Search size={13} />}
                  {tr(language, { ro: 'Caută', en: 'Search', it: 'Cerca' })}
                </button>
              </form>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                  {ONLINE_SUB_LANGS.map((l) => (
                    <button
                      key={l.code}
                      type="button"
                      className={`drawer-chip-btn ${onlineLang === l.code ? 'accent' : ''}`}
                      style={{ padding: '4px 9px', fontSize: 11 }}
                      onClick={() => setOnlineLang(l.code)}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  {activeMediaPath && (
                    <label
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        fontSize: 11.5,
                        color: 'var(--text-secondary)',
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={saveAlongside}
                        onChange={(e) => setSaveAlongside(e.target.checked)}
                      />
                      {tr(language, {
                        ro: 'Salvează .srt lângă film',
                        en: 'Save .srt next to video',
                        it: 'Salva .srt accanto al video',
                      })}
                    </label>
                  )}
                  <button
                    type="button"
                    className={`drawer-chip-btn ${hasOsApiKey ? 'accent' : ''}`}
                    style={{ padding: '4px 9px', fontSize: 11 }}
                    onClick={() => setShowApiKeyBox((v) => !v)}
                  >
                    <KeyRound size={11} />
                    OpenSubtitles {hasOsApiKey ? '✓' : 'API'}
                  </button>
                </div>
              </div>

              {showApiKeyBox && (
                <div
                  className="playlist-card"
                  style={{
                    flexDirection: 'column',
                    alignItems: 'stretch',
                    gap: 8,
                    padding: '10px 12px',
                  }}
                >
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                    {tr(language, {
                      ro: 'Podnapisi merge fără cont. Opțional, poți adăuga o cheie gratuită OpenSubtitles.com pentru potrivire exactă după hash-ul fișierului video.',
                      en: 'Podnapisi works out of the box. Optionally add a free OpenSubtitles.com API key for exact video-hash matching.',
                      it: 'Podnapisi funziona subito. Facoltativamente aggiungi una chiave gratuita OpenSubtitles.com per il matching esatto via hash.',
                    })}
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      type="password"
                      className="stream-input"
                      style={{ flex: 1 }}
                      value={osApiKey}
                      onChange={(e) => setOsApiKey(e.target.value)}
                      placeholder="OpenSubtitles.com Api-Key..."
                    />
                    <button
                      type="button"
                      className="drawer-chip-btn accent"
                      onClick={() => void handleSaveApiKey()}
                    >
                      {apiKeySaved ? <Check size={12} /> : null}
                      {apiKeySaved
                        ? tr(language, { ro: 'Salvat', en: 'Saved', it: 'Salvato' })
                        : tr(language, { ro: 'Salvează', en: 'Save', it: 'Salva' })}
                    </button>
                  </div>
                </div>
              )}

              {onlineHash && (
                <div style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>
                  OSDB Hash: <code>{onlineHash}</code>
                </div>
              )}

              {onlineWarnings.map((w, idx) => (
                <div
                  key={idx}
                  style={{
                    fontSize: 11.5,
                    color: '#f59e0b',
                    background: 'rgba(245, 158, 11, 0.08)',
                    border: '1px solid rgba(245, 158, 11, 0.25)',
                    borderRadius: 8,
                    padding: '6px 10px',
                  }}
                >
                  {w}
                </div>
              ))}

              {onlineMessage && (
                <div
                  style={{
                    fontSize: 12,
                    color: onlineMessage.isError ? '#f87171' : '#34d399',
                    background: onlineMessage.isError
                      ? 'rgba(248, 113, 113, 0.09)'
                      : 'rgba(52, 211, 153, 0.09)',
                    border: `1px solid ${
                      onlineMessage.isError
                        ? 'rgba(248, 113, 113, 0.28)'
                        : 'rgba(52, 211, 153, 0.28)'
                    }`,
                    borderRadius: 8,
                    padding: '7px 10px',
                  }}
                >
                  {onlineMessage.text}
                </div>
              )}

              {onlineResults.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {onlineResults.map((item) => {
                    const key1 = `${item.provider}:${item.id}:primary`;
                    const key2 = `${item.provider}:${item.id}:secondary`;
                    return (
                      <div
                        key={`${item.provider}-${item.id}`}
                        className="playlist-card"
                        style={{ padding: '8px 11px', gap: 10 }}
                      >
                        <div className="playlist-card-info" style={{ minWidth: 0 }}>
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 6,
                              flexWrap: 'wrap',
                            }}
                          >
                            <span
                              className="queue-item-meta"
                              style={{
                                color:
                                  item.provider === 'opensubtitles' ? '#38bdf8' : 'var(--accent)',
                                fontWeight: 600,
                              }}
                            >
                              {item.provider === 'opensubtitles' ? 'OpenSubtitles' : 'Podnapisi'}
                            </span>
                            <span className="queue-item-meta">{item.language.toUpperCase()}</span>
                            {item.hashMatch && (
                              <span
                                style={{
                                  fontSize: 10,
                                  fontWeight: 700,
                                  padding: '1px 6px',
                                  borderRadius: 99,
                                  background: 'rgba(52, 211, 153, 0.16)',
                                  color: '#34d399',
                                }}
                              >
                                HASH MATCH
                              </span>
                            )}
                            {item.downloads > 0 && (
                              <span className="queue-item-meta">
                                ↓ {item.downloads.toLocaleString()}
                              </span>
                            )}
                          </div>
                          <span
                            className="queue-item-name"
                            style={{
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                            title={item.release || item.title}
                          >
                            {item.release || item.title}
                          </span>
                        </div>

                        <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
                          <button
                            type="button"
                            className="drawer-chip-btn accent"
                            disabled={downloadingKey !== null}
                            onClick={() => void handleDownloadOnlineSub(item, 'primary')}
                          >
                            {downloadingKey === key1 ? (
                              <Loader2 size={11} className="spin" />
                            ) : (
                              <Download size={11} />
                            )}
                            {tr(language, { ro: 'Principal', en: 'Primary', it: 'Principale' })}
                          </button>
                          <button
                            type="button"
                            className="drawer-chip-btn"
                            disabled={downloadingKey !== null}
                            onClick={() => void handleDownloadOnlineSub(item, 'secondary')}
                            title={tr(language, {
                              ro: 'Încarcă ca a doua subtitrare (bilingv)',
                              en: 'Load as second subtitle (bilingual)',
                              it: 'Carica come secondo sottotitolo',
                            })}
                          >
                            {downloadingKey === key2 ? (
                              <Loader2 size={11} className="spin" />
                            ) : (
                              <span>2</span>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : onlineSearched && !onlineLoading ? (
                <div className="empty-panel" style={{ padding: '24px 12px' }}>
                  {tr(language, {
                    ro: 'Nu am găsit subtitrări pentru această căutare. Încearcă un titlu mai scurt sau altă limbă.',
                    en: 'No subtitles found for this query. Try a shorter title or another language.',
                    it: 'Nessun sottotitolo trovato. Prova un titolo più breve o un’altra lingua.',
                  })}
                </div>
              ) : (
                <div className="empty-panel" style={{ padding: '22px 12px' }}>
                  {tr(language, {
                    ro: 'Apasă „Caută” pentru a găsi subtitrări online (Podnapisi fără cont + OpenSubtitles cu hash exact).',
                    en: 'Press “Search” to find online subtitles (Podnapisi out of the box + OpenSubtitles with exact hash).',
                    it: 'Premi “Cerca” per trovare sottotitoli online (Podnapisi subito + OpenSubtitles con hash esatto).',
                  })}
                </div>
              )}
            </>
          )}
      </div>
    </PanelModal>
  );
}
