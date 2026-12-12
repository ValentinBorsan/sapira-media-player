import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { getFfmpegPath } from './ffmpegEngine';
import { rawImageExtensions } from './imageFormats';

const run = promisify(execFile);
const maxPngBytes = 128 * 1024 * 1024;
const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const maxConcurrentDecodes = 3;
const waiting: Array<() => void> = [];
let active = 0;

export async function decodeImage(filePath: string, ext: string, thumbnail: boolean, signal: AbortSignal): Promise<Buffer | null> {
  if (active >= maxConcurrentDecodes) await new Promise<void>((resolve) => waiting.push(resolve));
  else active++;

  try {
    if (signal.aborted) return null;
    return await convertToPng(filePath, ext, thumbnail, signal);
  } finally {
    const next = waiting.shift();
    if (next) next();
    else active--;
  }
}

async function convertToPng(filePath: string, ext: string, thumbnail: boolean, signal: AbortSignal): Promise<Buffer | null> {
  const temporary = await mkdtemp(path.join(os.tmpdir(), 'sapira-image-'));
  try {
    const output = path.join(temporary, 'preview.png');
    const maxSide = thumbnail ? 320 : 5600;
    const ffmpeg = getFfmpegPath();
    const decoders: Array<[string, string[]]> = [];
    const options = { timeout: 20000, maxBuffer: 64 * 1024, windowsHide: true, signal };
    if (process.platform === 'darwin') {
      try {
        const { stdout } = await run('/usr/bin/sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', filePath], options);
        const dimensions = [...stdout.matchAll(/^\s*pixel(?:Width|Height): (\d+)/gm)].map((match) => Number(match[1]));
        if (dimensions.length === 2) {
          const resize = Math.max(...dimensions) > maxSide ? ['-Z', String(maxSide)] : [];
          decoders.push(['/usr/bin/sips', ['-s', 'format', 'png', ...resize, filePath, '--out', output]]);
        }
      } catch {
        // Try the other decoders if Image I/O cannot read the image metadata.
      }
    }
    const raw = rawImageExtensions.has(ext);
    const magickFormat = raw ? 'DNG' : ({
      tif: 'TIFF', tiff: 'TIFF', psd: 'PSD', psb: 'PSB', heic: 'HEIC',
      heif: 'HEIC', tga: 'TGA', jp2: 'JP2', j2k: 'J2K',
    } as Record<string, string>)[ext];
    const magick: [string, string[]] = ['magick', [
      '-limit', 'memory', '384MiB', '-limit', 'map', '512MiB', '-limit', 'disk', '1GiB',
      `${magickFormat}:${filePath}[0]`, '-auto-orient', '-thumbnail', `${maxSide}x${maxSide}>`, output,
    ]];
    if (raw) decoders.push(magick);
    if (ffmpeg) {
      const inputFormat = ext === 'tga'
        ? ['-f', 'image2', '-pattern_type', 'none']
        : ['-format_whitelist', 'tiff_pipe,psd_pipe,j2k_pipe,mov'];
      decoders.push([ffmpeg, [
        '-nostdin', '-v', 'error', '-protocol_whitelist', 'file', ...inputFormat,
        '-max_pixels', '100000000', '-i', filePath, '-map', '0:v:0',
        '-frames:v', '1', '-vf', `scale=w='min(iw,${maxSide})':h='min(ih,${maxSide})':force_original_aspect_ratio=decrease`,
        '-threads', '2', '-pix_fmt', 'rgba', '-y', output,
      ]]);
    }
    if (!raw && magickFormat) decoders.push(magick);

    for (const [binary, args] of decoders) {
      if (signal.aborted) break;
      try {
        await run(binary, args, options);
        const size = (await stat(output)).size;
        if (size <= pngSignature.length || size > maxPngBytes) continue;
        const png = await readFile(output, { signal });
        if (png.subarray(0, pngSignature.length).equals(pngSignature)) return png;
      } catch {
        // Unsupported or damaged images may still be readable by a fallback decoder.
      } finally {
        await rm(output, { force: true });
      }
    }
    return null;
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}
