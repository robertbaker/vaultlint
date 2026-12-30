import { Component, computed, input, output, signal } from "@angular/core";
import { NgIcon, provideIcons } from "@ng-icons/core";
import {
  matAddRound,
  matArrowForwardRound,
  matBuildRound,
  matDeleteRound,
  matFindReplaceRound,
  matLanguageRound,
  matSmartToyRound,
} from "@ng-icons/material-symbols/round";
import { HlmWarningBox } from "@r5industries/spartan-ui/components/warning-box";
import { HlmBadgeImports } from "@r5industries/spartan-ui/helm/badge";
import { HlmButtonImports } from "@r5industries/spartan-ui/helm/button";
import { HlmCardImports } from "@r5industries/spartan-ui/helm/card";
import { HlmInputImports } from "@r5industries/spartan-ui/helm/input";
import { HlmLabelImports } from "@r5industries/spartan-ui/helm/label";
import { HlmNativeSelectImports } from "@r5industries/spartan-ui/helm/native-select";
import { type BatchEditTargetMode } from "@vaultlint/vault-ops";

import type { BatchMatchPreview } from "../../core/vault.models";

export interface BatchEditRequest {
  field: string;
  pattern: string;
  replacement: string;
  targetMode: BatchEditTargetMode;
}

@Component({
  selector: "app-batch-edit-panel",
  providers: [
    provideIcons({
      matAddRound,
      matArrowForwardRound,
      matBuildRound,
      matDeleteRound,
      matFindReplaceRound,
      matLanguageRound,
      matSmartToyRound,
    }),
  ],
  imports: [
    NgIcon,
    HlmWarningBox,
    ...HlmBadgeImports,
    ...HlmButtonImports,
    ...HlmCardImports,
    ...HlmInputImports,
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
    .vl-card-footer-band {
      background: color-mix(in oklab, var(--muted) 18%, transparent);
      border-top: 1px solid color-mix(in oklab, var(--border) 70%, transparent);
    }
    .vl-icon-badge {
      display: inline-grid;
      place-items: center;
      width: 2.125rem;
      height: 2.125rem;
      border-radius: 0.625rem;
      background: color-mix(in oklab, var(--primary) 12%, transparent);
      color: var(--primary-text);
      border: 1px solid color-mix(in oklab, var(--primary) 22%, transparent);
      flex-shrink: 0;
    }
    .vl-step-group {
      border-radius: 0.75rem;
      border: 1px solid color-mix(in oklab, var(--border) 75%, transparent);
      background: color-mix(in oklab, var(--muted) 25%, transparent);
      padding: 0.9375rem;
    }
    .vl-step-title {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      font-size: 0.8125rem;
      font-weight: 600;
      text-wrap: balance;
    }
    .vl-step-n {
      display: inline-grid;
      place-items: center;
      width: 1.375rem;
      height: 1.375rem;
      border-radius: 9999px;
      font-size: 0.7rem;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      background: var(--primary);
      color: var(--primary-foreground);
      flex-shrink: 0;
    }
    .vl-var-chip {
      display: inline-flex;
      align-items: center;
      border-radius: 0.375rem;
      border: 1px solid color-mix(in oklab, var(--border) 82%, transparent);
      background: var(--background);
      padding: 0.125rem 0.45rem;
      font-family: var(--font-mono, ui-monospace, monospace);
      font-size: 0.6875rem;
      line-height: 1.35;
      color: var(--foreground);
      transition:
        border-color 150ms ease,
        background-color 150ms ease,
        color 150ms ease;
    }
    .vl-var-chip:hover {
      border-color: color-mix(in oklab, var(--primary) 48%, var(--border));
      background: color-mix(in oklab, var(--primary) 7%, var(--background));
      color: var(--primary-text);
    }
    .vl-var-chip:focus-visible {
      outline: 2px solid var(--ring);
      outline-offset: 2px;
    }
    .vl-preview-surface {
      border-radius: 0.75rem;
      border: 1px solid color-mix(in oklab, var(--border) 75%, transparent);
      background: color-mix(in oklab, var(--muted) 25%, transparent);
    }
    .vl-diff-row {
      display: grid;
      grid-template-columns: 1rem 1fr;
      gap: 0.375rem;
      border-radius: 0.375rem;
      padding: 0.25rem 0.5rem;
      line-height: 1.4;
    }
    .vl-diff-del {
      background: color-mix(in oklab, var(--destructive) 12%, transparent);
      border-left: 2px solid color-mix(in oklab, var(--destructive) 55%, transparent);
      color: var(--muted-foreground);
      text-decoration: line-through;
    }
    .vl-diff-add {
      background: color-mix(in oklab, var(--success, green) 15%, transparent);
      border-left: 2px solid color-mix(in oklab, var(--success, green) 65%, transparent);
      font-weight: 500;
    }
    .vl-ai-banner {
      border-radius: 1rem;
      background: color-mix(in oklab, var(--primary) 6%, var(--card));
      border-color: color-mix(in oklab, var(--primary) 24%, var(--border));
    }
    .vl-mapping-row {
      transition:
        background-color 150ms ease,
        border-color 150ms ease,
        box-shadow 150ms ease;
    }
    .vl-mapping-row:hover {
      background: color-mix(in oklab, var(--muted) 38%, transparent);
      border-color: color-mix(in oklab, var(--primary) 34%, var(--border));
      box-shadow: 0 1px 2px 0 color-mix(in oklab, var(--foreground) 4%, transparent);
    }
  `,
  template: `
    <div class="@container space-y-5">
      <div class="grid gap-5 @3xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div class="space-y-4">
          <section hlmCard size="sm" class="vl-panel-card gap-0 py-0">
            <div hlmCardHeader class="vl-card-header-band px-5 py-4">
              <div class="flex items-start gap-3">
                <span class="vl-icon-badge" aria-hidden="true">
                  <ng-icon name="matFindReplaceRound" class="size-4.5" />
                </span>
                <div class="min-w-0">
                  <h3 hlmCardTitle class="text-balance">Regex Batch Edit</h3>
                  <p hlmCardDescription class="mt-0.5 text-pretty">
                    Preview regex find-and-replace changes across your vault before applying them.
                  </p>
                </div>
              </div>
            </div>
            <div hlmCardContent class="p-5">
              <form class="@container space-y-4" (submit)="$event.preventDefault(); onPreview()">
                <fieldset class="vl-step-group space-y-3">
                  <legend class="vl-step-title mb-1">
                    <span class="vl-step-n" aria-hidden="true">1</span>
                    Choose what to edit
                  </legend>
                  <div class="grid gap-3 @lg:grid-cols-2">
                    <div class="space-y-1.5">
                      <label hlmLabel for="batch-field" class="text-xs font-medium"
                        >Target Field</label
                      >
                      <hlm-native-select
                        class="w-full"
                        selectId="batch-field"
                        [value]="field()"
                        (valueChange)="field.set($event || 'name')"
                      >
                        <option hlmNativeSelectOption value="name">Name</option>
                        <option hlmNativeSelectOption value="uri">URI</option>
                        <option hlmNativeSelectOption value="username">Username</option>
                        <option hlmNativeSelectOption value="notes">Notes</option>
                      </hlm-native-select>
                    </div>
                    <div class="space-y-1.5">
                      <label hlmLabel for="batch-target-mode" class="text-xs font-medium"
                        >Target Mode</label
                      >
                      <hlm-native-select
                        class="w-full"
                        selectId="batch-target-mode"
                        [value]="targetMode()"
                        (valueChange)="onTargetModeChange($event)"
                      >
                        <option hlmNativeSelectOption value="all">All values</option>
                        <option hlmNativeSelectOption value="non-empty">Non-empty only</option>
                        <option hlmNativeSelectOption value="empty">Empty only</option>
                        <option hlmNativeSelectOption value="clear">Clear matching</option>
                      </hlm-native-select>
                    </div>
                  </div>
                  <p class="text-muted-foreground text-xs text-pretty">{{ targetModeHint() }}</p>
                </fieldset>

                <fieldset class="vl-step-group space-y-3.5">
                  <legend class="vl-step-title mb-1">
                    <span class="vl-step-n" aria-hidden="true">2</span>
                    Describe the change
                  </legend>
                  <div class="grid gap-3 @lg:grid-cols-2">
                    <div class="space-y-1.5">
                      <label hlmLabel for="batch-pattern" class="text-xs font-medium"
                        >Regex Pattern</label
                      >
                      <input
                        hlmInput
                        id="batch-pattern"
                        placeholder="e.g. ^https?://www."
                        autocomplete="off"
                        autocapitalize="none"
                        spellcheck="false"
                        class="bg-background font-mono text-xs"
                        [forceInvalid]="Boolean(patternError())"
                        [attr.aria-describedby]="patternError() ? 'batch-pattern-error' : null"
                        [value]="pattern()"
                        (input)="pattern.set($any($event.target).value)"
                      />
                      @if (patternError()) {
                        <p
                          id="batch-pattern-error"
                          class="text-destructive-readable text-xs font-medium"
                          role="alert"
                        >
                          Invalid regex: {{ patternError() }}
                        </p>
                      }
                    </div>
                    <div class="space-y-1.5">
                      <label hlmLabel for="batch-replacement" class="text-xs font-medium"
                        >Replacement</label
                      >
                      <input
                        hlmInput
                        id="batch-replacement"
                        aria-describedby="batch-replacement-hint"
                        class="bg-background font-mono text-xs"
                        [placeholder]="replacementPlaceholder"
                        [value]="replacement()"
                        (input)="replacement.set($any($event.target).value)"
                      />
                    </div>
                  </div>

                  <div id="batch-replacement-hint" class="space-y-1.5">
                    <span
                      class="text-muted-foreground block text-[11px] font-medium tracking-wide uppercase"
                    >
                      Variables
                      <span class="font-normal tracking-normal normal-case">
                        — click to insert
                      </span>
                    </span>
                    <div class="flex flex-wrap gap-1.5">
                      @for (token of replacementVariables; track token) {
                        <button
                          type="button"
                          class="vl-var-chip cursor-pointer"
                          (click)="insertVariable(token)"
                        >
                          {{ token }}
                        </button>
                      }
                    </div>
                  </div>

                  <div class="border-border/60 space-y-1.5 border-t pt-3">
                    <span
                      class="text-muted-foreground block text-[11px] font-medium tracking-wide uppercase"
                    >
                      Quick presets
                    </span>
                    <div class="flex flex-wrap gap-1.5">
                      <button
                        hlmBtn
                        type="button"
                        variant="outline"
                        size="xs"
                        class="bg-background hover:border-primary/40 hover:bg-primary/5"
                        (click)="applyPreset('uri', '^http://', 'https://')"
                      >
                        Preset: HTTP &rarr; HTTPS
                      </button>
                      <button
                        hlmBtn
                        type="button"
                        variant="outline"
                        size="xs"
                        class="bg-background hover:border-primary/40 hover:bg-primary/5"
                        (click)="applyPreset('uri', '^(https?://)www\\\\.', '$1')"
                      >
                        Preset: Strip www.
                      </button>
                      <button
                        hlmBtn
                        type="button"
                        variant="outline"
                        size="xs"
                        class="bg-background hover:border-primary/40 hover:bg-primary/5"
                        (click)="applyPreset('uri', '\\\\?.*$', '')"
                      >
                        Preset: Strip Query Params
                      </button>
                    </div>
                  </div>
                </fieldset>

                <div class="vl-preview-surface space-y-3 p-4">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="vl-step-title">
                      <span class="vl-step-n" aria-hidden="true">3</span>
                      Live preview &amp; apply
                    </div>
                    @if (previewMatches().length > 0) {
                      <span hlmBadge variant="secondary" size="sm" class="tabular-nums">
                        {{ previewMatches().length }} affected
                      </span>
                    }
                  </div>

                  @if (previewError()) {
                    <div hlmWarningBox color="destructive" compact="true">
                      {{ previewError() }}
                    </div>
                  }

                  @if (previewRan() && previewMatches().length === 0 && !previewError()) {
                    <p
                      class="text-muted-foreground border-border/80 bg-background/70 rounded-lg border border-dashed px-3.5 py-3 text-center text-xs"
                      role="status"
                    >
                      No items match this pattern. Nothing would change.
                    </p>
                  } @else if (previewMatches().length > 0) {
                    <div
                      class="border-border/80 bg-background max-h-72 space-y-2.5 overflow-y-auto rounded-lg border p-3 text-xs"
                      role="status"
                    >
                      <p class="text-foreground font-medium tabular-nums">
                        Showing {{ Math.min(15, previewMatches().length) }} of
                        {{ previewMatches().length }} match(es)
                      </p>
                      <ul class="divide-border/70 divide-y">
                        @for (m of previewMatches().slice(0, 15); track $index) {
                          <li class="py-2.5 first:pt-0 last:pb-0">
                            <div class="mb-1.5 font-medium">{{ m.label }}</div>
                            <div class="grid gap-1 font-mono text-[11px]">
                              <div class="vl-diff-row vl-diff-del">
                                <span aria-hidden="true">−</span>
                                <span class="break-all">{{ m.before || "(empty)" }}</span>
                              </div>
                              <div class="vl-diff-row vl-diff-add">
                                <span aria-hidden="true">+</span>
                                <span class="break-all">{{ m.after || "(empty)" }}</span>
                              </div>
                            </div>
                          </li>
                        }
                      </ul>
                    </div>
                  } @else if (!previewError()) {
                    <p
                      class="text-muted-foreground border-border/70 bg-background/55 rounded-lg border border-dashed px-3.5 py-3 text-xs"
                    >
                      Run a preview to inspect before-and-after diffs before applying changes.
                    </p>
                  }

                  <div class="border-border/60 flex flex-wrap items-center gap-2 border-t pt-3">
                    <button
                      hlmBtn
                      type="submit"
                      variant="outline"
                      size="sm"
                      class="bg-background min-h-9"
                      [disabled]="Boolean(patternError())"
                    >
                      Preview Matches
                    </button>
                    <button
                      hlmBtn
                      type="button"
                      [variant]="canApply() ? 'default' : 'outline'"
                      size="sm"
                      class="min-h-9"
                      [disabled]="!canApply() || Boolean(patternError())"
                      (click)="onApply()"
                    >
                      Apply Batch Edit
                    </button>
                    @if (canApply() && !previewRan()) {
                      <span class="text-muted-foreground text-xs">
                        Preview first to review changes.
                      </span>
                    }
                  </div>
                </div>
              </form>
            </div>
          </section>

          <section hlmCard size="sm" class="vl-panel-card gap-0 py-0">
            <div hlmCardContent class="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <div class="flex min-w-0 items-start gap-3">
                <span class="vl-icon-badge" aria-hidden="true">
                  <ng-icon name="matBuildRound" class="size-4.5" />
                </span>
                <div class="min-w-0">
                  <h3 class="text-sm font-semibold text-balance">Quick Normalization</h3>
                  <p class="text-muted-foreground mt-0.5 text-xs text-pretty">
                    Clean up extra whitespace and apply standard URI formatting across all items.
                  </p>
                </div>
              </div>
              <button
                hlmBtn
                type="button"
                variant="secondary"
                size="sm"
                class="min-h-9 shrink-0"
                (click)="normalizeAll.emit()"
              >
                Normalize All Names &amp; URIs
              </button>
            </div>
          </section>
        </div>

        <section hlmCard size="sm" class="vl-panel-card flex flex-col gap-0 py-0">
          <div hlmCardHeader class="vl-card-header-band px-5 py-4">
            <div class="flex items-start justify-between gap-3">
              <div class="flex items-start gap-3">
                <span class="vl-icon-badge" aria-hidden="true">
                  <ng-icon name="matLanguageRound" class="size-4.5" />
                </span>
                <div class="min-w-0">
                  <h3 hlmCardTitle class="text-balance">Domain Mappings</h3>
                  <p hlmCardDescription class="mt-0.5 text-pretty">
                    Map subdomains (e.g.
                    <code class="font-mono text-[11px]">mail.google.com</code>) to a primary domain
                    (<code class="font-mono text-[11px]">google.com</code>).
                  </p>
                </div>
              </div>
              <span hlmBadge variant="secondary" size="sm" class="shrink-0 tabular-nums">
                {{ mappingEntries().length }}
                {{ mappingEntries().length === 1 ? "rule" : "rules" }}
              </span>
            </div>
          </div>

          <div hlmCardContent class="flex flex-1 flex-col gap-4 p-5">
            <form
              class="vl-step-group space-y-2.5"
              (submit)="$event.preventDefault(); onAddMapping()"
            >
              <span
                class="text-muted-foreground block text-[11px] font-medium tracking-wide uppercase"
              >
                Add mapping rule
              </span>
              <div
                class="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_max-content] sm:items-end"
              >
                <div class="space-y-1">
                  <label for="batch-map-from" class="text-muted-foreground block text-[11px]">
                    Source domain
                  </label>
                  <input
                    hlmInput
                    id="batch-map-from"
                    class="bg-background min-w-0 font-mono text-xs"
                    placeholder="From (mail.google.com)"
                    [value]="mapFrom()"
                    (input)="mapFrom.set($any($event.target).value)"
                  />
                </div>
                <span
                  class="text-muted-foreground hidden h-9 items-center justify-center sm:flex"
                  aria-hidden="true"
                >
                  <ng-icon name="matArrowForwardRound" class="size-3.5" />
                </span>
                <div class="space-y-1">
                  <label for="batch-map-to" class="text-muted-foreground block text-[11px]">
                    Target domain
                  </label>
                  <input
                    hlmInput
                    id="batch-map-to"
                    class="bg-background min-w-0 font-mono text-xs"
                    placeholder="To (google.com)"
                    [value]="mapTo()"
                    (input)="mapTo.set($any($event.target).value)"
                  />
                </div>
                <button
                  hlmBtn
                  type="submit"
                  variant="outline"
                  size="sm"
                  class="bg-background h-9 w-full shrink-0 sm:w-auto"
                  [disabled]="!mapFrom().trim() || !mapTo().trim()"
                >
                  <ng-icon name="matAddRound" class="size-4" aria-hidden="true" />
                  Add
                </button>
              </div>
            </form>

            <div class="flex-1 space-y-2">
              @if (mappingEntries().length === 0) {
                <div
                  class="text-muted-foreground border-border/80 bg-muted/15 flex flex-col items-center gap-1.5 rounded-xl border border-dashed px-4 py-7 text-center text-xs"
                >
                  <ng-icon
                    name="matLanguageRound"
                    class="text-muted-foreground size-5"
                    aria-hidden="true"
                  />
                  <p class="max-w-xs text-pretty">
                    No domain mappings configured yet. Add a pair above or detect subdomains from
                    your vault.
                  </p>
                </div>
              } @else {
                <ul class="space-y-1.5" aria-label="Configured domain mappings">
                  @for (entry of mappingEntries(); track entry[0]) {
                    <li
                      class="vl-mapping-row border-border/80 bg-background grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-xl border px-3 py-2 text-xs sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto]"
                    >
                      <span class="text-muted-foreground min-w-0 font-mono break-all">
                        {{ entry[0] }}
                      </span>
                      <span
                        class="bg-muted/60 text-muted-foreground hidden size-5 items-center justify-center rounded-full sm:inline-flex"
                        aria-hidden="true"
                      >
                        <ng-icon name="matArrowForwardRound" class="size-3" />
                      </span>
                      <span
                        class="text-foreground col-span-1 flex min-w-0 items-center gap-1.5 font-mono font-medium break-all sm:col-span-1"
                      >
                        <ng-icon
                          name="matArrowForwardRound"
                          class="text-muted-foreground size-3 shrink-0 sm:hidden"
                          aria-hidden="true"
                        />
                        {{ entry[1] }}
                      </span>
                      <button
                        hlmBtn
                        type="button"
                        variant="ghost"
                        size="xs"
                        class="text-muted-foreground hover:text-destructive-readable hover:bg-destructive/10 shrink-0 justify-self-end"
                        [attr.aria-label]="'Remove mapping ' + entry[0] + ' to ' + entry[1]"
                        (click)="removeMapping.emit(entry[0])"
                      >
                        <ng-icon name="matDeleteRound" class="size-3.5" aria-hidden="true" />
                        Remove
                      </button>
                    </li>
                  }
                </ul>
              }
            </div>
          </div>

          <div class="vl-card-footer-band flex flex-wrap gap-2 px-5 py-3.5">
            <button
              hlmBtn
              type="button"
              variant="default"
              size="sm"
              class="min-h-9"
              [disabled]="mappingEntries().length === 0"
              (click)="applyMappings.emit()"
            >
              Apply Domain Mappings
            </button>
            <button
              hlmBtn
              type="button"
              variant="outline"
              size="sm"
              class="bg-background min-h-9"
              (click)="suggestMappings.emit()"
            >
              Detect Subdomains
            </button>
          </div>
        </section>
      </div>

      <section
        hlmCard
        size="sm"
        class="vl-ai-banner flex flex-wrap items-center justify-between gap-3 px-5 py-4"
      >
        <div class="flex min-w-0 items-center gap-3 text-xs">
          <span class="vl-icon-badge" aria-hidden="true">
            <ng-icon name="matSmartToyRound" class="size-4.5" />
          </span>
          <span class="text-pretty">
            Want AI folder suggestions, name cleanup, or semantic duplicate checks?
          </span>
        </div>
        <button
          hlmBtn
          type="button"
          variant="outline"
          size="sm"
          class="bg-background shrink-0"
          (click)="openAi.emit()"
        >
          Open AI Assistant
        </button>
      </section>
    </div>
  `,
})
export class BatchEditPanelComponent {
  protected readonly Math = Math;
  protected readonly Boolean = Boolean;

  readonly mappings = input.required<Record<string, string>>();
  readonly previewFn =
    input.required<
      (
        field: string,
        pattern: string,
        replacement: string,
        targetMode: BatchEditTargetMode,
      ) => BatchMatchPreview[]
    >();

  readonly applyBatch = output<BatchEditRequest>();
  readonly normalizeAll = output<void>();
  readonly addMapping = output<{ from: string; to: string }>();
  readonly removeMapping = output<string>();
  readonly applyMappings = output<void>();
  readonly suggestMappings = output<void>();
  readonly openAi = output<void>();

  protected readonly field = signal("name");
  protected readonly targetMode = signal<BatchEditTargetMode>("all");
  protected readonly replacementPlaceholder = "e.g. https:// or {{domain.tld}}";
  protected readonly replacementVariables = [
    "{{domain.tld}}",
    "{{sub.domain.tld}}",
    "{{hostname}}",
    "{{username}}",
    "{{name}}",
  ] as const;
  protected readonly pattern = signal("");
  protected readonly replacement = signal("");
  /** The inputs a preview was computed for; a preview is only shown while they still match. */
  private readonly previewKey = computed(() =>
    JSON.stringify([this.field(), this.targetMode(), this.pattern(), this.replacement()]),
  );
  private readonly previewResult = signal<{ key: string; matches: BatchMatchPreview[] }>({
    key: "",
    matches: [],
  });
  /** Stale previews disappear as soon as the field, mode, pattern, or replacement changes. */
  protected readonly previewMatches = computed(() => {
    const result = this.previewResult();
    return result.key === this.previewKey() ? result.matches : [];
  });
  protected readonly previewError = signal("");
  /** True once a preview has run for the current inputs (distinguishes "no matches" from "not run"). */
  protected readonly previewRan = computed(() => this.previewResult().key === this.previewKey());
  /** Live regex syntax check so mistakes surface while typing, before a preview or apply. */
  protected readonly patternError = computed(() => {
    const p = this.pattern();
    if (!p || p.includes("{{")) return "";
    try {
      new RegExp(p, "i");
      return "";
    } catch (err) {
      return (err as Error).message.replace(/^Invalid regular expression:\s*/, "");
    }
  });

  protected readonly mapFrom = signal("");
  protected readonly mapTo = signal("");

  protected readonly canApply = computed(
    () =>
      Boolean(this.pattern().trim()) ||
      this.targetMode() === "empty" ||
      this.targetMode() === "clear",
  );

  protected readonly mappingEntries = computed(() => Object.entries(this.mappings()));

  protected readonly targetModeHint = computed(() => {
    switch (this.targetMode()) {
      case "non-empty":
        return "Only items that already have a value are changed.";
      case "empty":
        return "Only items with an empty value are changed (fills blanks).";
      case "clear":
        return "Matching values are cleared to empty.";
      default:
        return "Every item is checked against the pattern.";
    }
  });

  protected onTargetModeChange(value: string | null | undefined): void {
    const mode = value as BatchEditTargetMode;
    if (mode === "all" || mode === "non-empty" || mode === "empty" || mode === "clear") {
      this.targetMode.set(mode);
    }
  }

  protected onPreview(): void {
    this.previewError.set("");
    if (!this.canApply()) {
      this.previewResult.set({ key: "", matches: [] });
      this.previewError.set("Enter a pattern to preview matches.");
      return;
    }
    try {
      const fn = this.previewFn();
      this.previewResult.set({
        key: this.previewKey(),
        matches: fn(this.field(), this.pattern(), this.replacement(), this.targetMode()),
      });
    } catch (err) {
      this.previewResult.set({ key: "", matches: [] });
      this.previewError.set(`Invalid regex: ${(err as Error).message}`);
    }
  }

  protected insertVariable(token: string): void {
    this.replacement.update((current) => current + token);
  }

  protected applyPreset(field: string, pattern: string, replacement: string): void {
    this.field.set(field);
    this.targetMode.set("all");
    this.pattern.set(pattern);
    this.replacement.set(replacement);
    this.onPreview();
  }

  protected onApply(): void {
    this.applyBatch.emit({
      field: this.field(),
      pattern: this.pattern(),
      replacement: this.replacement(),
      targetMode: this.targetMode(),
    });
    this.previewResult.set({ key: "", matches: [] });
  }

  protected onAddMapping(): void {
    const from = this.mapFrom().trim();
    const to = this.mapTo().trim();
    if (!from || !to) return;
    this.addMapping.emit({ from, to });
    this.mapFrom.set("");
    this.mapTo.set("");
  }
}
