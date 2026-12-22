/**
 * Single source of truth for the Sapira Desktop application version in the renderer.
 * Injected at build time from package.json via Vite `define.__APP_VERSION__`.
 * Runtime Electron calls (`window.sapira.getAppVersion()`) return `app.getVersion()`,
 * which reads the same `package.json` version.
 */
export const APP_VERSION: string =
  typeof __APP_VERSION__ === 'string' && __APP_VERSION__.trim()
    ? __APP_VERSION__.trim().replace(/^v/i, '')
    : '0.6.4';
