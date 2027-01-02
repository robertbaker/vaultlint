import { getUriString, type VaultUri } from "@vaultlint/vault-schema";

// Hosts that usually have no public certificate: loopback, RFC 1918 / link-local / CGNAT ranges,
// IPv6 loopback / ULA / link-local, single-label intranet names (`http://router`), and the
// special-use or home-network suffixes `.localhost`, `.local`, `.lan`, `.home.arpa`, `.internal`.
const PRIVATE_OR_LOCAL_HOST_RE =
  /^(?:localhost|[a-z0-9-]+|127\.\d+\.\d+\.\d+|0\.0\.0\.0|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[0-1])\.\d+\.\d+|169\.254\.\d+\.\d+|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d+\.\d+|\[(?:::1|f[cd][0-9a-f]*:[^\]]*|fe[89ab][0-9a-f]*:[^\]]*)\]|.*\.(?:localhost|local|lan|home\.arpa|internal))\.?$/i;
const SCHEMELESS_HOST_RE =
  /^(?:[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}|localhost|\d{1,3}(?:\.\d{1,3}){3})(?::\d+)?(?:[/?#].*)?$/i;

export function uriDuplicateKey(uri: VaultUri): string {
  const match = typeof uri === "string" ? null : (uri.match ?? null);
  return JSON.stringify([getUriString(uri).trim(), match]);
}

export function isUriMalformed(str: string): boolean {
  if (!str) return false;
  if (str !== str.trim()) return true;
  if (str.startsWith("androidapp://") || str.startsWith("iosapp://")) {
    const prefix = str.startsWith("androidapp://") ? "androidapp://" : "iosapp://";
    return str.length <= prefix.length;
  }
  try {
    const parsed = new URL(str);
    return !parsed.hostname;
  } catch {
    return true;
  }
}

export function isInsecureHttpUri(str: string): boolean {
  if (!str) return false;
  try {
    const parsed = new URL(str.trim());
    return parsed.protocol === "http:" && !PRIVATE_OR_LOCAL_HOST_RE.test(parsed.hostname);
  } catch {
    return false;
  }
}

export function tryFixMalformedUri(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("androidapp://") || trimmed.startsWith("iosapp://")) {
    const prefix = trimmed.startsWith("androidapp://") ? "androidapp://" : "iosapp://";
    return trimmed !== raw && trimmed.length > prefix.length ? trimmed : null;
  }
  let hasHost = false;
  try {
    hasHost = Boolean(new URL(trimmed).hostname);
  } catch {
    hasHost = false;
  }
  if (hasHost) return trimmed !== raw ? trimmed : null;
  // "example.com:8080" and "localhost:3000" parse as opaque schemes with no hostname.
  if (SCHEMELESS_HOST_RE.test(trimmed)) {
    const candidate = `https://${trimmed}`;
    try {
      if (new URL(candidate).hostname) return candidate;
    } catch {
      return null;
    }
  }
  return null;
}

export function tryUpgradeHttpUri(raw: string): string | null {
  const trimmed = raw.trim();
  if (!isInsecureHttpUri(trimmed)) return null;
  // An explicit :80 is http's default port; keeping it on https would point at the wrong port.
  return trimmed
    .replace(/^http:\/\/([^/?#@]*@)?([^/?#:@]+|\[[^\]]+\]):80(?=[/?#]|$)/i, "http://$1$2")
    .replace(/^http:\/\//i, "https://");
}
