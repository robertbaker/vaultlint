# Bug hunt log — 2026-12-12

**Status: all 11 findings fixed.** Regression tests: `packages/vault-ops/tests/bugHunt.test.ts`, `packages/vault-formats/tests/bugHunt.test.ts`, `packages/ai/tests/applyUriSuggestions.test.ts`, `apps/cli/tests/bugHuntRegressions.test.ts`, `apps/web/src/app/core/vault-store.storage.spec.ts`. `bun run check` and `bun run e2e` (30/30) pass.

## Fixes

1. New `replaceItemPassword()` in `password.ts` pushes the old password onto the front of `passwordHistory`, bumps `revisionDate`, and updates any `passwordRevisionDate`. Every regeneration path uses it: vault-ops, the CLI `batchUpdateReusedPasswords`, and the Web UI's single, selected and all-weak actions.
2. Global batch replaces skip an empty match that sits directly after a non-empty match. Each kept match is still substituted by the regex engine (sticky clone), so `$1`, `$&` and `$<name>` work as before.
3. The NUL bytes in `migration.ts` are now `\u0000` escapes. A test asserts that no `src` file contains a raw NUL.
4. and 5. Stored lint rules are filtered to known rule IDs and valid severities. Stored domain mappings must be an object with string targets.
5. A mapping is counted only when the hostname actually changed.
6. `tools/call` treats an omitted `arguments` as `{}`. `ping` is answered before initialization.
7. Added MIME types for `.woff2`, `.woff`, `.txt`, `.map` and `.webmanifest`.
8. Bitwarden CSV export percent-encodes commas in parseable URLs (`%2C`). Unparseable values still trigger the warning.
9. Enpass and RoboForm keep names as exported; only a blank name falls back.
10. `applyUriSuggestions` only touches login items.

Baseline: `bun run check` passes (CLI 172 tests, Web 91 tests). Findings marked **Confirmed** were reproduced with a throwaway script (the script was deleted afterwards).

## Findings

| #   | Severity | Location                                                                                                     | Bug                                                                                                                                                                                                                                                                                                                                                                  | Status                                                                                            |
| --- | -------- | ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| 1   | High     | `packages/vault-ops/src/password.ts` — `regenerateWeakPasswordsInVault`, `regenerateReusedPasswordsInVault`  | Overwrites `login.password` without pushing the old value into `passwordHistory`. The old password is still the live one on the website, so after an unsafe lint autofix, the Web UI "regenerate" action, or the CLI, the user loses the only working credential. `revisionDate` isn't bumped either, so `stale-password` still fires after a regeneration.          | Confirmed: history `undefined`, stale finding still present after `applyLintFixes({unsafe:true})` |
| 2   | Medium   | `packages/vault-ops/src/batch.ts` — `computeBatchFieldValue` ("all"/"non-empty" modes)                       | `String.replace(/.*/g, x)` also matches the empty string at the end, so pattern `.*` with replacement `X` turns `"abc"` into `"XX"`. "Replace the whole field" is a common batch edit, and both the preview and the apply step produce the doubled value.                                                                                                            | Confirmed: `"abc"` → `"XX"`                                                                       |
| 3   | Medium   | `packages/vault-ops/src/migration.ts`                                                                        | `migration.ts` contains literal NUL bytes (key separators on lines 198–202). Git classifies the file as **binary** (`Bin 0 -> 22345 bytes`), so diffs, PR review, `git log -p` and grep all skip it. Use `"\u0000"` escapes instead.                                                                                                                                 | Confirmed via `git show --stat`                                                                   |
| 4   | Low-Med  | `apps/web/src/app/core/vault-store.service.ts:332` (`readSavedLintProfile`) → `lintResult` computed (`:437`) | The lint profile saved in localStorage is only shape-checked, not validated. A stale or unknown rule id (for example after a rule rename) or a bad severity makes `resolveLintConfig` throw inside the `lintResult` computed, which breaks the lint panel until localStorage is cleared. Uploaded profiles go through `parseLintConfigJson`; stored ones should too. | Code inspection                                                                                   |
| 5   | Low      | `apps/web/src/app/core/vault-store.service.ts:370` (`loadInitialMappings`)                                   | `JSON.parse` result is not type-checked. A stored `null` or array makes `domainMappings` non-object, and later `Object.hasOwn(mappings, …)` throws.                                                                                                                                                                                                                  | Code inspection                                                                                   |
| 6   | Low      | `packages/vault-ops/src/uri.ts` — `applyDomainMappingsToVault`                                               | A mapping target that is not a valid hostname (e.g. `b.com:8080`) is silently ignored by `url.hostname =`, but the item is still counted as updated, so the UI/CLI reports changes that didn't happen. A case-only difference (`Example.com`) is also counted.                                                                                                       | Confirmed: count `1`, URI unchanged                                                               |
| 7   | Low      | `apps/cli/src/mcpServer.ts` — `tools/call`                                                                   | `params.arguments` is optional in MCP, but the server rejects an omitted value with "Tool arguments must be a JSON object." This breaks no-arg tools (`vaultlint_formats`, `vaultlint_rules`) for clients that omit it. Also `ping` is refused before `notifications/initialized`, although the spec allows ping.                                                    | Code inspection                                                                                   |
| 8   | Low      | `apps/cli/src/webServer.ts` — `MIME_TYPES`                                                                   | No entries for `.woff2`, `.txt` or `.map`. The built fonts (`media/*.woff2`) and `robots.txt` are served as `application/octet-stream` with `nosniff`. Browsers tolerate this for fonts today, but it's incorrect.                                                                                                                                                   | Confirmed against `apps/web/dist`                                                                 |
| 9   | Low      | `packages/vault-formats/src/adapters/bitwarden.ts` (CSV export)                                              | A URI containing a comma (`?b=1,2`) is split into two URIs on round-trip. A warning is emitted, but percent-encoding `,` as `%2C` on export would make this lossless.                                                                                                                                                                                                | Confirmed by round-trip; warned                                                                   |
| 10  | Nit      | `enpass.ts:233`, `roboform.ts:119`                                                                           | Item names are trimmed on import (no warning), unlike other adapters.                                                                                                                                                                                                                                                                                                | Confirmed by round-trip                                                                           |
| 11  | Nit      | `packages/ai/src/base-provider.ts` — `applyUriSuggestions`                                                   | Creates `item.login = {}` on non-login items (cards, identities) when the model returns a suggestion for them.                                                                                                                                                                                                                                                       | Code inspection                                                                                   |

## Where I checked

### packages/vault-schema

- `src/index.ts`: `buildVaultItemRefs`, `getUriString`, `getSafeUriDisplayLabel`, `extractDomainParts` (ports, IP literals, two-part TLDs), `inferItemType`. No bugs found.

### packages/vault-ops

- `uri.ts`: `redactUriCredentials`, `findInvalidUriFindings`, `normalizeVaultItems`, `applyDomainMappingsToVault` (#6), `suggestSubdomainMappings`.
- `batch.ts`: variable expansion, `$` escaping, target modes, preview/apply parity (#2).
- `password.ts`: weak rules, generator (rejection sampling, shuffle), HIBP k-anonymity (5-char prefix only, response validation), regeneration (#1).
- `duplicates.ts`: grouping key (type + name), `mergeIntoPrimary` (URI dedupe, password history, notes, fields, passkeys, dates), `mergeDuplicateIndices`, `mergeAllDuplicateGroups`. No bugs found.
- `lint.ts`: config resolution and validation, every rule, the autofix pipeline and its ordering, HTTP→HTTPS `:80` handling (#1 shows up here too).
- `health.ts`, `aegis.ts`: no bugs found.
- `migration.ts`: matching index only skimmed (#3).

### packages/vault-formats

- `registry.ts`: detection, encrypted rejection (KDBX magic, Bramble, PGP head, Proton `data.pgp`), ZIP payload selection, sync/async paths.
- `csv.ts`: RFC 4180 parser and serializer, BOM handling, quoting.
- `xml.ts`: entity decoding, CDATA and comments, strict mode, invalid XML characters.
- All 20 adapters: round-trip probe with commas, quotes, CR/LF, edge whitespace, `=`/`+` prefixes, unicode, TOTP, Android URIs (#9, #10). Every other loss was covered by an export warning.

### apps/cli

- `webServer.ts`: path traversal (decode, realpath, root check), Host/Origin checks against DNS rebinding and CSRF, JSON content-type enforcement, body limit, method checks, compression, cache headers (#8). No security bugs found.
- `mcpServer.ts`: argument validation, new-output-path enforcement, init handshake, tool dispatch (#7).
- `vaultService.ts`: UTF-16 BOM decoding, PGP rejection, atomic save, HIBP, mobile URI checks (opt-in), reachability (credentials stripped before requests, concurrency 4), `applyRedirectUpdates`.
- `vendorCli/runner.ts`: no shell, guard on metacharacters in the Windows `.cmd` shim, secret redaction.
- `vendorCli/bitwarden.ts`: push stale-revision guard, folder remapping, deletes go to trash. No bugs found.

### apps/web

- `core/storage.token.ts`, `core/vault-draft.service.ts`: opt-in encrypted IndexedDB draft, TTL, revision queue. Confirmed nothing secret is written to localStorage.
- `core/vault-store.service.ts`: lint profile and domain mapping persistence (#4, #5), lint autofix flow, HIBP flow.

### packages/ai

- `base-provider.ts`: sanitization (names and hostnames only; scheme-less `user:pass@host` and single-label values dropped), positional ID restore, JSON extraction, apply helpers (#11).

## Round 2 (also fixed)

| #   | Severity | Location                                                       | Bug                                                                                                                                                                                                                                                                | Fix                                                                                                                                           |
| --- | -------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| 12  | High     | `apps/web/src/app/core/vault-store.service.ts` — `updateItem`  | Saving any edit in the item dialog, even a rename, rebuilt every URI as `{ uri }`. That dropped Bitwarden URI match settings and turned plain-string URIs into objects. A manual password change also kept no history and didn't refresh `revisionDate`.           | New `mergeEditedUris()` keeps unchanged entries as they were. A changed password goes through `replaceItemPassword`. New items get `type: 1`. |
| 13  | High     | `vault-store.service.ts` — `pushToVendorCli`                   | After a push, the local vault became the new baseline. Items and folders created locally kept local IDs, and edited items kept stale `revisionDate`s, so the next push failed its freshness check ("changed in Bitwarden after it was read" / "no longer exists"). | After a successful push, re-read the vault from the vendor CLI. If the vault was edited during the push, unlink it and ask for a reload.      |
| 14  | Medium   | `packages/vault-ops/src/migration.ts` — `mergeVaultMigration`  | Resolving a password conflict dropped the losing password entirely, the same class of bug as #1.                                                                                                                                                                   | The losing password is added to `passwordHistory`.                                                                                            |
| 15  | Medium   | `apps/cli/src/duplicateService.ts` — `mergeEntries`            | Notes were deduplicated with a plain substring test, so "PIN 12" was dropped when the kept note said "PIN 123".                                                                                                                                                    | Compare whole paragraphs, as vault-ops does.                                                                                                  |
| 16  | Medium   | `apps/cli/src/vaultManager.ts`                                 | Another file with raw NUL bytes (SARIF fingerprint keys), so git treated it as binary too.                                                                                                                                                                         | `\u0000` escapes (the fingerprint hashes don't change). A CLI test now scans every tracked file.                                              |
| 17  | Low      | `packages/vault-ops/src/uri.ts` — `applyDomainMappingsToVault` | A mapping key with uppercase letters (`Mail.Google.com`, from the Web UI or a mappings file) never matched, because URL parsing lower-cases hostnames.                                                                                                             | Case-insensitive key lookup; an exact-case key still wins.                                                                                    |
| 18  | Low      | `vault-store.service.ts` — `regeneratePassword`                | Unlike the bulk action, regenerating a single item didn't check the item type, so it could graft a login onto a card or note.                                                                                                                                      | Logins only.                                                                                                                                  |

Round-2 areas checked: `zip.ts` (bounds, limits, CRC, data descriptors) and `fidelity.ts`; CLI `cli.ts`, `vaultManager.ts` (config, report path guards, pipeline order, save, backup), `duplicateService.ts`, `domainMappingService.ts`; the 1Password vendor CLI mapping; the AI providers, HTTP client (no redirects, key redaction, retry cap) and registry; the Web store's item CRUD, merge, redirect and dead-link fixes, batch edit, mappings and vendor load/plan/push; the explorer's row identity and selection; the edit dialog's save path; migration matching and merge.

## Round 3 (also fixed)

| #   | Severity | Location                                                | Bug                                                                                                                                                                                                                                                              | Fix                                                                                                                      |
| --- | -------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| 19  | Medium   | `packages/vault-formats/src/adapters/onepassword.ts`    | Each 1PUX export→import cycle added another `Custom Fields: ` prefix to every custom field name (`PIN` → `Custom Fields: PIN` → `Custom Fields: Custom Fields: PIN` …). Found by a 60-item round-trip fuzz across all 20 formats; every other format was stable. | Don't prefix fields from vaultlint's own `Section_custom_fields` section.                                                |
| 20  | Medium   | `apps/web/src/app/features/batch-edit-panel`            | After a preview, changing the field, mode, pattern or replacement left the old preview on screen, while Apply used the new values. The user could apply an edit they had never previewed.                                                                        | A preview is shown only while its inputs are unchanged.                                                                  |
| 21  | Low-Med  | `apps/web/src/app/features/lint-panel` — `loadProfiles` | A saved named lint profile with one unknown rule (e.g. after a rule rename) was discarded entirely, without any notice.                                                                                                                                          | New shared `sanitizeLintConfig()` in vault-ops drops only the invalid rules. The store's saved profile (#4) uses it too. |
| 22  | Nit      | `apps/cli/src/cliInteractive.ts`                        | Undo/Redo with nothing to undo still marked the session "unsaved".                                                                                                                                                                                               | Check `canUndo()`/`canRedo()` first.                                                                                     |

Round-3 areas checked: `cliInteractive.ts` (session loop, tracked mutations, save, backup, report export), the `undoRedoManager`; the vendor CLIs for Proton Pass, Dashlane, NordPass and Keeper (all read-only); the Web UI's batch-edit, migration, lint, security and AI panels (the AI key stays in memory only); the LastPass adapter; a round-trip fuzz of all 20 formats (stability after two cycles, plus logins' name, username, password, URIs and notes against the source). Every other difference was covered by an export warning; Firefox CSV has no name column and Enpass CSV and RoboForm CSV omit non-logins, all of which are warned.

## Not checked yet

- Field-by-field mapping against real exports from each vendor (only synthetic round trips were run)
- Web UI templates and accessibility beyond what the E2E suite covers
- `apps/site`
