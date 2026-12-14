import fs from 'node:fs';
import path from 'node:path';

export type UserPluginKind = 'source' | 'theme';

export interface UserPluginFeedItem {
  title: string;
  author?: string;
  url: string;
  kind?: 'rss' | 'stream';
}

export interface UserPluginThemeSpec {
  accent: string;
  accent2?: string;
  bg?: string;
  surface1?: string;
  surface2?: string;
}

export interface UserPluginManifest {
  id: string;
  name: string;
  version: string;
  author: string;
  license: string;
  kind: UserPluginKind;
  rightsDeclaration: 'legal-and-authorized';
  description: string;
  permissions: string[];
  feeds?: UserPluginFeedItem[];
  theme?: UserPluginThemeSpec;
}

export interface PluginValidationResult {
  ok: boolean;
  plugin?: UserPluginManifest;
  code?: 'invalid_json' | 'invalid_schema' | 'copyright_blocked' | 'security_blocked';
  reason?: string;
}

const MAX_PLUGIN_BYTES = 512 * 1024;
const ID_REGEX = /^[a-z0-9][a-z0-9.-]{2,63}$/;
const VERSION_REGEX = /^\d+\.\d+\.\d+(-[a-zA-Z0-9.-]+)?$/;
const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

// Blocked copyright-infringing, piracy, DRM-bypass, and unauthorized ripper terms
const BLOCKED_COPYRIGHT_TERMS = [
  'piratebay',
  'thepiratebay',
  '1337x',
  'rarbg',
  'yts.',
  'yify',
  'nyaa.si',
  'rutracker',
  'filelist',
  'kickasstorrent',
  'torrent',
  'magnet:',
  'warez',
  'cracked',
  'keygen',
  'streamrip',
  'yt-dlp',
  'youtube-dl',
  'spotify-dl',
  'spotdl',
  'deezer-dl',
  'deemix',
  'tidal-dl',
  'apple-music-dl',
  'widevine',
  'drm-bypass',
  'drm bypass',
  'drm-remove',
  'remove drm',
  'decrypt drm',
  'mp3skull',
  'mp3juices',
  'y2mate',
  'flvto',
  'savefrom',
  'ssyoutube',
  'fmovies',
  '123movies',
  'soap2day',
  'putlocker',
  'gomovies',
  'cuevana',
  'pelisplus',
  'libgen',
  'z-lib',
  'real-debrid',
  'alldebrid',
  'free-iptv',
  'iptv-crack',
];

// Commercial streaming platforms whose content cannot be scraped/re-distributed via plugins
const BLOCKED_COMMERCIAL_DOMAINS = [
  'youtube.com',
  'youtu.be',
  'music.youtube.com',
  'spotify.com',
  'open.spotify.com',
  'music.apple.com',
  'netflix.com',
  'disneyplus.com',
  'hbomax.com',
  'max.com',
  'primevideo.com',
  'deezer.com',
  'tidal.com',
  'qobuz.com',
  'hulu.com',
  'crunchyroll.com',
  'audible.com',
];

const BLOCKED_CODE_PATTERNS = [
  /<script\b/i,
  /\beval\s*\(/i,
  /\bnew\s+Function\s*\(/i,
  /\bchild_process\b/i,
  /\brequire\s*\(/i,
  /javascript:/i,
];

function isBlockedHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !host ||
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '::' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    /^127\.|^10\.|^192\.168\.|^169\.254\.|^0\.|^172\.(1[6-9]|2\d|3[01])\.|^fc|^fd|^fe80|^::ffff:/i.test(
      host
    )
  ) {
    return true;
  }
  return false;
}

function matchesBlockedDomain(hostname: string): string | null {
  const host = hostname.toLowerCase();
  for (const blocked of BLOCKED_COMMERCIAL_DOMAINS) {
    if (host === blocked || host.endsWith(`.${blocked}`)) {
      return blocked;
    }
  }
  return null;
}

function findBlockedCopyrightTerm(text: string): string | null {
  const lower = text.toLowerCase();
  for (const term of BLOCKED_COPYRIGHT_TERMS) {
    if (lower.includes(term)) return term;
  }
  return null;
}

export function validateUserPluginRaw(rawText: string): PluginValidationResult {
  if (typeof rawText !== 'string' || Buffer.byteLength(rawText, 'utf8') > MAX_PLUGIN_BYTES) {
    return {
      ok: false,
      code: 'security_blocked',
      reason: 'Plugin file exceeds maximum allowed size (512 KB).',
    };
  }

  for (const pattern of BLOCKED_CODE_PATTERNS) {
    if (pattern.test(rawText)) {
      return {
        ok: false,
        code: 'security_blocked',
        reason: 'Executable script patterns are not permitted in Sapira declarative plugins.',
      };
    }
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, code: 'invalid_json', reason: 'Invalid JSON syntax.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, code: 'invalid_schema', reason: 'Plugin manifest must be a JSON object.' };
  }

  const obj = parsed as Record<string, unknown>;
  const id = typeof obj.id === 'string' ? obj.id.trim().toLowerCase() : '';
  const name = typeof obj.name === 'string' ? obj.name.trim() : '';
  const version = typeof obj.version === 'string' ? obj.version.trim() : '';
  const author = typeof obj.author === 'string' ? obj.author.trim() : '';
  const license = typeof obj.license === 'string' ? obj.license.trim() : '';
  const description = typeof obj.description === 'string' ? obj.description.trim() : '';
  const kind = obj.kind as UserPluginKind;
  const rightsDeclaration = obj.rightsDeclaration;

  if (!ID_REGEX.test(id) || id.startsWith('org.sapira.')) {
    return {
      ok: false,
      code: 'invalid_schema',
      reason: 'Plugin id must be lowercase reverse-domain (e.g. com.author.myplugin) and cannot use reserved org.sapira.*.',
    };
  }
  if (!name || name.length > 64) {
    return { ok: false, code: 'invalid_schema', reason: 'Plugin name is required (max 64 chars).' };
  }
  if (!VERSION_REGEX.test(version)) {
    return { ok: false, code: 'invalid_schema', reason: 'Version must follow semver (e.g. 1.0.0).' };
  }
  if (!author || author.length > 64) {
    return { ok: false, code: 'invalid_schema', reason: 'Author is required (max 64 chars).' };
  }
  if (!license || license.length > 48) {
    return { ok: false, code: 'invalid_schema', reason: 'License is required (e.g. MIT, CC-BY-4.0, Public Domain).' };
  }
  if (!['source', 'theme'].includes(kind)) {
    return {
      ok: false,
      code: 'invalid_schema',
      reason: 'Supported plugin kinds are: "source" or "theme".',
    };
  }
  if (rightsDeclaration !== 'legal-and-authorized') {
    return {
      ok: false,
      code: 'copyright_blocked',
      reason: 'Plugin must declare "rightsDeclaration": "legal-and-authorized" confirming all content is legal / public domain / licensed.',
    };
  }

  // Scan all metadata text against copyright/piracy policy
  const metaBlob = [id, name, author, license, description].join(' ');
  const flaggedMeta = findBlockedCopyrightTerm(metaBlob);
  if (flaggedMeta) {
    return {
      ok: false,
      code: 'copyright_blocked',
      reason: `Blocked by Sapira copyright policy (restricted term: "${flaggedMeta}").`,
    };
  }

  const permissions = Array.isArray(obj.permissions)
    ? obj.permissions.filter((p): p is string => typeof p === 'string').slice(0, 12)
    : [];

  let safeFeeds: UserPluginFeedItem[] | undefined;
  if (kind === 'source') {
    if (!Array.isArray(obj.feeds) || obj.feeds.length === 0 || obj.feeds.length > 100) {
      return {
        ok: false,
        code: 'invalid_schema',
        reason: 'Source plugins must provide between 1 and 100 feed/stream entries.',
      };
    }
    safeFeeds = [];
    for (const rawItem of obj.feeds) {
      if (!rawItem || typeof rawItem !== 'object') {
        return { ok: false, code: 'invalid_schema', reason: 'Invalid feed entry.' };
      }
      const item = rawItem as Record<string, unknown>;
      const fTitle = typeof item.title === 'string' ? item.title.trim() : '';
      const fAuthor = typeof item.author === 'string' ? item.author.trim() : undefined;
      const fUrl = typeof item.url === 'string' ? item.url.trim() : '';
      const fKind = item.kind === 'stream' ? 'stream' : 'rss';

      if (!fTitle || !fUrl) {
        return { ok: false, code: 'invalid_schema', reason: 'Each feed requires a title and https:// url.' };
      }

      const flaggedFeed = findBlockedCopyrightTerm(`${fTitle} ${fAuthor || ''} ${fUrl}`);
      if (flaggedFeed) {
        return {
          ok: false,
          code: 'copyright_blocked',
          reason: `Blocked by Sapira copyright policy (restricted term in feed: "${flaggedFeed}").`,
        };
      }

      let parsedUrl: URL;
      try {
        parsedUrl = new URL(fUrl);
      } catch {
        return { ok: false, code: 'invalid_schema', reason: `Invalid URL: ${fUrl}` };
      }
      if (parsedUrl.protocol !== 'https:') {
        return {
          ok: false,
          code: 'security_blocked',
          reason: 'Only HTTPS URLs are permitted in source plugins.',
        };
      }
      if (isBlockedHost(parsedUrl.hostname)) {
        return {
          ok: false,
          code: 'security_blocked',
          reason: 'Private or local network URLs are not permitted in plugins.',
        };
      }
      const blockedDomain = matchesBlockedDomain(parsedUrl.hostname);
      if (blockedDomain) {
        return {
          ok: false,
          code: 'copyright_blocked',
          reason: `Blocked by Sapira copyright policy: unauthorized commercial platform domain (${blockedDomain}).`,
        };
      }

      safeFeeds.push({
        title: fTitle.slice(0, 120),
        author: fAuthor?.slice(0, 80),
        url: parsedUrl.toString(),
        kind: fKind,
      });
    }
  }

  let safeTheme: UserPluginThemeSpec | undefined;
  if (kind === 'theme') {
    const rawTheme = obj.theme as Record<string, unknown> | undefined;
    if (!rawTheme || typeof rawTheme.accent !== 'string' || !HEX_COLOR_REGEX.test(rawTheme.accent)) {
      return {
        ok: false,
        code: 'invalid_schema',
        reason: 'Theme plugins require a valid hex color in theme.accent (e.g. "#7dd3fc").',
      };
    }
    const pickHex = (v: unknown) => (typeof v === 'string' && HEX_COLOR_REGEX.test(v) ? v : undefined);
    safeTheme = {
      accent: rawTheme.accent,
      accent2: pickHex(rawTheme.accent2),
      bg: pickHex(rawTheme.bg),
      surface1: pickHex(rawTheme.surface1),
      surface2: pickHex(rawTheme.surface2),
    };
  }

  return {
    ok: true,
    plugin: {
      id,
      name,
      version,
      author,
      license,
      kind,
      rightsDeclaration: 'legal-and-authorized',
      description: description.slice(0, 260),
      permissions,
      feeds: safeFeeds,
      theme: safeTheme,
    },
  };
}

export function listInstalledUserPlugins(pluginsDir: string): UserPluginManifest[] {
  if (!fs.existsSync(pluginsDir)) return [];
  const results: UserPluginManifest[] = [];
  let entries: string[];
  try {
    entries = fs.readdirSync(pluginsDir);
  } catch {
    return [];
  }
  for (const file of entries) {
    if (!file.endsWith('.json')) continue;
    try {
      const raw = fs.readFileSync(path.join(pluginsDir, file), 'utf8');
      const checked = validateUserPluginRaw(raw);
      if (checked.ok && checked.plugin) {
        results.push(checked.plugin);
      }
    } catch {
      // Skip unreadable files
    }
  }
  return results;
}

export const SAMPLE_USER_PLUGIN_TEMPLATE: UserPluginManifest = {
  id: 'com.example.public-radio-pack',
  name: 'Public Domain & Community Feeds',
  version: '1.0.0',
  author: 'Community Author',
  license: 'CC0-1.0 / Public Domain',
  kind: 'source',
  rightsDeclaration: 'legal-and-authorized',
  description: 'Curated public-domain and Creative Commons RSS feeds for Sapira.',
  permissions: ['playback:play', 'queue:write'],
  feeds: [
    {
      title: 'NASA Curious Universe (Public Domain)',
      author: 'NASA',
      url: 'https://feeds.megaphone.fm/NSP3099280366',
      kind: 'rss',
    },
  ],
};
