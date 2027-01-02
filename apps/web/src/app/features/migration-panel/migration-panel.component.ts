import { Component, computed, effect, input, output, signal, untracked } from "@angular/core";
import { NgIcon, provideIcons } from "@ng-icons/core";
import {
  matArrowForwardRound,
  matCompareArrowsRound,
  matDownloadRound,
  matKeyboardArrowDownRound,
  matLockRound,
} from "@ng-icons/material-symbols/round";
import { HlmBadgeImports } from "@spartan-ng/helm/badge";
import { buttonVariants, HlmButtonImports } from "@spartan-ng/helm/button";
import { HlmCardImports } from "@spartan-ng/helm/card";
import { HlmLabelImports } from "@spartan-ng/helm/label";
import { HlmNativeSelectImports } from "@spartan-ng/helm/native-select";
import { parseVaultAsync, VAULT_FORMATS } from "@vaultlint/vault-formats";
import {
  buildVaultMigrationDecisionReport,
  previewVaultMigration,
  resolveSelectedCandidateIndices,
  type MigrationConflictPreference,
  type VaultMigrationOptions,
} from "@vaultlint/vault-ops";
import type { VaultData } from "@vaultlint/vault-schema";

import { downloadBlob } from "../../core/download";
import { parseErrorMessage } from "../../core/parse-error";

function buildFormatMatrix(): Array<{ provider: string; extensions: string[] }> {
  const byProvider = new Map<string, Set<string>>();
  for (const format of VAULT_FORMATS) {
    const set = byProvider.get(format.provider) ?? new Set<string>();
    for (const ext of format.extensions) set.add(ext);
    byProvider.set(format.provider, set);
  }
  return [...byProvider].map(([provider, exts]) => ({ provider, extensions: [...exts] }));
}

@Component({
  selector: "app-migration-panel",
  providers: [
    provideIcons({
      matArrowForwardRound,
      matCompareArrowsRound,
      matDownloadRound,
      matKeyboardArrowDownRound,
      matLockRound,
    }),
  ],
  imports: [
    NgIcon,
    ...HlmBadgeImports,
    ...HlmButtonImports,
    ...HlmCardImports,
    ...HlmLabelImports,
    ...HlmNativeSelectImports,
  ],
  styles: `
    .vl-panel-card {
      border-radius: 1rem;
      border-color: color-mix(in oklab, var(--border) 88%, transparent);
      box-shadow: 0 1px 2px 0 color-mix(in oklab, var(--foreground) 4%, transparent);
      overflow: hidden;
    }
    .vl-card-header-band {
      background: color-mix(in oklab, var(--muted) 25%, transparent);
      border-bottom: 1px solid color-mix(in oklab, var(--border) 70%, transparent);
    }
    .vl-step-badge {
      display: inline-grid;
      place-items: center;
      width: 1.75rem;
      height: 1.75rem;
      border-radius: 9999px;
      font-size: 0.75rem;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      background: color-mix(in oklab, var(--muted) 90%, transparent);
      color: var(--muted-foreground);
      border: 1px solid color-mix(in oklab, var(--border) 85%, transparent);
      flex-shrink: 0;
      transition:
        background-color 150ms ease,
        color 150ms ease,
        border-color 150ms ease;
    }
    .vl-step-badge[data-active="true"] {
      background: var(--primary);
      color: var(--primary-foreground);
      border-color: transparent;
    }
    .vl-dropzone {
      border-radius: 0.75rem;
      border: 1.5px dashed color-mix(in oklab, var(--border) 95%, transparent);
      background: color-mix(in oklab, var(--muted) 25%, transparent);
      transition:
        border-color 150ms ease,
        background-color 150ms ease;
    }
    .vl-dropzone:hover,
    .vl-dropzone:focus-within {
      border-color: color-mix(in oklab, var(--primary) 50%, var(--border));
      background: color-mix(in oklab, var(--primary) 4%, var(--card));
    }
    .vl-dropzone[data-drag="true"] {
      border-color: var(--primary);
      background: color-mix(in oklab, var(--primary) 8%, var(--card));
    }
    .vl-drop-icon {
      display: inline-grid;
      place-items: center;
      width: 2.75rem;
      height: 2.75rem;
      border-radius: 9999px;
      background: color-mix(in oklab, var(--primary) 11%, transparent);
      color: var(--primary-text);
      border: 1px solid color-mix(in oklab, var(--primary) 22%, transparent);
    }
    .vl-option-card {
      border-radius: 0.75rem;
      border: 1px solid color-mix(in oklab, var(--border) 85%, transparent);
      background: var(--background);
      transition:
        border-color 150ms ease,
        background-color 150ms ease,
        box-shadow 150ms ease;
    }
    .vl-option-card:hover {
      border-color: color-mix(in oklab, var(--primary) 45%, var(--border));
      background: color-mix(in oklab, var(--primary) 3%, var(--background));
    }
    .vl-option-card:has(:checked) {
      border-color: color-mix(in oklab, var(--primary) 65%, var(--border));
      background: color-mix(in oklab, var(--primary) 6%, var(--card));
      box-shadow: 0 1px 2px 0 color-mix(in oklab, var(--primary) 12%, transparent);
    }
    .vl-option-card:has(:focus-visible) {
      outline: 2px solid var(--ring);
      outline-offset: 2px;
    }
    .vl-stat-tile {
      border-radius: 0.75rem;
      border: 1px solid color-mix(in oklab, var(--border) 80%, transparent);
      background: color-mix(in oklab, var(--background) 90%, transparent);
    }
  `,
  template: `
    <div class="@container space-y-4">
      <section
        hlmCard
        size="sm"
        [class]="
          dragOver()
            ? 'vl-panel-card border-primary bg-primary/5 ring-primary/30 gap-0 py-0 ring-2 transition-colors'
            : 'vl-panel-card gap-0 py-0 transition-colors'
        "
        (dragover)="onDragOver($event)"
        (dragleave)="onDragLeave($event)"
        (drop)="onDrop($event)"
      >
        <div hlmCardHeader class="vl-card-header-band px-5 py-4">
          <div class="flex items-start gap-3">
            <span class="vl-step-badge" data-active="true" aria-hidden="true">1</span>
            <div class="min-w-0">
              <h3 hlmCardTitle class="text-balance">Load incoming vault</h3>
              <p hlmCardDescription class="mt-0.5 text-pretty">
                Drop or choose an unencrypted export. vaultlint compares entries against your
                current vault locally in your browser.
              </p>
            </div>
          </div>
        </div>
        <div hlmCardContent class="space-y-4 p-5">
          <div
            class="vl-dropzone flex flex-col items-center gap-3 px-4 py-6 text-center @lg:flex-row @lg:justify-between @lg:px-5 @lg:text-left"
            [attr.data-drag]="dragOver()"
            [attr.aria-busy]="parsing()"
          >
            <div class="flex flex-col items-center gap-3 @lg:flex-row">
              <span class="vl-drop-icon shrink-0" aria-hidden="true">
                <ng-icon name="matCompareArrowsRound" class="size-5" />
              </span>
              <div class="space-y-1.5">
                <p class="text-sm font-medium text-balance">
                  {{
                    dragOver()
                      ? "Release to compare"
                      : "Drop an unencrypted vault export to compare"
                  }}
                </p>
                <div
                  class="flex flex-wrap items-center justify-center gap-1.5 text-xs @lg:justify-start"
                >
                  <span class="text-muted-foreground">Supported:</span>
                  <span hlmBadge variant="secondary" size="sm" class="font-mono">.json</span>
                  <span hlmBadge variant="secondary" size="sm" class="font-mono">.csv</span>
                  <span hlmBadge variant="secondary" size="sm" class="font-mono">.xml</span>
                  <span hlmBadge variant="secondary" size="sm" class="font-mono">.1pux</span>
                </div>
              </div>
            </div>
            <label [class]="fileButtonClasses">
              <ng-icon name="matCompareArrowsRound" class="size-4" aria-hidden="true" />
              Choose second vault
              <input
                type="file"
                accept=".json,.csv,.xml,.1pux,application/json,text/csv,application/xml,application/zip"
                class="sr-only"
                (change)="onFileSelected($event)"
              />
            </label>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2">
            <p class="text-muted-foreground flex items-center gap-1.5 text-xs">
              <ng-icon
                name="matLockRound"
                class="text-primary size-3.5 shrink-0"
                aria-hidden="true"
              />
              Processed locally in your browser. Nothing is uploaded.
            </p>
            @if (incomingLabel()) {
              <span hlmBadge variant="outline" size="sm" class="font-mono">
                {{ incomingLabel() }}
              </span>
            }
          </div>

          <details class="animated-details border-border/80 group rounded-xl border">
            <summary
              class="hover:bg-muted/40 flex cursor-pointer list-none items-center gap-2 px-3.5 py-2.5 text-xs font-medium [&::-webkit-details-marker]:hidden"
            >
              <ng-icon
                name="matKeyboardArrowDownRound"
                class="text-muted-foreground size-4 -rotate-90 transition-transform group-open:rotate-0"
                aria-hidden="true"
              />
              Format support matrix
              <span hlmBadge variant="secondary" size="sm" class="tabular-nums">
                {{ formatMatrix.length }} providers
              </span>
            </summary>
            <div
              class="border-border/60 bg-muted/15 grid gap-x-6 gap-y-2 border-t p-3.5 text-xs @md:grid-cols-2"
            >
              @for (row of formatMatrix; track row.provider) {
                <div class="flex items-center justify-between gap-2">
                  <span class="font-medium">{{ row.provider }}</span>
                  <span class="flex flex-wrap justify-end gap-1">
                    @for (ext of row.extensions; track ext) {
                      <span hlmBadge variant="outline" size="sm" class="font-mono">{{ ext }}</span>
                    }
                  </span>
                </div>
              }
            </div>
          </details>

          @if (parsing()) {
            <p
              class="text-muted-foreground border-border/70 bg-muted/20 rounded-xl border px-3.5 py-2.5 text-xs"
              role="status"
              aria-live="polite"
            >
              Parsing vault export…
            </p>
          }

          @if (error()) {
            <p
              class="border-destructive/40 bg-destructive/5 text-destructive-readable rounded-xl border p-3 text-sm"
              role="alert"
            >
              {{ error() }}
            </p>
          }
        </div>
      </section>

      <section hlmCard size="sm" class="vl-panel-card gap-0 py-0">
        <div hlmCardHeader class="vl-card-header-band px-5 py-4">
          <div class="flex items-start gap-3">
            <span class="vl-step-badge" [attr.data-active]="Boolean(preview())" aria-hidden="true"
              >2</span
            >
            <div class="min-w-0">
              <h3 hlmCardTitle class="text-balance">Configure merge options</h3>
              <p hlmCardDescription class="mt-0.5 text-pretty">
                Inspect match statistics, choose a default conflict strategy, and review any
                possible duplicates before merging.
              </p>
            </div>
          </div>
        </div>
        <div hlmCardContent class="space-y-4 p-5">
          @if (preview(); as result) {
            <div
              class="border-border/75 bg-muted/25 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border px-4 py-3 text-sm"
              aria-label="Before and after"
            >
              <span class="text-muted-foreground">Current vault</span>
              <strong class="tabular-nums">{{ currentCount() }}</strong>
              <ng-icon
                name="matArrowForwardRound"
                class="text-muted-foreground size-4"
                aria-hidden="true"
              />
              <span class="text-muted-foreground">After merge</span>
              <strong class="text-primary-readable tabular-nums">
                {{ currentCount() + selectedAdditions(result) }}
              </strong>
              <span hlmBadge variant="secondary" size="sm" class="tabular-nums">
                +{{ selectedAdditions(result) }} new
              </span>
            </div>

            <div class="grid grid-cols-2 gap-2.5 @md:grid-cols-4" aria-live="polite">
              <div class="vl-stat-tile p-3.5">
                <span class="text-muted-foreground block text-xs font-medium">Incoming</span>
                <strong class="mt-1 block text-xl font-bold tabular-nums">{{
                  result.incomingCount
                }}</strong>
              </div>
              <div class="vl-stat-tile p-3.5">
                <span class="text-muted-foreground block text-xs font-medium">New items</span>
                <strong class="text-primary-readable mt-1 block text-xl font-bold tabular-nums">{{
                  selectedAdditions(result)
                }}</strong>
              </div>
              <div class="vl-stat-tile p-3.5">
                <span class="text-muted-foreground block text-xs font-medium">Matched</span>
                <strong class="mt-1 block text-xl font-bold tabular-nums">{{
                  result.matches.length
                }}</strong>
              </div>
              <div
                [class]="
                  result.candidates.length > 0
                    ? 'border-warning/40 bg-warning/10 text-warning-readable rounded-xl border p-3.5'
                    : 'vl-stat-tile p-3.5'
                "
              >
                <span class="block text-xs font-medium">Needs review</span>
                <strong class="mt-1 block text-xl font-bold tabular-nums">{{
                  result.candidates.length
                }}</strong>
              </div>
            </div>

            @if (conflictingMatches().length > 0) {
              <div class="border-border/75 bg-muted/20 space-y-3 rounded-xl border p-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="flex items-center gap-2">
                    <h4 class="text-sm font-semibold text-balance">
                      Choose values for matched entries
                    </h4>
                    <span hlmBadge variant="secondary" size="sm" class="tabular-nums">
                      {{ conflictingMatches().length }}
                    </span>
                  </div>
                </div>

                <fieldset class="space-y-2">
                  <legend
                    class="text-muted-foreground text-[11px] font-medium tracking-wide uppercase"
                  >
                    Default conflict strategy
                  </legend>
                  <div class="grid gap-2 @md:grid-cols-2">
                    <label
                      class="vl-option-card flex cursor-pointer items-start gap-2.5 p-3 text-xs"
                    >
                      <input
                        type="radio"
                        name="migration-conflict-strategy"
                        class="accent-primary mt-0.5 size-4 shrink-0"
                        value="current"
                        [checked]="conflictStrategy() === 'current'"
                        (change)="setAllMatchedConflicts(result, 'current')"
                      />
                      <span class="min-w-0">
                        <strong class="text-foreground block text-sm font-medium">
                          Keep all current
                        </strong>
                        <span class="text-muted-foreground mt-0.5 block text-pretty">
                          Preserve existing fields in your open vault for every conflict.
                        </span>
                      </span>
                    </label>
                    <label
                      class="vl-option-card flex cursor-pointer items-start gap-2.5 p-3 text-xs"
                    >
                      <input
                        type="radio"
                        name="migration-conflict-strategy"
                        class="accent-primary mt-0.5 size-4 shrink-0"
                        value="incoming"
                        [checked]="conflictStrategy() === 'incoming'"
                        (change)="setAllMatchedConflicts(result, 'incoming')"
                      />
                      <span class="min-w-0">
                        <strong class="text-foreground block text-sm font-medium">
                          Use all incoming
                        </strong>
                        <span class="text-muted-foreground mt-0.5 block text-pretty">
                          Overwrite differing fields with values from the incoming export.
                        </span>
                      </span>
                    </label>
                  </div>
                </fieldset>

                <div
                  class="border-border/70 bg-background divide-border/70 divide-y rounded-xl border px-3.5"
                >
                  @for (match of conflictingMatches(); track match.incomingIndex) {
                    <div class="space-y-2.5 py-3">
                      <div class="flex flex-wrap items-baseline justify-between gap-2">
                        <p class="text-sm font-medium">{{ match.currentName }}</p>
                        <span hlmBadge variant="outline" size="sm">
                          {{ match.confidence }} confidence
                        </span>
                      </div>
                      <p class="text-muted-foreground -mt-1.5 text-xs">
                        {{ match.reasons.join(", ") }}
                      </p>
                      <div class="grid gap-2 @md:grid-cols-2">
                        @for (field of match.conflicts; track field) {
                          <div
                            class="border-border/60 bg-muted/20 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs"
                          >
                            <label
                              hlmLabel
                              [for]="'match-' + match.incomingIndex + '-' + field"
                              class="text-xs font-medium capitalize"
                            >
                              {{ field }}
                            </label>
                            <hlm-native-select
                              size="sm"
                              [selectId]="'match-' + match.incomingIndex + '-' + field"
                              [value]="fieldChoice(match.incomingIndex, field)"
                              (valueChange)="
                                setFieldChoiceValue(match.incomingIndex, field, $event)
                              "
                              [aria-label]="field + ' choice for ' + match.currentName"
                            >
                              <option hlmNativeSelectOption value="current">Keep current</option>
                              <option hlmNativeSelectOption value="incoming">Use incoming</option>
                            </hlm-native-select>
                          </div>
                        }
                      </div>
                    </div>
                  }
                </div>
              </div>
            }

            @if (result.candidates.length > 0) {
              <div class="border-border/75 bg-muted/20 space-y-3 rounded-xl border p-4">
                <div>
                  <h4 class="text-sm font-semibold text-balance">Possible matches need review</h4>
                  <p class="text-muted-foreground mt-0.5 text-xs text-pretty">
                    These entries are added separately by default. Review the match reason before
                    choosing to merge.
                  </p>
                </div>
                <div class="space-y-2">
                  @for (candidate of result.candidates; track candidate.incomingIndex) {
                    @let unavailable = candidateUnavailableReason(candidate);
                    <div class="vl-option-card space-y-2 p-3">
                      <label class="flex min-h-9 cursor-pointer items-start gap-2.5 text-sm">
                        <input
                          type="checkbox"
                          class="accent-primary mt-0.5 size-4 shrink-0"
                          [disabled]="!!unavailable"
                          [checked]="candidateSelected(candidate.incomingIndex)"
                          (change)="toggleCandidate(candidate.incomingIndex, $event)"
                        />
                        <span class="min-w-0">
                          Merge <strong>{{ candidate.incomingName }}</strong> with
                          <strong>{{ candidate.currentName }}</strong>
                          <span class="text-muted-foreground block text-xs">
                            {{ candidate.confidence }} confidence ·
                            {{ candidate.reasons.join(", ") }}
                          </span>
                        </span>
                      </label>
                      @if (unavailable) {
                        <p class="text-warning-readable ml-6 text-xs">
                          {{ unavailable }} This entry will be added separately.
                        </p>
                      }
                      @if (candidateSelected(candidate.incomingIndex)) {
                        <div class="ml-6 grid gap-2 @md:grid-cols-2">
                          @for (field of candidate.conflicts; track field) {
                            <div
                              class="border-border/60 bg-background flex flex-wrap items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs"
                            >
                              <label
                                hlmLabel
                                [for]="'cand-' + candidate.incomingIndex + '-' + field"
                                class="text-xs font-medium capitalize"
                              >
                                {{ field }}
                              </label>
                              <hlm-native-select
                                size="sm"
                                [selectId]="'cand-' + candidate.incomingIndex + '-' + field"
                                [value]="fieldChoice(candidate.incomingIndex, field)"
                                (valueChange)="
                                  setFieldChoiceValue(candidate.incomingIndex, field, $event)
                                "
                                [aria-label]="field + ' choice for ' + candidate.incomingName"
                              >
                                <option hlmNativeSelectOption value="current">Keep current</option>
                                <option hlmNativeSelectOption value="incoming">Use incoming</option>
                              </hlm-native-select>
                            </div>
                          }
                        </div>
                      }
                    </div>
                  }
                </div>
              </div>
            }
          } @else {
            <p
              class="text-muted-foreground border-border/75 bg-muted/20 rounded-xl border border-dashed px-4 py-4 text-xs"
            >
              Load an incoming vault export in Step 1 to see match statistics and conflict options.
            </p>
          }
        </div>
      </section>

      <section hlmCard size="sm" class="vl-panel-card gap-0 py-0">
        <div hlmCardHeader class="vl-card-header-band px-5 py-4">
          <div class="flex items-start gap-3">
            <span class="vl-step-badge" [attr.data-active]="Boolean(preview())" aria-hidden="true"
              >3</span
            >
            <div class="min-w-0">
              <h3 hlmCardTitle class="text-balance">Review &amp; apply</h3>
              <p hlmCardDescription class="mt-0.5 text-pretty">
                Apply the merge to your open vault (undoable anytime in Activity) or download a JSON
                decision report.
              </p>
            </div>
          </div>
        </div>
        <div hlmCardContent class="p-5">
          @if (preview(); as result) {
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div class="flex flex-wrap items-center gap-2">
                <button
                  hlmBtn
                  type="button"
                  variant="default"
                  class="min-h-10"
                  [disabled]="!hasChanges(result)"
                  (click)="applyMigration()"
                >
                  Apply migration ({{ selectedAdditions(result) }}
                  {{ selectedAdditions(result) === 1 ? "new item" : "new items" }})
                </button>
                <button
                  hlmBtn
                  type="button"
                  variant="outline"
                  class="bg-background min-h-10"
                  (click)="downloadDecisionReport(result)"
                >
                  <ng-icon name="matDownloadRound" class="size-4" aria-hidden="true" />
                  Download decision report
                </button>
              </div>
              <span class="text-muted-foreground text-xs tabular-nums">
                {{ currentCount() }} &rarr; {{ currentCount() + selectedAdditions(result) }} total
                items
              </span>
            </div>
          } @else {
            <p class="text-muted-foreground text-xs">
              Once an export is loaded and reviewed, you can apply the merge or export a decision
              report here.
            </p>
          }
        </div>
      </section>
    </div>
  `,
})
export class MigrationPanelComponent {
  protected readonly Boolean = Boolean;
  protected readonly fileButtonClasses = buttonVariants({
    variant: "outline",
    size: "sm",
    class:
      "bg-background min-h-10 shrink-0 cursor-pointer focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2",
  });
  readonly current = input<VaultData | null>(null);
  readonly apply = output<{ incoming: VaultData; options: VaultMigrationOptions }>();
  protected readonly candidateSelections = signal<Record<number, boolean>>({});
  protected readonly choices = signal<
    Record<number, Partial<Record<string, MigrationConflictPreference>>>
  >({});
  protected readonly incoming = signal<VaultData | null>(null);
  protected readonly preview = signal<ReturnType<typeof previewVaultMigration> | null>(null);
  private readonly selectedCandidates = computed(() => {
    const preview = this.preview();
    return preview
      ? resolveSelectedCandidateIndices(preview, this.mergeOptions().mergeCandidateIndices)
      : new Set<number>();
  });
  private readonly matchedCurrentIndices = computed(() => {
    const preview = this.preview();
    if (!preview) return new Set<number>();
    const selected = this.selectedCandidates();
    return new Set([
      ...preview.matches.map((match) => match.currentIndex),
      ...preview.candidates.flatMap((candidate) =>
        selected.has(candidate.incomingIndex) ? [candidate.currentIndex] : [],
      ),
    ]);
  });
  protected readonly error = signal("");
  protected readonly dragOver = signal(false);
  protected readonly parsing = signal(false);
  protected readonly incomingLabel = signal("");
  protected readonly currentCount = computed(() => this.current()?.items.length ?? 0);
  protected readonly formatMatrix = buildFormatMatrix();
  private fileReadRevision = 0;

  protected readonly conflictingMatches = computed(
    () => this.preview()?.matches.filter((match) => match.conflicts.length > 0) ?? [],
  );

  protected readonly conflictStrategy = computed<"current" | "incoming" | "mixed">(() => {
    const matches = this.conflictingMatches();
    if (matches.length === 0) return "current";
    const choices = this.choices();
    let hasCurrent = false;
    let hasIncoming = false;
    for (const match of matches) {
      for (const field of match.conflicts) {
        if ((choices[match.incomingIndex]?.[field] ?? "current") === "incoming") {
          hasIncoming = true;
        } else {
          hasCurrent = true;
        }
        if (hasCurrent && hasIncoming) return "mixed";
      }
    }
    return hasIncoming ? "incoming" : "current";
  });

  constructor() {
    // The preview is computed against a specific vault state; refresh it (and drop selections)
    // when the open vault changes (edit, undo/redo, replace, clear) so stale matches never apply.
    effect(() => {
      const current = this.current();
      untracked(() => {
        const incoming = this.incoming();
        if (!incoming) return;
        this.candidateSelections.set({});
        this.choices.set({});
        if (current) {
          this.preview.set(previewVaultMigration(current, incoming));
        } else {
          this.incoming.set(null);
          this.preview.set(null);
        }
      });
    });
  }

  protected applyMigration(): void {
    const incoming = this.incoming();
    if (!incoming) return;
    const options = this.mergeOptions();
    this.apply.emit({ incoming, options });
    this.incoming.set(null);
    this.preview.set(null);
  }

  protected candidateSelected(index: number): boolean {
    return this.selectedCandidates().has(index);
  }

  protected candidateUnavailableReason(candidate: {
    incomingIndex: number;
    currentIndex: number;
    reasons: string[];
  }): string | undefined {
    if (candidate.reasons.some((reason) => reason.startsWith("ambiguous:"))) {
      return "Several possible matches were found.";
    }
    if (
      !this.candidateSelected(candidate.incomingIndex) &&
      this.matchedCurrentIndices().has(candidate.currentIndex)
    ) {
      return "The current item is already matched.";
    }
    return undefined;
  }

  protected toggleCandidate(index: number, event: Event): void {
    const selected = (event.target as HTMLInputElement).checked;
    this.candidateSelections.update((previous) => ({ ...previous, [index]: selected }));
  }

  protected fieldChoice(index: number, field: string): MigrationConflictPreference {
    return this.choices()[index]?.[field] ?? "current";
  }

  protected setFieldChoiceValue(
    index: number,
    field: string,
    value: string | null | undefined,
  ): void {
    if (value !== "current" && value !== "incoming") return;
    this.choices.update((previous) => ({
      ...previous,
      [index]: { ...previous[index], [field]: value },
    }));
  }

  protected setAllMatchedConflicts(
    result: NonNullable<ReturnType<typeof this.preview>>,
    preference: MigrationConflictPreference,
  ): void {
    this.choices.update((previous) => {
      const next = { ...previous };
      for (const match of result.matches) {
        if (match.conflicts.length === 0) continue;
        const fields = { ...next[match.incomingIndex] };
        for (const field of match.conflicts) fields[field] = preference;
        next[match.incomingIndex] = fields;
      }
      return next;
    });
  }

  protected selectedAdditions(result: NonNullable<ReturnType<typeof this.preview>>): number {
    const selected = this.selectedCandidates();
    return (
      result.additions.length - result.additionIndices.filter((index) => selected.has(index)).length
    );
  }

  protected hasChanges(result: NonNullable<ReturnType<typeof this.preview>>): boolean {
    return (
      this.selectedAdditions(result) > 0 ||
      this.selectedCandidates().size > 0 ||
      result.matches.some(
        (match) =>
          match.fillsMissingFields ||
          match.conflicts.some(
            (field) => this.fieldChoice(match.incomingIndex, field) === "incoming",
          ),
      )
    );
  }

  private mergeOptions(): VaultMigrationOptions {
    return {
      mergeCandidateIndices: Object.entries(this.candidateSelections())
        .filter(([, selected]) => selected)
        .map(([index]) => Number(index)),
      fieldChoices: this.choices(),
    };
  }

  protected downloadDecisionReport(result: NonNullable<ReturnType<typeof this.preview>>): void {
    const report = buildVaultMigrationDecisionReport(result, this.mergeOptions());
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
    downloadBlob(blob, "vaultlint-migration-decisions.json");
  }

  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragOver.set(true);
  }

  protected onDragLeave(event: DragEvent): void {
    const current = event.currentTarget as HTMLElement | null;
    const related = event.relatedTarget as Node | null;
    if (!current || !related || !current.contains(related)) {
      this.dragOver.set(false);
    }
  }

  protected async onDrop(event: DragEvent): Promise<void> {
    event.preventDefault();
    this.dragOver.set(false);
    const file = event.dataTransfer?.files?.[0];
    if (file) await this.readIncomingFile(file);
  }

  protected async onFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) {
      input.value = "";
      return;
    }
    try {
      await this.readIncomingFile(file);
    } finally {
      input.value = "";
    }
  }

  private async readIncomingFile(file: File): Promise<void> {
    const revision = ++this.fileReadRevision;
    this.parsing.set(true);
    try {
      const parsed = await parseVaultAsync(new Uint8Array(await file.arrayBuffer()), {
        fileName: file.name,
      });
      if (revision !== this.fileReadRevision) return;
      const current = this.current();
      if (!current) throw new Error("Load a vault before opening the migration preview.");
      this.incoming.set(parsed.vault);
      this.incomingLabel.set(`Incoming: ${file.name} · ${parsed.formatName}`);
      this.preview.set(previewVaultMigration(current, parsed.vault));
      this.candidateSelections.set({});
      this.choices.set({});
      this.error.set("");
    } catch (err) {
      if (revision !== this.fileReadRevision) return;
      this.incoming.set(null);
      this.preview.set(null);
      this.error.set(parseErrorMessage(err));
    } finally {
      if (revision === this.fileReadRevision) this.parsing.set(false);
    }
  }
}
