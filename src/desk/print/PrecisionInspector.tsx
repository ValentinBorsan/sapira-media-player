import { useState, type Dispatch, type SetStateAction } from 'react';
import { AlignCenter } from 'lucide-react';
import { tr, type SapiraLanguage } from '../../utils/i18n';
import { parseMm, type PhotoPrintPlan, type PhotoPrintSettings } from './photoPrintModel';
import { findings } from './precision';
import type { CalibrationSession } from './CalibrationWorkspace';

export function Mm({
  value,
  set,
  label,
  min = -1000,
  max = 1000,
}: {
  value: number;
  set: (v: number) => void;
  label: string;
  min?: number;
  max?: number;
}) {
  const [draft, edit] = useState<string>();
  const [invalid, mark] = useState(false);

  function commit(raw: string) {
    const n = parseMm(raw);
    edit(undefined);
    mark(n === null || n < min || n > max);
    if (n !== null && n >= min && n <= max) set(n);
  }

  return (
    <span className="precision-mm">
      <input
        className="sp-print-text-input"
        aria-label={label}
        inputMode="decimal"
        step="0.1"
        aria-invalid={invalid}
        value={draft ?? String(value)}
        onChange={(e) => {
          mark(false);
          edit(e.target.value);
        }}
        onBlur={(e) => {
          if (draft !== undefined) commit(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            e.currentTarget.blur();
          }
          if (e.key === 'Escape') {
            edit(undefined);
            mark(false);
          }
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            commit(((parseMm(e.currentTarget.value) ?? value) + (e.key === 'ArrowUp' ? 0.1 : -0.1)).toFixed(1));
          }
        }}
      />
      {invalid && <small className="sp-print-err" role="alert">{min} … {max}</small>}
    </span>
  );
}

export function usePrecision(
  plan: PhotoPrintPlan,
  update: Dispatch<SetStateAction<PhotoPrintSettings>>,
  language: SapiraLanguage,
  calibrationSession: CalibrationSession,
) {
  const t = (ro: string, it: string, en: string) => tr(language, { ro, it, en });
  const { request: r } = plan;
  const [locked, lock] = useState(false);

  const shift = calibrationSession.shift;
  const activeProfile = calibrationSession.activeProfile;
  const result = findings(plan, true, plan.revision, shift, !!activeProfile?.verified)
    .filter((item) => item.code !== 'UNKNOWN_HARDWARE_MARGINS')
    .sort((a, b) => Number(b.severity === 'blocker') - Number(a.severity === 'blocker'));

  const f = plan.placements[0];
  const stale = t('Necesită reverificare în Calibrare', 'Da verificare in Calibrazione', 'Recheck required in Calibration');
  const messages: Record<string, string> = {
    CLIPPING_RISK: t('Risc de tăiere la marginea imprimantei.', 'Rischio di taglio ai bordi.', 'Clipping risk near printer edge.'),
    OFFSET_OUTSIDE: t('Dezactivează corecția sau mărește marginile.', 'Disattiva la correzione o aumenta i margini.', 'Disable correction or increase margins.'),
    FILL_CROPS_PHOTO: t('Umple (Fill) decupează marginile fotografiei.', 'Fill ritaglia i bordi della foto.', 'Fill crops photo edges. Use Fit for the full image.'),
    LOW_EFFECTIVE_PPI: t('Sub 200 PPI. Redu dimensiunea fotografiei.', 'Sotto 200 PPI. Riduci la dimensione.', 'Below 200 PPI. Reduce print size.'),
    PROFILE_UNCONFIRMED: stale,
    PRINTER_DISAPPEARED: t('Reselectează imprimanta.', 'Riseleziona la stampante.', 'Reselect printer.'),
  };
  const labels = result.map(
    ({ code }) =>
      messages[code] ??
      `${code} · ${t('Verifică sursa, cadrul și poziția.', 'Verifica origine, cornice e posizione.', 'Check source, frame and position.')}`,
  );
  const summary = [
    r.fitMode,
    f && `${[f.frameXMm, f.frameYMm, f.frameWMm, f.frameHMm].map((v) => +v.toFixed(2)).join(' / ')} mm`,
    shift ? calibrationSession.stateLabel : calibrationSession.offLabel,
    calibrationSession.device,
    calibrationSession.media,
    ...labels,
  ]
    .filter(Boolean)
    .join('\n');

  const isOffset = r.offsetXMm !== 0 || r.offsetYMm !== 0 || (r.panX ?? 0) !== 0 || (r.panY ?? 0) !== 0;

  const position = (
    <section className="sp-print-sec precision">
      <div className="sp-print-sec-row">
        <span className="sp-print-sec-title">{t('Poziție pe coală (mm)', 'Posizione sul foglio (mm)', 'Sheet position (mm)')}</span>
        {isOffset && (
          <button
            type="button"
            className="sp-print-link-btn"
            onClick={() => update((s) => ({ ...s, offsetXMm: 0, offsetYMm: 0, panX: 0, panY: 0 }))}
          >
            <AlignCenter size={12} /> {t('Centrează', 'Centra', 'Centre')}
          </button>
        )}
      </div>
      <div className="sp-print-two-col">
        {(['offsetXMm', 'offsetYMm'] as const).map((field, i) => (
          <label key={field}>
            <span>{i ? 'Y ↓' : 'X →'}</span>
            <Mm
              label={i ? 'Y mm' : 'X mm'}
              value={r[field]}
              set={(v) => update((s) => ({ ...s, [field]: v }))}
            />
          </label>
        ))}
      </div>
      {r.fitMode === 'fill' && (
        <div className="sp-photo-pan-group">
          {(['panX', 'panY'] as const).map((k, idx) => (
            <label key={k} className="sp-photo-slider-row">
              <span>{idx === 0 ? t('Decupare orizontală', 'Ritaglio orizzontale', 'Horizontal crop') : t('Decupare verticală', 'Ritaglio verticale', 'Vertical crop')}</span>
              <input
                type="range"
                min="-1"
                max="1"
                step=".01"
                value={r[k] ?? 0}
                onChange={(e) => {
                  const v = +e.target.value;
                  update((s) => ({ ...s, [k]: v }));
                }}
              />
            </label>
          ))}
        </div>
      )}
    </section>
  );

  return {
    position,
    shift,
    summary,
    status: calibrationSession.setBridgeStatus,
    locked,
    lock,
    running: calibrationSession.running,
    labels,
    blocked: result.some((x) => x.severity === 'blocker'),
  };
}
