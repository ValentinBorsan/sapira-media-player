import { app, shell } from 'electron';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import deskIdentity from './deskIdentity.json';

const endpoint = 'https://sapira-release-api.afterluma.workers.dev/api/v1/latest';
const downloadHosts = ['download.sapiraplayer.com', 'sapira-downloads.afterluma.workers.dev'];
const downloadPage = 'https://sapiraplayer.com/#download';
const playerStoreUrl = 'https://apps.microsoft.com/detail/9pcft2g74cnk';
const deskStoreUrl = ''; // Populated once Sapira Desk receives its Microsoft Store Product ID

function isStandaloneDeskApp(): boolean {
  return (
    [deskIdentity.productName, deskIdentity.name].includes(app.getName()) ||
    process.argv.includes('--desk-standalone')
  );
}

type ReleaseFile = {
  slot: string;
  version: string;
  name: string;
  sha256: string;
  size?: number;
  url: string;
};

export type UpdateStatus =
  | { kind: 'current'; installed?: string }
  | { kind: 'unavailable' | 'store'; installed?: string }
  | {
      kind: 'update';
      installed: string;
      version: string;
      fileName: string;
      sha256: string;
      sizeBytes?: number;
      notes?: string[];
    };

export interface UpdateProgressEvent {
  phase: 'downloading' | 'verifying' | 'launching' | 'done' | 'error';
  percent: number;
  receivedBytes: number;
  totalBytes: number;
  message?: string;
}

let updateUrl: string | undefined;
let verifiedReleaseFile: ReleaseFile | null = null;
let downloadInFlight = false;

export async function checkAppUpdate(): Promise<UpdateStatus> {
  const installed = app.getVersion();
  if (process.windowsStore) return { kind: 'store', installed };
  if (isStandaloneDeskApp()) return { kind: 'unavailable', installed };

  const slot =
    process.platform === 'darwin'
      ? `macos:${process.arch}:dmg`
      : process.platform === 'win32' && process.arch === 'x64'
        ? `windows:x64:${process.env.PORTABLE_EXECUTABLE_FILE ? 'portable' : 'installer'}`
        : process.platform === 'linux' && process.arch === 'x64'
          ? process.env.APPIMAGE
            ? 'linux:x86_64:appimage'
            : 'linux:amd64:deb'
          : undefined;

  if (!slot || !/^\d+\.\d+\.\d+$/.test(installed)) {
    return { kind: 'unavailable', installed };
  }

  try {
    const response = await fetch(endpoint, { signal: AbortSignal.timeout(7000), redirect: 'error' });
    if (!response.ok) return { kind: 'unavailable', installed };
    const catalog = await response.json();
    if (catalog.schemaVersion !== 2 || catalog.channel !== 'stable' || !Array.isArray(catalog.files)) {
      return { kind: 'unavailable', installed };
    }
    const file = catalog.files.find(
      (entry: ReleaseFile | null) =>
        entry?.slot === slot &&
        typeof entry.version === 'string' &&
        /^\d+\.\d+\.\d+$/.test(entry.version) &&
        typeof entry.name === 'string' &&
        entry.name.length > 0 &&
        !/[/\\]/.test(entry.name) &&
        typeof entry.sha256 === 'string' &&
        /^[a-f0-9]{64}$/.test(entry.sha256) &&
        downloadHosts.some(
          (host) => entry.url === `https://${host}/dl/v${entry.version}/${encodeURIComponent(entry.name)}`
        )
    ) as ReleaseFile | undefined;

    if (!file) return { kind: 'unavailable', installed };
    const old = installed.split('.').map(Number);
    const difference = file.version
      .split('.')
      .map((part, i) => Number(part) - old[i])
      .find(Boolean);
    if (!difference || difference < 0) return { kind: 'current', installed };

    const rawNotes: string[] | undefined = Array.isArray(catalog.notes)
      ? catalog.notes.filter((x: unknown): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 12)
      : undefined;

    updateUrl = downloadPage;
    verifiedReleaseFile = file;
    return {
      kind: 'update',
      installed,
      version: file.version,
      fileName: file.name,
      sha256: file.sha256,
      sizeBytes: typeof file.size === 'number' ? file.size : undefined,
      notes: rawNotes,
    };
  } catch {
    return { kind: 'unavailable', installed };
  }
}

export async function openAppUpdate() {
  const storeUrl = isStandaloneDeskApp() ? deskStoreUrl : playerStoreUrl;
  const url = process.windowsStore ? storeUrl : updateUrl;
  if (url) await shell.openExternal(url);
}

export async function downloadAndInstallAppUpdate(
  onProgress: (ev: UpdateProgressEvent) => void
): Promise<{ ok: boolean; error?: string }> {
  if (process.windowsStore) {
    const storeUrl = isStandaloneDeskApp() ? deskStoreUrl : playerStoreUrl;
    if (storeUrl) await shell.openExternal(storeUrl);
    return { ok: true };
  }
  if (isStandaloneDeskApp()) {
    return { ok: false, error: 'Updates for Sapira Desk are distributed via Microsoft Store or official releases.' };
  }
  if (!verifiedReleaseFile) {
    return { ok: false, error: 'No verified update package available.' };
  }
  if (downloadInFlight) {
    return { ok: false, error: 'Download already in progress.' };
  }

  downloadInFlight = true;
  const targetDir = path.join(app.getPath('temp'), 'sapira-updates');
  const destPath = path.join(targetDir, verifiedReleaseFile.name);

  try {
    fs.mkdirSync(targetDir, { recursive: true });
    if (fs.existsSync(destPath)) {
      fs.unlinkSync(destPath);
    }

    onProgress({ phase: 'downloading', percent: 0, receivedBytes: 0, totalBytes: verifiedReleaseFile.size || 0 });

    const res = await fetch(verifiedReleaseFile.url, { signal: AbortSignal.timeout(180_000) });
    if (!res.ok || !res.body) {
      throw new Error(`HTTP ${res.status}`);
    }

    const totalBytes = Number(res.headers.get('content-length') || verifiedReleaseFile.size || 0);
    const hash = crypto.createHash('sha256');
    const out = fs.createWriteStream(destPath, { mode: 0o700 });
    const reader = res.body.getReader();

    let receivedBytes = 0;
    let lastEmit = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        const buf = Buffer.from(value);
        hash.update(buf);
        if (!out.write(buf)) {
          await new Promise<void>((resolve) => out.once('drain', resolve));
        }
        receivedBytes += buf.length;
        const now = Date.now();
        if (now - lastEmit > 120) {
          lastEmit = now;
          const percent = totalBytes > 0 ? Math.min(99, Math.round((receivedBytes / totalBytes) * 100)) : 0;
          onProgress({ phase: 'downloading', percent, receivedBytes, totalBytes });
        }
      }
    }

    await new Promise<void>((resolve, reject) => {
      out.once('finish', resolve);
      out.once('error', reject);
      out.end();
    });

    onProgress({ phase: 'verifying', percent: 99, receivedBytes, totalBytes: totalBytes || receivedBytes });
    const actualSha = hash.digest('hex');
    if (actualSha !== verifiedReleaseFile.sha256.toLowerCase()) {
      fs.unlinkSync(destPath);
      throw new Error('SHA-256 verification failed');
    }

    if (process.platform === 'linux' && destPath.toLowerCase().endsWith('.appimage')) {
      fs.chmodSync(destPath, 0o755);
    }

    onProgress({ phase: 'launching', percent: 100, receivedBytes, totalBytes: totalBytes || receivedBytes });
    const openErr = await shell.openPath(destPath);
    if (openErr) {
      shell.showItemInFolder(destPath);
    }
    onProgress({ phase: 'done', percent: 100, receivedBytes, totalBytes: totalBytes || receivedBytes });

    // On Windows installer, quit app cleanly after launching setup so files can be updated
    if (process.platform === 'win32' && !process.env.PORTABLE_EXECUTABLE_FILE) {
      setTimeout(() => app.quit(), 900);
    }
    return { ok: true };
  } catch (err) {
    try {
      if (fs.existsSync(destPath)) fs.unlinkSync(destPath);
    } catch {
      // ignore
    }
    const msg = err instanceof Error ? err.message : 'Update download failed';
    onProgress({ phase: 'error', percent: 0, receivedBytes: 0, totalBytes: 0, message: msg });
    return { ok: false, error: msg };
  } finally {
    downloadInFlight = false;
  }
}
