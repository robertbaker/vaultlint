import {
  extractDomainParts,
  getUriString,
  withUpdatedUri,
  type VaultData,
  type VaultItem,
} from "@vaultlint/vault-schema";

const OPAQUE_ADDRESS_SCHEME = /^(?:mailto|tel|sms|sip|sips|xmpp|im|callto|facetime):(?!\/\/)/i;

/**
 * Mask the password in a `user:password@host` URI userinfo for display in CLI tables and listings.
 * Works on schemeless values too; the username and everything after `@` are left untouched.
 */
export function redactUriCredentials(uri: string): string {
  // Opaque schemes such as `mailto:user@example.com` carry an address, not `user:password@`.
  if (OPAQUE_ADDRESS_SCHEME.test(uri)) return uri;
  // Userinfo ends at the LAST "@" of the authority, so a password may itself contain "@".
  return uri.replace(/^((?:[a-z][a-z0-9+.-]*:\/\/)?[^/?#@\s:]*):[^/?#\s]*@/i, "$1:***@");
}

export interface InvalidUriFinding {
  item: VaultItem;
  index: number;
  invalidUris: string[];
}

function parseUriForDomainMapping(value: string): { url: URL; schemeLess: boolean } | undefined {
  try {
    const url = new URL(value);
    if (url.hostname) return { url, schemeLess: false };
  } catch {
    // Try a scheme-less web address below.
  }
  try {
    const url = new URL(`https://${value}`);
    if (url.hostname) return { url, schemeLess: true };
  } catch {
    // Not a URL with a host that can be mapped.
  }
  return undefined;
}

/** Find vault items containing malformed or schemeless URIs. */
export function findInvalidUriFindings(vaultData: VaultData): InvalidUriFinding[] {
  const list: InvalidUriFinding[] = [];
  vaultData.items.forEach((item, index) => {
    const uris = item.login?.uris ?? [];
    const invalidUris: string[] = [];
    for (const entry of uris) {
      const str = getUriString(entry);
      if (!str) continue;
      if (str.startsWith("androidapp://") || str.startsWith("iosapp://")) {
        const prefix = str.startsWith("androidapp://") ? "androidapp://" : "iosapp://";
        if (str.length <= prefix.length) invalidUris.push(str);
        continue;
      }
      try {
        const parsed = new URL(str);
        if (!parsed.hostname) invalidUris.push(str);
      } catch {
        invalidUris.push(str);
      }
    }
    if (invalidUris.length > 0) {
      list.push({ item, index, invalidUris });
    }
  });
  return list;
}

/** Normalize all item names (lowercase, strip protocol) and URIs (origin-only) in-place. */
export function normalizeVaultItems(vaultData: VaultData): number {
  let modified = 0;
  for (const item of vaultData.items) {
    if (item.name) {
      const nextName = item.name.toLowerCase().replace(/^https?:\/\//, "");
      if (nextName !== item.name) {
        item.name = nextName;
        modified++;
      }
    }
    if (item.login?.uris) {
      item.login.uris = item.login.uris.map((u) => {
        const cur = getUriString(u);
        try {
          const url = new URL(cur);
          // Hostless URIs (mailto:, file:, javascript:) have no origin to reduce to.
          if (!url.hostname) return u;
          const origin = `${url.protocol}//${url.hostname}${url.port ? `:${url.port}` : ""}`;
          if (origin !== cur) modified++;
          return withUpdatedUri(u, origin);
        } catch {
          return u;
        }
      });
      // Reducing to origin-only can collapse distinct paths into the same URI; keep one of each
      // (URI + match rule) so the item does not end up listing the same site twice.
      const seen = new Set<string>();
      item.login.uris = item.login.uris.filter((u) => {
        const match = typeof u === "object" && u !== null ? u.match : undefined;
        const key = `${getUriString(u)}\u0000${match ?? ""}`;
        if (seen.has(key)) {
          modified++;
          return false;
        }
        seen.add(key);
        return true;
      });
    }
  }
  return modified;
}

/** Apply host-to-host domain mappings across all vault item URIs in-place. */
export function applyDomainMappingsToVault(
  vaultData: VaultData,
  mappings: Record<string, string>,
): number {
  let updated = 0;
  // Hostnames are case-insensitive, and URL parsing lower-cases them: match keys such as
  // "Mail.Google.com" too. An exact-case key wins over a case-folded one.
  const byLowerHost = new Map<string, string>();
  for (const [from, to] of Object.entries(mappings)) {
    const lower = from.toLowerCase();
    if (from === lower || !byLowerHost.has(lower)) byLowerHost.set(lower, to);
  }
  for (const item of vaultData.items) {
    if (!item.login?.uris) continue;
    item.login.uris = item.login.uris.map((u) => {
      const cur = getUriString(u);
      if (!cur) return u;
      const parsed = parseUriForDomainMapping(cur);
      if (parsed) {
        const { url, schemeLess } = parsed;
        const mapped = Object.hasOwn(mappings, url.hostname)
          ? mappings[url.hostname]
          : byLowerHost.get(url.hostname.toLowerCase());
        const previousHostname = url.hostname;
        if (mapped) url.hostname = mapped;
        // The hostname setter ignores invalid targets (e.g. "host:8080"), and case-only mappings
        // normalize back to the same host: neither is a change worth counting.
        if (mapped && url.hostname !== previousHostname) {
          updated++;
          let nextUri = url.toString();
          if (schemeLess) {
            nextUri = nextUri.replace(/^https:\/\//i, "");
            if (url.pathname === "/" && !url.search && !url.hash && !cur.endsWith("/")) {
              nextUri = nextUri.slice(0, -1);
            }
          } else if (url.pathname === "/" && !url.search && !url.hash && !cur.endsWith("/")) {
            nextUri =
              !url.username && !url.password
                ? url.origin
                : nextUri.endsWith("/")
                  ? nextUri.slice(0, -1)
                  : nextUri;
          }
          return withUpdatedUri(u, nextUri);
        }
      }
      const exactMapping = Object.hasOwn(mappings, cur) ? mappings[cur] : undefined;
      if (exactMapping && exactMapping !== cur) {
        updated++;
        return withUpdatedUri(u, exactMapping);
      }
      return u;
    });
  }
  return updated;
}

/** Suggest subdomain -> registrable domain mappings from existing vault URIs. */
export function suggestSubdomainMappings(
  vaultData: VaultData,
  existingMappings: Record<string, string>,
): Record<string, string> {
  const suggestions = Object.create(null) as Record<string, string>;
  for (const item of vaultData.items) {
    for (const u of item.login?.uris ?? []) {
      const { hostname, domainTld, subDomain } = extractDomainParts(getUriString(u));
      if (!hostname || !domainTld || !subDomain || subDomain === "www") continue;
      if (!Object.hasOwn(existingMappings, hostname) || !existingMappings[hostname]) {
        suggestions[hostname] = domainTld;
      }
    }
  }
  return suggestions;
}
