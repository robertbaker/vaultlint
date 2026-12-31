/** Where the changelog modal reads from. The release tool writes this file. */
export const CHANGELOG_URL =
  "https://raw.githubusercontent.com/robertbaker/vaultlint/main/CHANGELOG.md";
export const CHANGELOG_PAGE_URL = "https://github.com/robertbaker/vaultlint/blob/main/CHANGELOG.md";

export const CHANGELOG_CACHE_KEY = "vaultlint:changelog-cache";
/** The running version last seen on a page load. */
export const CHANGELOG_SEEN_KEY = "vaultlint:last-seen-version";
/** The version the changelog was last opened at, so "new since" survives the update toast. */
export const CHANGELOG_READ_KEY = "vaultlint:changelog-read";

export * from "@r5industries/shared/changelog";
