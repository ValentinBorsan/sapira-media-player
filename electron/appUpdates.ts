import { app, shell } from 'electron';

const endpoint = 'https://sapira-release-api.afterluma.workers.dev/api/v1/latest';
const downloadHosts = ['download.sapiraplayer.com', 'sapira-downloads.afterluma.workers.dev'];
const downloadPage = 'https://sapiraplayer.com/#download';
const store = 'https://apps.microsoft.com/detail/9pcft2g74cnk';
type ReleaseFile = { slot: string; version: string; name: string; sha256: string; url: string };

export type UpdateStatus =
  | { kind: 'current' | 'unavailable' | 'store' }
  | { kind: 'update'; installed: string; version: string };

let updateUrl: string | undefined;

export async function checkAppUpdate(): Promise<UpdateStatus> {
  if (process.windowsStore) return { kind: 'store' };

  const slot = process.platform === 'darwin'
    ? `macos:${process.arch}:dmg`
    : process.platform === 'win32' && process.arch === 'x64'
      ? `windows:x64:${process.env.PORTABLE_EXECUTABLE_FILE ? 'portable' : 'installer'}`
      : process.platform === 'linux' && process.arch === 'x64'
        ? process.env.APPIMAGE ? 'linux:x86_64:appimage' : 'linux:amd64:deb'
        : undefined;
  const installed = app.getVersion();
  if (!slot || !app.isPackaged || !/^\d+\.\d+\.\d+$/.test(installed)) return { kind: 'unavailable' };

  try {
    const response = await fetch(endpoint, { signal: AbortSignal.timeout(7000), redirect: 'error' });
    if (!response.ok) return { kind: 'unavailable' };
    const catalog = await response.json();
    if (catalog.schemaVersion !== 2 || catalog.channel !== 'stable' || !Array.isArray(catalog.files)) {
      return { kind: 'unavailable' };
    }
    const file = catalog.files.find((entry: ReleaseFile | null) =>
      entry?.slot === slot && typeof entry.version === 'string' &&
      /^\d+\.\d+\.\d+$/.test(entry.version) &&
      typeof entry.name === 'string' && entry.name.length > 0 && !/[/\\]/.test(entry.name) &&
      typeof entry.sha256 === 'string' && /^[a-f0-9]{64}$/.test(entry.sha256) &&
      downloadHosts.some(host => entry.url === `https://${host}/dl/v${entry.version}/${encodeURIComponent(entry.name)}`)
    ) as ReleaseFile | undefined;

    if (!file) return { kind: 'unavailable' };
    const old = installed.split('.').map(Number);
    const difference = file.version.split('.').map((part, i) => Number(part) - old[i]).find(Boolean);
    if (!difference || difference < 0) return { kind: 'current' };

    updateUrl = downloadPage;
    return { kind: 'update', installed, version: file.version };
  } catch {
    return { kind: 'unavailable' };
  }
}

export async function openAppUpdate() {
  const url = process.windowsStore ? store : updateUrl;
  if (url) await shell.openExternal(url);
}
