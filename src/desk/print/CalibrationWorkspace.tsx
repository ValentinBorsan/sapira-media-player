import { useEffect, useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import {
  Check,
  Copy,
  Download,
  Printer,
  RotateCcw,
  Ruler,
  SlidersHorizontal,
} from 'lucide-react';
import { tr, type SapiraLanguage } from '../../utils/i18n';
import { SapiraSelect } from '../books/SapiraSelect';
import {
  PRINT_PAPER_PROFILES,
  type PrintOrientation,
  type PrintPaperId,
  type PrinterDescriptor,
} from './printModel';
import {
  parseMm,
  type PhotoPrintPlan,
  type PhotoPrintSettings,
} from './photoPrintModel';
import {
  calibration,
  compatible,
  diagnostic,
  measure,
  testPdf,
  type Measurement,
  type Profile,
  type Shift,
} from './precision';
import { dispatchPreparedPdfToNativePrint } from './printNativeHelper';

const EDGES = ['left', 'right', 'top', 'bottom'] as const;
const FIELDS = [...EDGES, 'horizontal', 'vertical', 'skew'] as const;
const PREFIX = 'sapira.print.position.v1.';

function downloadJson(name: string, data: unknown) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  a.download = `${name}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

export function useCalibrationSession(
  settings: PhotoPrintSettings,
  language: SapiraLanguage,
) {
  const t = (ro: string, it: string, en: string) => tr(language, { ro, it, en });
  const paper = PRINT_PAPER_PROFILES[settings.paperId] || PRINT_PAPER_PROFILES.a4;
  const w = settings.orientation === 'landscape' ? paper.heightMm : paper.widthMm;
  const h = settings.orientation === 'landscape' ? paper.widthMm : paper.heightMm;

  const [manualPrinter, setManualPrinter] = useState('');
  const [media, setMedia] = useState('');
  const [enabled, setEnabled] = useState('');
  const [profile, setProfile] = useState<Profile>();
  const [notice, setNotice] = useState('');
  const [running, setRunning] = useState(false);
  const [tested, setTested] = useState('');
  const [bridgeStatus, setBridgeStatus] = useState('NOT_RUN');
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [recheck, setRecheck] = useState(false);

  const device = settings.printerDeviceId || manualPrinter.trim();
  const config = JSON.stringify([
    settings.printerDeviceId ? 'reported' : 'manual',
    device,
    w,
    h,
    settings.orientation,
    media.trim(),
    'borderless-unknown',
    'electron-css-v1',
  ]);
  const key = device && media.trim() ? config : '';
  const stale = t('Necesită reverificare', 'Da verificare di nuovo', 'Recheck required');

  useEffect(() => {
    if (profile && profile.key !== key) setRecheck(true);
    setEnabled('');
    setTested('');
    setDraft({});
    setNotice('');
    try {
      const cached = key && localStorage.getItem(PREFIX + key);
      const parsed = cached ? JSON.parse(cached) : undefined;
      setProfile(compatible(parsed, key, true, true) ? parsed : undefined);
    } catch {
      setProfile(undefined);
      setNotice(stale);
    }
  }, [config]);

  const activeProfile = profile?.key === key ? profile : undefined;
  const shift: Shift | undefined = compatible(activeProfile, key, enabled === key, true);
  const target = useMemo(() => {
    try {
      return calibration(w, h);
    } catch {
      return null;
    }
  }, [w, h]);

  const values = Object.fromEntries(
    FIELDS.map((k) => [k, parseMm(draft[k] ?? (k === 'skew' ? '0' : ''))]),
  ) as Measurement;
  const measured = target && measure(target, values);
  const testId = JSON.stringify([config, shift, activeProfile?.measured]);
  const unsafe = !!(
    shift &&
    target &&
    (target.x - Math.abs(shift.dx) < 0 || target.y - Math.abs(shift.dy) < 0)
  );

  const stateLabel = !activeProfile && recheck
    ? stale
    : activeProfile?.verified
      ? t('Verificată de utilizator', 'Verificata dall’utente', 'User verified')
      : activeProfile
        ? t('Măsurată · neconfirmată', 'Misurata · non confermata', 'Measured · unconfirmed')
        : t('Neverificată', 'Non verificata', 'Unverified');

  const offLabel = t('Corecție oprită', 'Correzione disattivata', 'Correction off');
  const errorLabel = t(
    'Operație nereușită. Verifică datele și permisiunile.',
    'Operazione fallita. Verifica dati e permessi.',
    'Operation failed. Check data and permissions.',
  );
  const retryLabel = t(
    'Verifică driverul și alimentarea. X/Y nu corectează scara sau înclinarea.',
    'Controlla driver e alimentazione. X/Y non corregge scala o inclinazione.',
    'Check driver and feed. X/Y cannot fix scale or skew.',
  );

  function persist(next?: Profile) {
    try {
      if (next) localStorage.setItem(PREFIX + key, JSON.stringify(next));
      else localStorage.removeItem(PREFIX + key);
      setRecheck(false);
      setProfile(next);
      setTested('');
      setDraft({});
      setNotice('');
      if (!next) setEnabled('');
    } catch {
      setNotice(errorLabel);
    }
  }

  async function runTestSheet(native: boolean) {
    if (!target || running) return;
    setRunning(true);
    setNotice('');
    try {
      const pdfBytes = await testPdf(target);
      if (native) {
        const outcome = await dispatchPreparedPdfToNativePrint({
          pdfBytes,
          language,
          sheetWidthMm: w,
          sheetHeightMm: h,
          landscape: w > h,
          copies: 1,
          deviceName: settings.printerDeviceId || undefined,
          correction: shift,
          summary: [device, media, shift ? stateLabel : offLabel, `${target.width} × ${target.height} mm`].filter(Boolean).join('\n'),
        });
        setNotice(
          outcome.status === 'accepted'
            ? t('Coală de test trimisă la imprimantă.', 'Foglio di prova inviato.', 'Test sheet sent to printer.')
            : outcome.status === 'cancelled'
              ? t('Imprimarea a fost anulată.', 'Stampa annullata.', 'Print cancelled.')
              : outcome.status === 'unknown'
                ? t('Dialog închis; măsoară coala tipărită cu rigla.', 'Finestra chiusa; misura il foglio stampato.', 'Dialog closed; measure the printed sheet with a ruler.')
                : `${errorLabel} (${outcome.message || outcome.status})`,
        );
        if (outcome.status === 'accepted' || outcome.status === 'unknown') {
          setTested(testId);
          setDraft({});
        }
      } else {
        if (window.sapira?.saveBooksPublishingExport) {
          const saved = await window.sapira.saveBooksPublishingExport({
            data: pdfBytes,
            name: 'Sapira-Calibration-Test.pdf',
            format: 'pdf',
          });
          if (!saved.canceled) setNotice(t('PDF de test exportat.', 'PDF di prova esportato.', 'Test PDF exported.'));
        } else {
          const copy = new Uint8Array(pdfBytes.byteLength);
          copy.set(pdfBytes);
          const url = URL.createObjectURL(new Blob([copy.buffer], { type: 'application/pdf' }));
          const a = document.createElement('a');
          a.href = url;
          a.download = 'Sapira-Calibration-Test.pdf';
          a.click();
          URL.revokeObjectURL(url);
          setNotice(t('PDF de test descărcat.', 'PDF di prova scaricato.', 'Test PDF downloaded.'));
        }
      }
    } catch {
      setNotice(errorLabel);
    } finally {
      setRunning(false);
    }
  }

  function saveMeasurement() {
    if (!measured || !key) return;
    if (shift && activeProfile) {
      if (Math.max(Math.abs(measured.dx), Math.abs(measured.dy)) > 0.5) {
        setEnabled('');
        persist({ ...activeProfile, verified: undefined });
        setNotice(retryLabel);
        return;
      }
      persist({ ...activeProfile, verified: Date.now() });
      setNotice(t('Calibrare verificată și confirmată.', 'Calibrazione verificata e confermata.', 'Calibration verified and confirmed.'));
    } else {
      persist({ ...measured, key, schemaVersion: 1, measured: Date.now() });
      setNotice(t('Măsurare salvată. Activează corecția și imprimă un retest pentru confirmare.', 'Misura salvata. Attiva la correzione e stampa una verifica.', 'Measurement saved. Enable correction and print a retest to verify.'));
    }
  }

  function toggleEnabled(checked: boolean) {
    setEnabled(checked ? key : '');
    setTested('');
    setDraft({});
  }

  return {
    w,
    h,
    device,
    media,
    setMedia,
    manualPrinter,
    setManualPrinter,
    key,
    activeProfile,
    shift,
    target,
    draft,
    setDraft,
    measured,
    tested,
    testId,
    unsafe,
    running,
    notice,
    setNotice,
    stateLabel,
    offLabel,
    retryLabel,
    errorLabel,
    bridgeStatus,
    setBridgeStatus,
    runTestSheet,
    saveMeasurement,
    toggleEnabled,
    persist,
  };
}

export type CalibrationSession = ReturnType<typeof useCalibrationSession>;

interface CalibrationWorkspaceProps {
  language: SapiraLanguage;
  printers: PrinterDescriptor[];
  settings: PhotoPrintSettings;
  onUpdateSettings: Dispatch<SetStateAction<PhotoPrintSettings>>;
  session: CalibrationSession;
  latestPhotoPlan?: PhotoPrintPlan | null;
}

export function CalibrationWorkspace({
  language,
  printers,
  settings,
  onUpdateSettings,
  session,
  latestPhotoPlan,
}: CalibrationWorkspaceProps) {
  const t = (ro: string, it: string, en: string) => tr(language, { ro, it, en });
  const {
    w,
    h,
    media,
    setMedia,
    manualPrinter,
    setManualPrinter,
    key,
    activeProfile,
    shift,
    target,
    draft,
    setDraft,
    measured,
    tested,
    testId,
    unsafe,
    running,
    notice,
    setNotice,
    stateLabel,
    offLabel,
    retryLabel,
    errorLabel,
    bridgeStatus,
    runTestSheet,
    saveMeasurement,
    toggleEnabled,
    persist,
  } = session;

  const fieldLabels: Record<string, string> = {
    left: t('Stânga (mm)', 'Sinistra (mm)', 'Left (mm)'),
    right: t('Dreapta (mm)', 'Destra (mm)', 'Right (mm)'),
    top: t('Sus (mm)', 'Alto (mm)', 'Top (mm)'),
    bottom: t('Jos (mm)', 'Basso (mm)', 'Bottom (mm)'),
    horizontal: 'H · 100 mm',
    vertical: 'V · 100 mm',
    skew: t('Abatere ± (mm)', 'Scarto ± (mm)', 'Skew ± (mm)'),
  };

  const paperAspect = w / Math.max(1, h);
  const previewMaxH = 520;
  const previewMaxW = 460;
  const previewW = paperAspect >= previewMaxW / previewMaxH ? previewMaxW : Math.round(previewMaxH * paperAspect);
  const previewH = Math.round(previewW / paperAspect);

  const exportDiagnostic = () => {
    if (!latestPhotoPlan) return;
    const report = diagnostic(latestPhotoPlan, crypto.randomUUID(), bridgeStatus, activeProfile, shift);
    downloadJson('Sapira-Print-Diagnostic', report);
  };

  const copyDiagnostic = () => {
    if (!latestPhotoPlan) return;
    const report = diagnostic(latestPhotoPlan, crypto.randomUUID(), bridgeStatus, activeProfile, shift);
    navigator.clipboard.writeText(JSON.stringify(report, null, 2)).then(
      () => setNotice(t('Diagnostic copiat în clipboard.', 'Diagnostica copiata.', 'Diagnostics copied to clipboard.')),
      () => setNotice(errorLabel),
    );
  };

  return (
    <div className="sp-cal-workspace">
      {/* Left/Center Live Test Sheet Preview */}
      <main className="sp-cal-stage">
        <div className="sp-cal-stage-head">
          <div className="sp-cal-stage-title">
            <Ruler size={15} />
            <strong>{t('Coală de calibrare imprimantă', 'Foglio di calibrazione stampante', 'Printer calibration sheet')}</strong>
            <span className="sp-print-source-tag">{w} × {h} mm</span>
          </div>
          <div className="sp-cal-stage-status">
            <span className={`sp-cal-pill${activeProfile?.verified ? ' is-verified' : shift ? ' is-active' : ''}`}>
              {shift ? `Δ X ${shift.dx >= 0 ? '+' : ''}${shift.dx.toFixed(2)} · Y ${shift.dy >= 0 ? '+' : ''}${shift.dy.toFixed(2)} mm` : offLabel}
            </span>
            <span className="sp-cal-pill">{stateLabel}</span>
          </div>
        </div>

        <div className="sp-cal-viewport">
          <div className="sp-print-sheet sp-cal-sheet" style={{ width: `${previewW}px`, height: `${previewH}px` }}>
            {target && (
              <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="100%" role="img" aria-label={t('Previzualizare coală de test', 'Anteprima foglio di prova', 'Calibration test sheet preview')}>
                <rect x={0} y={0} width={w} height={h} fill="#ffffff" />
                {/* 10 mm test frame */}
                <rect
                  x={target.x}
                  y={target.y}
                  width={target.width}
                  height={target.height}
                  fill="none"
                  stroke="#1c2429"
                  strokeWidth={0.55}
                />
                {/* 100 mm horizontal & vertical reference crosshairs */}
                <line x1={w / 2 - 50} y1={h / 2} x2={w / 2 + 50} y2={h / 2} stroke="#166851" strokeWidth={0.55} />
                <line x1={w / 2} y1={h / 2 - 50} x2={w / 2} y2={h / 2 + 50} stroke="#166851" strokeWidth={0.55} />
                {[-50, 0, 50].map((d) => (
                  <g key={d} stroke="#166851" strokeWidth={0.5}>
                    <line x1={w / 2 + d} y1={h / 2 - 2.5} x2={w / 2 + d} y2={h / 2 + 2.5} />
                    <line x1={w / 2 - 2.5} y1={h / 2 + d} x2={w / 2 + 2.5} y2={h / 2 + d} />
                  </g>
                ))}
                {/* Edge measurement callouts */}
                <text x={target.x + 4} y={target.y + 7} fontSize={4.2} fill="#1c2429" fontFamily="system-ui, sans-serif">
                  TOP · {target.width.toFixed(0)} × {target.height.toFixed(0)} mm
                </text>
                <text x={w / 2 + 18} y={h / 2 - 2.5} fontSize={4.5} fill="#166851" fontFamily="system-ui, sans-serif">100 mm</text>
                <text x={w / 2 + 3} y={h / 2 + 34} fontSize={4.5} fill="#166851" fontFamily="system-ui, sans-serif">100 mm</text>

                {/* Subtle edge labels */}
                <text x={w / 2} y={target.y / 2 + 1.5} textAnchor="middle" fontSize={3.6} fill="#6b7280" fontFamily="system-ui, sans-serif">
                  {t('Sus', 'Alto', 'Top')} ({target.y} mm)
                </text>
                <text x={w / 2} y={h - target.y / 2 + 1.5} textAnchor="middle" fontSize={3.6} fill="#6b7280" fontFamily="system-ui, sans-serif">
                  {t('Jos', 'Basso', 'Bottom')} ({target.y} mm)
                </text>
              </svg>
            )}
          </div>
          <p className="sp-cal-caption">
            {t(
              'Imprimă coala la 100%, măsoară cu rigla distanțele de la marginea hârtiei până la contur și cele două repere de 100 mm, apoi introdu valorile în dreapta.',
              'Stampa il foglio al 100%, misura con il righello le distanze dai bordi e i riferimenti da 100 mm, poi inserisci i valori a destra.',
              'Print the sheet at 100%, measure the edge distances and both 100 mm marks with a ruler, then enter the values on the right.',
            )}
          </p>
        </div>
      </main>

      {/* Right Calibration Controls Panel */}
      <aside className="sp-cal-panel">
        <div className="sp-cal-panel-body">
          {/* 1. Target Printer & Paper */}
          <section className="sp-print-sec">
            <span className="sp-print-sec-title">
              <SlidersHorizontal size={13} /> {t('1. Imprimantă & hârtie', '1. Stampante e carta', '1. Printer & media')}
            </span>
            <SapiraSelect
              value={settings.printerDeviceId}
              ariaLabel={t('Imprimantă', 'Stampante', 'Printer')}
              options={[
                { value: '', label: t('Imprimantă manuală / din dialog', 'Stampante manuale / di sistema', 'Manual / system dialog') },
                ...printers.map((p) => ({ value: p.deviceId, label: p.displayName })),
              ]}
              onChange={(val) => onUpdateSettings((s) => ({ ...s, printerDeviceId: val }))}
            />
            {!settings.printerDeviceId && (
              <label className="sp-cal-field">
                <span>{t('Nume imprimantă (pentru profil)', 'Nome stampante (per profilo)', 'Printer name (for profile)')}</span>
                <input
                  className="sp-print-text-input"
                  maxLength={80}
                  placeholder="ex. Canon TS3700"
                  value={manualPrinter}
                  onChange={(e) => setManualPrinter(e.target.value)}
                />
              </label>
            )}
            <label className="sp-cal-field">
              <span>{t('Hârtie și driver', 'Supporto e driver', 'Media & driver')}</span>
              <input
                className="sp-print-text-input"
                maxLength={80}
                placeholder={t('ex. Foto Mat A4 · Standard', 'es. Foto Opaca A4 · Standard', 'e.g. Matte Photo A4 · Standard')}
                value={media}
                onChange={(e) => setMedia(e.target.value)}
              />
            </label>
            <div className="sp-print-two-col">
              <div>
                <SapiraSelect
                  value={settings.paperId}
                  ariaLabel={t('Format hârtie', 'Formato carta', 'Paper format')}
                  options={Object.values(PRINT_PAPER_PROFILES).map((p) => ({ value: p.id, label: p.label }))}
                  onChange={(val) => onUpdateSettings((s) => ({ ...s, paperId: val as PrintPaperId }))}
                />
              </div>
              <div className="sp-print-seg">
                {(['portrait', 'landscape'] as PrintOrientation[]).map((ori) => (
                  <button
                    key={ori}
                    type="button"
                    className={settings.orientation === ori ? 'is-active' : ''}
                    onClick={() => onUpdateSettings((s) => ({ ...s, orientation: ori }))}
                  >
                    {ori === 'portrait' ? t('Portret', 'Verticale', 'Portrait') : t('Peisaj', 'Orizzontale', 'Landscape')}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* 2. Print Test Sheet */}
          <section className="sp-print-sec">
            <span className="sp-print-sec-title">{t('2. Generează coala de test', '2. Stampa foglio di prova', '2. Print test sheet')}</span>
            {target ? (
              <small className="sp-print-hint">
                {t('Cadru vector', 'Cornice vettoriale', 'Vector frame')}: {target.width} × {target.height} mm · X {target.x} mm, Y {target.y} mm
              </small>
            ) : (
              <small className="sp-print-err">{retryLabel}</small>
            )}
            <div className="sp-print-two-col">
              <button
                type="button"
                className="sp-btn is-primary"
                disabled={!target || unsafe || running}
                onClick={() => void runTestSheet(true)}
              >
                <Printer size={14} /> {t('Imprimă test…', 'Stampa prova…', 'Print test…')}
              </button>
              <button
                type="button"
                className="sp-btn"
                disabled={!target || running}
                onClick={() => void runTestSheet(false)}
              >
                <Download size={14} /> {t('Exportă PDF', 'Esporta PDF', 'Export PDF')}
              </button>
            </div>
          </section>

          {/* 3. Measurements */}
          <section className="sp-print-sec">
            <span className="sp-print-sec-title">{t('3. Introdu măsurătorile (riglă)', '3. Inserisci le misure (righello)', '3. Enter ruler measurements')}</span>
            <fieldset className="sp-cal-fieldset" disabled={running}>
              <div className="sp-print-two-col">
                {FIELDS.map((k) => (
                  <label key={k} className="sp-cal-field">
                    <span>{fieldLabels[k]}</span>
                    <input
                      className="sp-print-text-input"
                      inputMode="decimal"
                      placeholder={k === 'horizontal' || k === 'vertical' ? '100' : k === 'skew' ? '0' : '10'}
                      value={draft[k] ?? ''}
                      onChange={(e) => {
                        const v = e.target.value;
                        setDraft((s) => ({ ...s, [k]: v }));
                      }}
                    />
                  </label>
                ))}
              </div>

              {measured ? (
                <div className="sp-cal-computed">
                  <Check size={14} />
                  <span>
                    {t('Corecție calculată', 'Correzione calcolata', 'Computed offset')}:{' '}
                    <strong>Δ X {measured.dx >= 0 ? '+' : ''}{measured.dx.toFixed(2)} · Y {measured.dy >= 0 ? '+' : ''}{measured.dy.toFixed(2)} mm</strong>
                  </span>
                </div>
              ) : Object.keys(draft).length >= 6 ? (
                <small className="sp-print-err">{retryLabel}</small>
              ) : null}

              {!key && (
                <small className="sp-print-hint">{t('Completează imprimanta și hârtia pentru a salva profilul.', 'Indica stampante e supporto per salvare.', 'Enter printer and media to save profile.')}</small>
              )}
              {key && tested !== testId && (
                <small className="sp-print-hint">{t('Imprimă coala de test înainte de salvare/confirmare.', 'Stampa il foglio di prova prima di confermare.', 'Print the test sheet before saving or confirming.')}</small>
              )}

              <button
                type="button"
                className="sp-btn is-primary"
                disabled={!key || !measured || tested !== testId || unsafe}
                onClick={saveMeasurement}
              >
                {shift
                  ? t('Confirmă retestul', 'Conferma nuova prova', 'Confirm retest')
                  : t('Salvează măsurarea', 'Salva misura', 'Save measurement')}
              </button>
            </fieldset>
          </section>

          {/* 4. Active Profile */}
          {activeProfile && (
            <section className="sp-print-sec">
              <span className="sp-print-sec-title">{t('4. Profil de calibrare salvat', '4. Profilo salvato', '4. Saved calibration profile')}</span>
              <label className="sp-print-chk-row">
                <input
                  type="checkbox"
                  checked={!!shift}
                  onChange={(e) => toggleEnabled(e.target.checked)}
                />
                <span>
                  {t('Aplică la imprimare', 'Applica alla stampa', 'Apply to print')} (Δ X {activeProfile.dx >= 0 ? '+' : ''}{activeProfile.dx.toFixed(2)} · Y {activeProfile.dy >= 0 ? '+' : ''}{activeProfile.dy.toFixed(2)} mm)
                </span>
              </label>
              {activeProfile.verified && (
                <small className="sp-print-hint">
                  {t('Verificat la', 'Verificato il', 'Verified on')}: {new Date(activeProfile.verified).toLocaleDateString(language)}
                </small>
              )}
              <div className="sp-print-two-col">
                <button type="button" className="sp-btn is-sm" onClick={() => downloadJson('Sapira-Calibration-Profile', activeProfile)}>
                  <Download size={13} /> Export JSON
                </button>
                <button type="button" className="sp-btn is-sm" onClick={() => persist()}>
                  <RotateCcw size={13} /> Reset
                </button>
              </div>
            </section>
          )}

          {/* Diagnostics */}
          {latestPhotoPlan && (
            <section className="sp-print-sec">
              <span className="sp-print-sec-title">{t('Diagnostic tipărire', 'Diagnostica stampa', 'Print diagnostics')}</span>
              <div className="sp-print-two-col">
                <button type="button" className="sp-btn is-sm" onClick={exportDiagnostic}>
                  <Download size={13} /> JSON
                </button>
                <button type="button" className="sp-btn is-sm" onClick={copyDiagnostic}>
                  <Copy size={13} /> {t('Copiază', 'Copia', 'Copy')}
                </button>
              </div>
            </section>
          )}

          {notice && <small className="sp-print-hint" role="status">{notice}</small>}
        </div>
      </aside>
    </div>
  );
}
