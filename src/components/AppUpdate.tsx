import { useEffect, useRef, useState } from 'react';
import { ArrowDownToLine } from 'lucide-react';
import type { UpdateStatus } from '../../electron/appUpdates';
import type { SapiraLanguage } from '../utils/i18n';

export const updateCopy = {
  en: ['Check for updates', 'Update available', 'Download update', 'Later', 'Sapira is up to date.', 'Could not check for updates. Try again later.', 'Updates are managed by Microsoft Store.', 'Open Store', 'Installed', 'Could not open the download.'],
  ro: ['Verifică actualizările', 'Actualizare disponibilă', 'Descarcă actualizarea', 'Mai târziu', 'Sapira este la zi.', 'Verificarea a eșuat. Încearcă din nou mai târziu.', 'Microsoft Store gestionează actualizările.', 'Deschide magazinul', 'Instalată', 'Descărcarea nu a putut fi deschisă.'],
  it: ['Controlla aggiornamenti', 'Aggiornamento disponibile', 'Scarica aggiornamento', 'Più tardi', 'Sapira è aggiornato.', 'Verifica non riuscita. Riprova più tardi.', 'Microsoft Store gestisce gli aggiornamenti.', 'Apri lo Store', 'Installata', 'Impossibile aprire il download.'],
};

export function AppUpdate({ language, busy, manual }: { language: SapiraLanguage; busy: boolean; manual: number }) {
  const [status, setStatus] = useState<UpdateStatus>();
  const [error, setError] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const copy = updateCopy[language];

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const result = await window.sapira?.checkUpdate();
        if (cancelled || !result) return;
        if (manual || (result.kind === 'update' &&
          localStorage.getItem('sapira.update.dismissed') !== result.version)) {
          setError(false);
          setStatus(result);
        }
      } catch {
        if (manual && !cancelled) setStatus({ kind: 'unavailable' });
      }
    }, manual ? 0 : 4000);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [manual]);

  useEffect(() => {
    if (status && (!busy || manual) && !dialog.current?.open) dialog.current?.showModal();
  }, [status, busy, manual]);

  function close() {
    if (status?.kind === 'update') localStorage.setItem('sapira.update.dismissed', status.version);
    dialog.current?.close();
    setStatus(undefined);
  }

  return (
    <dialog ref={dialog} className="app-update-dialog" aria-labelledby="app-update-title"
      onCancel={(event) => { event.preventDefault(); close(); }}>
      <div className="app-update-icon"><ArrowDownToLine size={24} /></div>
      <h2 id="app-update-title">{status?.kind === 'update' ? copy[1] : copy[0]}</h2>
      {status?.kind === 'update' ? (
        <><strong>Sapira {status.version}</strong><p>{copy[8]} · {status.installed}</p></>
      ) : <p>{status?.kind === 'store' ? copy[6] : status?.kind === 'current' ? copy[4] : copy[5]}</p>}
      {error && <p role="alert">{copy[9]}</p>}
      <div className="app-update-actions">
        <button className="drawer-chip-btn" onClick={close}>{status?.kind === 'update' ? copy[3] : 'OK'}</button>
        {(status?.kind === 'update' || status?.kind === 'store') && (
          <button className="drawer-chip-btn app-update-primary" onClick={async () => {
            try { await window.sapira?.openUpdate(); close(); } catch { setError(true); }
          }}>{status.kind === 'store' ? copy[7] : copy[2]}</button>
        )}
      </div>
    </dialog>
  );
}
