export const browserImageTypes: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
  webp: 'image/webp', gif: 'image/gif', avif: 'image/avif',
  apng: 'image/apng', bmp: 'image/bmp', ico: 'image/x-icon',
};

export const rawImageExtensions = new Set([
  'raw', 'dng', 'cr2', 'cr3', 'nef', 'nrw', 'arw', 'raf',
  'rw2', 'orf', 'pef', 'srw', 'rwl',
]);

export const convertedImageExtensions = new Set([
  'tif', 'tiff', 'psd', 'psb', 'heic', 'heif', 'tga', 'jp2', 'j2k',
  ...rawImageExtensions,
]);

export const imageExtensions = [
  ...Object.keys(browserImageTypes), ...convertedImageExtensions,
];
