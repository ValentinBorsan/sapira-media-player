import fs from 'fs';
import path from 'path';

export const SAPIRA_BOOK_PROJECT_EXTENSIONS = new Set(['.spb', '.sapirabook']);
export const SAPIRA_BOOK_PROJECT_MAX_BYTES = 80 * 1024 * 1024;
export const SAPIRA_BOOK_UTI = 'com.sapiraplayer.books.project';
export const SAPIRA_BOOK_PROG_ID = 'Sapira.Books.Project';
export const SAPIRA_BOOK_MIME = 'application/vnd.sapiraplayer.spb';

export function isSapiraBookProjectPath(filePath: string): boolean {
  if (!filePath || typeof filePath !== 'string') return false;
  const cleaned = filePath.trim().replace(/^"+|"+$/g, '');
  if (!cleaned) return false;
  return SAPIRA_BOOK_PROJECT_EXTENSIONS.has(path.extname(cleaned).toLowerCase());
}

export function normalizeBookPathKey(filePath: string, platform: NodeJS.Platform = process.platform): string {
  const resolved = path.resolve(filePath);
  return platform === 'win32' ? resolved.toLowerCase() : resolved;
}

/**
 * Safely parses OS launch argv (cold start or second-instance) for .spb / legacy .sapirabook paths.
 * Ignores argv[0] (executable), CLI switches (`-...`), and unrelated file extensions.
 * Resolves relative paths against `workingDirectory` and deduplicates repeated requests.
 */
export function extractSapiraBookPathsFromArgv(
  argv: string[],
  workingDirectory?: string,
  platform: NodeJS.Platform = process.platform,
): string[] {
  const baseDir = workingDirectory && workingDirectory.trim() ? workingDirectory : process.cwd();
  const seen = new Set<string>();
  const out: string[] = [];

  for (const raw of argv.slice(1)) {
    if (typeof raw !== 'string') continue;
    const cleaned = raw.trim().replace(/^"+|"+$/g, '');
    if (!cleaned || cleaned.startsWith('-')) continue;
    if (!isSapiraBookProjectPath(cleaned)) continue;
    const resolved = path.isAbsolute(cleaned) ? path.normalize(cleaned) : path.resolve(baseDir, cleaned);
    const key = platform === 'win32' ? resolved.toLowerCase() : resolved;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(resolved);
  }
  return out;
}

/** Deterministic FIFO queue with normalized path deduplication for cold/warm .spb activations. */
export class SpbOpenQueue {
  private readonly items: string[] = [];
  private readonly seen = new Set<string>();

  constructor(private readonly platform: NodeJS.Platform = process.platform) {}

  enqueue(filePath: string): boolean {
    if (!isSapiraBookProjectPath(filePath)) return false;
    const resolved = path.resolve(filePath.trim().replace(/^"+|"+$/g, ''));
    const key = normalizeBookPathKey(resolved, this.platform);
    if (this.seen.has(key)) return false;
    this.seen.add(key);
    this.items.push(resolved);
    return true;
  }

  enqueueMany(filePaths: string[]): number {
    let added = 0;
    for (const p of filePaths) {
      if (this.enqueue(p)) added++;
    }
    return added;
  }

  drain(): string[] {
    const out = [...this.items];
    this.items.length = 0;
    this.seen.clear();
    return out;
  }

  get size(): number {
    return this.items.length;
  }
}

export interface SpbOpenPayload {
  name: string;
  bytes?: Uint8Array;
  error?: 'file-too-large' | 'file-unreadable';
}

/**
 * Main-process-only validated local .spb reader.
 * Resolves symlinks via `realpath`, verifies regular non-empty file <= maxBytes,
 * and never mutates or deletes the source file.
 */
export async function readValidatedSapiraBookFile(
  filePath: string,
  maxBytes = SAPIRA_BOOK_PROJECT_MAX_BYTES,
): Promise<SpbOpenPayload | null> {
  const safeName = path.basename(filePath || 'project.spb');
  try {
    const resolved = await fs.promises.realpath(filePath);
    const fileStat = await fs.promises.stat(resolved);
    if (!fileStat.isFile()) return null;
    if (fileStat.size === 0) return { name: safeName, error: 'file-unreadable' };
    if (fileStat.size > maxBytes) return { name: safeName, error: 'file-too-large' };
    const bytes = await fs.promises.readFile(resolved);
    return { name: safeName, bytes };
  } catch {
    return { name: safeName, error: 'file-unreadable' };
  }
}
