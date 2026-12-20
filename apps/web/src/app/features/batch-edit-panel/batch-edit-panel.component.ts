import { Component, computed, input, output, signal } from "@angular/core";
import { NgIcon } from "@ng-icons/core";
import { HlmButtonImports } from "@spartan-ng/helm/button";
import { HlmCardImports } from "@spartan-ng/helm/card";
import { HlmInputImports } from "@spartan-ng/helm/input";
import { HlmLabelImports } from "@spartan-ng/helm/label";
import { HlmNativeSelectImports } from "@spartan-ng/helm/native-select";
import { HlmWarningBox } from "@ui/components/warning-box";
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
  imports: [
    NgIcon,
    HlmWarningBox,
    ...HlmButtonImports,
    ...HlmCardImports,
    ...HlmInputImports,
    ...HlmLabelImports,
    ...HlmNativeSelectImports,
  ],
  styles: `
    .vl-step-title {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      font-size: 0.8125rem;
      font-weight: 600;
    }
    .vl-step-n {
      display: inline-grid;
      place-items: center;
      width: 1.25rem;
      height: 1.25rem;
      border-radius: 9999px;
      font-size: 0.7rem;
      background: var(--primary);
      color: var(--primary-foreground);
    }
    .vl-diff-row {
      display: grid;
      grid-template-columns: 1rem 1fr;
      gap: 0.25rem;
      border-radius: 0.25rem;
      padding: 0.125rem 0.375rem;
    }
    .vl-diff-del {
      background: color-mix(in oklab, var(--destructive) 12%, transparent);
      color: var(--muted-foreground);
      text-decoration: line-through;
    }
    .vl-diff-add {
      background: color-mix(in oklab, var(--success, green) 16%, transparent);
      font-weight: 500;
    }
  `,
  template: `
    <div class="@container space-y-4">
      <div class="grid gap-4 @2xl:grid-cols-2">
        <section hlmCard size="sm">
          <div hlmCardHeader>
            <h3 hlmCardTitle>Regex Batch Edit</h3>
            <p hlmCardDescription>Preview regex replacements before applying them.</p>
          </div>
          <div hlmCardContent class="space-y-4">
            <form class="space-y-4" (submit)="$event.preventDefault(); onPreview()">
              <div class="vl-step-title"><span class="vl-step-n">1</span>Choose what to edit</div>
              <div class="grid gap-3 @lg:grid-cols-2">
                <div class="space-y-1.5">
                  <label hlmLabel for="batch-field">Target Field</label>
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
                  <label hlmLabel for="batch-target-mode">Target Mode</label>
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
              <p class="text-muted-foreground -mt-1 text-xs">{{ targetModeHint() }}</p>
              <div class="vl-step-title"><span class="vl-step-n">2</span>Describe the change</div>
              <div class="space-y-1.5">
                <label hlmLabel for="batch-pattern">Regex Pattern</label>
                <input
                  hlmInput
                  id="batch-pattern"
                  placeholder="e.g. ^https?://www."
                  autocomplete="off"
                  autocapitalize="none"
                  spellcheck="false"
                  class="font-mono text-xs"
                  [forceInvalid]="Boolean(patternError())"
                  [attr.aria-describedby]="patternError() ? 'batch-pattern-error' : null"
                  [value]="pattern()"
                  (input)="pattern.set($any($event.target).value)"
                />
                @if (patternError()) {
                  <p
                    id="batch-pattern-error"
                    class="text-destructive-readable text-xs"
                    role="alert"
                  >
                    Invalid regex: {{ patternError() }}
                  </p>
                }
              </div>
              <div class="space-y-1.5">
                <label hlmLabel for="batch-replacement">Replacement</label>
                <input
                  hlmInput
                  id="batch-replacement"
                  aria-describedby="batch-replacement-hint"
                  [placeholder]="replacementPlaceholder"
                  [value]="replacement()"
                  (input)="replacement.set($any($event.target).value)"
                />
                <p id="batch-replacement-hint" class="text-muted-foreground text-[11px]">
                  Variables: <code>{{ varHint }}</code>
                </p>
              </div>

              <div class="flex flex-wrap gap-1.5">
                <button
                  hlmBtn
                  type="button"
                  variant="outline"
                  size="xs"
                  (click)="applyPreset('uri', '^http://', 'https://')"
                >
                  Preset: HTTP &rarr; HTTPS
                </button>
                <button
                  hlmBtn
                  type="button"
                  variant="outline"
                  size="xs"
                  (click)="applyPreset('uri', '^(https?://)www\\\\.', '$1')"
                >
                  Preset: Strip www.
                </button>
                <button
                  hlmBtn
                  type="button"
                  variant="outline"
                  size="xs"
                  (click)="applyPreset('uri', '\\\\?.*$', '')"
                >
                  Preset: Strip Query Params
                </button>
              </div>

              <div class="vl-step-title"><span class="vl-step-n">3</span>Preview, then apply</div>
              <div class="flex flex-wrap items-center gap-2">
                <button
                  hlmBtn
                  type="submit"
                  variant="outline"
                  size="sm"
                  [disabled]="Boolean(patternError())"
                >
                  Preview Matches
                </button>
                <button
                  hlmBtn
                  type="button"
                  [variant]="canApply() ? 'default' : 'outline'"
                  size="sm"
                  [disabled]="!canApply() || Boolean(patternError())"
                  (click)="onApply()"
                >
                  Apply Batch Edit
                </button>
                @if (canApply() && !previewRan()) {
                  <span class="text-muted-foreground text-xs"
                    >Preview first to review changes.</span
                  >
                }
              </div>
            </form>

            <div
              class="border-border flex flex-wrap items-center justify-between gap-2 border-t pt-3"
            >
              <span class="text-muted-foreground text-xs">
                Clean up whitespace and standard URI formatting across all items.
              </span>
              <button
                hlmBtn
                type="button"
                variant="secondary"
                size="sm"
                (click)="normalizeAll.emit()"
              >
                Normalize All Names &amp; URIs
              </button>
            </div>

            @if (previewError()) {
              <div hlmWarningBox color="destructive" compact="true">
                {{ previewError() }}
              </div>
            }

            @if (previewRan() && previewMatches().length === 0 && !previewError()) {
              <p
                class="text-muted-foreground rounded-md border border-dashed px-3 py-2.5 text-xs"
                role="status"
              >
                No items match this pattern. Nothing would change.
              </p>
            }

            @if (previewMatches().length > 0) {
              <div
                class="border-border bg-muted/40 max-h-72 space-y-2 overflow-y-auto rounded-md border p-2.5 text-xs"
                role="status"
              >
                <p class="text-muted-foreground font-medium">
                  Showing {{ Math.min(15, previewMatches().length) }} of
                  {{ previewMatches().length }} match(es)
                </p>
                <ul class="divide-border divide-y">
                  @for (m of previewMatches().slice(0, 15); track $index) {
                    <li class="py-2 first:pt-0 last:pb-0">
                      <div class="mb-1 font-medium">{{ m.label }}</div>
                      <div class="grid gap-1 font-mono">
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
            }
          </div>
        </section>

        <section hlmCard size="sm">
          <div hlmCardHeader>
            <h3 hlmCardTitle>Domain Mappings</h3>
            <p hlmCardDescription>
              Map subdomains (e.g. <code>mail.google.com</code>) to a primary domain
              (<code>google.com</code>).
            </p>
          </div>
          <div hlmCardContent class="space-y-3">
            <form
              class="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_max-content]"
              (submit)="$event.preventDefault(); onAddMapping()"
            >
              <label for="batch-map-from" class="sr-only">Source domain</label>
              <input
                hlmInput
                id="batch-map-from"
                class="min-w-0"
                placeholder="From (mail.google.com)"
                [value]="mapFrom()"
                (input)="mapFrom.set($any($event.target).value)"
              />
              <label for="batch-map-to" class="sr-only">Target domain</label>
              <input
                hlmInput
                id="batch-map-to"
                class="min-w-0"
                placeholder="To (google.com)"
                [value]="mapTo()"
                (input)="mapTo.set($any($event.target).value)"
              />
              <button
                hlmBtn
                type="submit"
                variant="outline"
                size="sm"
                class="w-full shrink-0 sm:w-auto"
                [disabled]="!mapFrom().trim() || !mapTo().trim()"
              >
                <ng-icon name="matAddRound" class="size-4" aria-hidden="true" />
                Add
              </button>
            </form>

            @if (mappingEntries().length === 0) {
              <p class="text-muted-foreground rounded-md border border-dashed px-3 py-2.5 text-xs">
                No domain mappings configured yet. Add a pair above or detect subdomains from your
                vault.
              </p>
            } @else {
              <ul class="space-y-1.5">
                @for (entry of mappingEntries(); track entry[0]) {
                  <li
                    class="border-border flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-1.5 text-xs"
                  >
                    <span class="min-w-0 font-mono break-all"
                      >{{ entry[0] }} &rarr; {{ entry[1] }}</span
                    >
                    <button
                      hlmBtn
                      type="button"
                      variant="outline"
                      size="xs"
                      class="hover:text-destructive-readable"
                      [attr.aria-label]="'Remove mapping ' + entry[0] + ' to ' + entry[1]"
                      (click)="removeMapping.emit(entry[0])"
                    >
                      Remove
                    </button>
                  </li>
                }
              </ul>
            }

            <div class="flex flex-wrap gap-2">
              <button
                hlmBtn
                type="button"
                variant="default"
                size="sm"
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
                (click)="suggestMappings.emit()"
              >
                Detect Subdomains
              </button>
            </div>
          </div>
        </section>
      </div>

      <section
        hlmCard
        size="sm"
        class="border-border bg-muted/20 flex flex-wrap items-center justify-between gap-3 px-4 py-3"
      >
        <div class="flex items-center gap-2.5 text-xs">
          <ng-icon
            name="matSmartToyRound"
            class="text-primary size-4 shrink-0"
            aria-hidden="true"
          />
          <span> Want AI folder suggestions, name cleanup, or semantic duplicate checks? </span>
        </div>
        <button hlmBtn type="button" variant="outline" size="xs" (click)="openAi.emit()">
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
  protected readonly varHint =
    "{{domain.tld}}, {{sub.domain.tld}}, {{hostname}}, {{username}}, {{name}}";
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
