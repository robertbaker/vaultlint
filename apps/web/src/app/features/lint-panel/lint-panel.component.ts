import { Component, computed, inject, input, OnInit, output, signal } from "@angular/core";
import { NgIcon, provideIcons } from "@ng-icons/core";
import { matBuildRound, matErrorRound } from "@ng-icons/material-symbols/round";
import { HlmBadgeImports } from "@r5industries/spartan-ui/helm/badge";
import { buttonVariants, HlmButtonImports } from "@r5industries/spartan-ui/helm/button";
import { HlmButtonGroupImports } from "@r5industries/spartan-ui/helm/button-group";
import { HlmCardImports } from "@r5industries/spartan-ui/helm/card";
import { HlmEmptyImports } from "@r5industries/spartan-ui/helm/empty";
import { HlmInputImports } from "@r5industries/spartan-ui/helm/input";
import { HlmLabelImports } from "@r5industries/spartan-ui/helm/label";
import { HlmNativeSelectImports } from "@r5industries/spartan-ui/helm/native-select";
import {
  LINT_RULE_MAP,
  LINT_RULES,
  parseLintConfigJson,
  sanitizeLintConfig,
  type ActiveLintSeverity,
  type LintFinding,
  type LintFixMode,
  type LintPresetName,
  type LintResult,
  type LintRuleId,
  type LintSeverity,
  type VaultLintConfig,
} from "@vaultlint/vault-ops";

import { downloadBlob } from "../../core/download";
import { BROWSER_STORAGE } from "../../core/storage.token";

interface NamedLintProfile {
  id: string;
  name: string;
  config: VaultLintConfig;
}

interface SavedLintProfiles {
  version: 1;
  selectedId: string;
  profiles: NamedLintProfile[];
}

interface GroupedLintRule {
  ruleId: LintRuleId;
  title: string;
  description: string;
  severity: ActiveLintSeverity;
  fixable: LintFixMode;
  findings: LintFinding[];
}

const SEVERITY_RANK: Record<ActiveLintSeverity, number> = {
  error: 0,
  warning: 1,
  hint: 2,
};

@Component({
  selector: "app-lint-panel",
  providers: [provideIcons({ matBuildRound, matErrorRound })],
  imports: [
    NgIcon,
    ...HlmBadgeImports,
    ...HlmButtonImports,
    ...HlmButtonGroupImports,
    ...HlmCardImports,
    ...HlmEmptyImports,
    ...HlmInputImports,
    ...HlmLabelImports,
    ...HlmNativeSelectImports,
  ],
  styles: `
    .vl-lint-summary {
      background: linear-gradient(
        135deg,
        color-mix(in oklab, var(--_tone, var(--success)) 8%, var(--card)) 0%,
        var(--card) 58%
      );
    }
    .vl-lint-tone-danger {
      --_tone: var(--destructive);
    }
    .vl-lint-tone-warning {
      --_tone: var(--warning);
    }
    .vl-lint-tone-success {
      --_tone: var(--success);
    }
  `,
  template: `
    <div class="@container space-y-4">
      <!-- Summary header: status, severity breakdown (also filters) and primary fix actions -->
      @if (lintResult(); as res) {
        <section
          hlmCard
          size="sm"
          aria-label="Vault check summary"
          [class]="
            'vl-lint-summary border-border/80 overflow-hidden rounded-2xl border border-l-[3px] shadow-xs ring-0 ' +
            (status().tone === 'danger'
              ? 'vl-lint-tone-danger border-l-destructive'
              : status().tone === 'warning'
                ? 'vl-lint-tone-warning border-l-warning'
                : 'vl-lint-tone-success border-l-success')
          "
        >
          <div hlmCardContent class="space-y-4 py-4">
            <div class="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
              <div class="flex min-w-0 items-center gap-3.5">
                <span
                  class="flex size-11 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset"
                  [class]="
                    status().tone === 'danger'
                      ? 'bg-destructive/12 text-destructive-readable ring-destructive/25'
                      : status().tone === 'warning'
                        ? 'bg-warning/15 text-warning-readable ring-warning/30'
                        : 'bg-success/15 text-success-readable ring-success/25'
                  "
                  aria-hidden="true"
                >
                  <ng-icon [name]="status().icon" class="size-6" />
                </span>
                <div class="min-w-0 space-y-0.5">
                  <h3 class="text-base leading-tight font-semibold text-balance">
                    {{ status().title }}
                  </h3>
                  <p class="text-muted-foreground text-xs leading-relaxed text-pretty">
                    {{ status().detail }}
                  </p>
                </div>
              </div>

              <div class="flex flex-wrap items-center gap-2">
                @if (fixableTotal() > 0) {
                  <button
                    hlmBtn
                    type="button"
                    [variant]="res.counts.fixableSafe > 0 ? 'default' : 'outline'"
                    size="sm"
                    [disabled]="res.counts.fixableSafe === 0"
                    (click)="autofixSafe.emit()"
                  >
                    <ng-icon name="matBuildRound" class="size-4" aria-hidden="true" />
                    <span class="sm:hidden">Fix Safe ({{ res.counts.fixableSafe }})</span>
                    <span class="hidden sm:inline"
                      >Auto-Fix Safe ({{ res.counts.fixableSafe }})</span
                    >
                  </button>
                  <button
                    hlmBtn
                    type="button"
                    variant="outline"
                    class="border-warning/45 bg-background/70 text-warning-readable hover:bg-warning/12"
                    size="sm"
                    (click)="autofixAll.emit()"
                  >
                    <span class="sm:hidden">Fix All ({{ fixableTotal() }})</span>
                    <span class="hidden sm:inline"
                      >Auto-Fix All incl. Unsafe ({{ fixableTotal() }})</span
                    >
                  </button>
                } @else if (res.counts.total > 0) {
                  <span
                    class="border-border/70 bg-background/70 text-muted-foreground rounded-lg border px-2.5 py-1.5 text-xs"
                  >
                    Nothing here can be fixed automatically. Open an item to edit it.
                  </span>
                }
              </div>
            </div>

            @if (res.counts.total > 0) {
              <div
                class="bg-muted/80 ring-border/50 flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full p-0.5 ring-1 ring-inset"
                role="img"
                [attr.aria-label]="
                  res.counts.error +
                  ' errors, ' +
                  res.counts.warning +
                  ' warnings, ' +
                  res.counts.hint +
                  ' hints'
                "
              >
                @if (res.counts.error > 0) {
                  <div
                    class="bg-destructive h-full rounded-full transition-[width] duration-300"
                    [style.width.%]="share(res.counts.error, res.counts.total)"
                  ></div>
                }
                @if (res.counts.warning > 0) {
                  <div
                    class="bg-warning h-full rounded-full transition-[width] duration-300"
                    [style.width.%]="share(res.counts.warning, res.counts.total)"
                  ></div>
                }
                @if (res.counts.hint > 0) {
                  <div
                    class="bg-muted-foreground/55 h-full rounded-full transition-[width] duration-300"
                    [style.width.%]="share(res.counts.hint, res.counts.total)"
                  ></div>
                }
              </div>
            }

            <div
              class="grid grid-cols-2 gap-2.5 @lg:grid-cols-4"
              role="group"
              aria-label="Filter by severity"
            >
              @for (tile of severityTiles(res); track tile.id) {
                <button
                  type="button"
                  class="focus-visible:ring-ring/50 flex min-h-13 items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left transition-all outline-none focus-visible:ring-[3px]"
                  [class]="
                    severityFilter() === tile.id
                      ? tile.activeClass + ' shadow-xs ring-1 ring-inset'
                      : 'border-border/80 bg-background/75 hover:border-border hover:bg-background'
                  "
                  [attr.aria-pressed]="severityFilter() === tile.id"
                  (click)="severityFilter.set(tile.id)"
                >
                  <span class="flex items-center gap-2 text-xs font-medium">
                    <span class="size-2 shrink-0 rounded-full" [class]="tile.dotClass"></span>
                    {{ tile.label }}
                  </span>
                  <span class="text-xl leading-none font-semibold tracking-tight tabular-nums">{{
                    tile.count
                  }}</span>
                </button>
              }
            </div>
          </div>
        </section>
      }

      <!-- Compact Primary Toolbar -->
      <section
        aria-label="Lint ruleset and profile controls"
        class="border-border/75 bg-muted/25 rounded-xl border px-3.5 py-2.5 sm:px-4 sm:py-3"
      >
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div
            class="grid w-full grid-cols-2 items-center gap-3 sm:flex sm:w-auto sm:flex-wrap sm:gap-4"
          >
            <div class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
              <label
                hlmLabel
                for="lint-ruleset"
                class="text-muted-foreground text-[0.6875rem] font-semibold tracking-wider uppercase sm:text-xs sm:font-medium sm:tracking-normal sm:normal-case"
              >
                Ruleset
              </label>
              <hlm-native-select
                size="sm"
                selectId="lint-ruleset"
                class="w-full sm:w-auto"
                [value]="ruleset()"
                (valueChange)="onRulesetChange($event)"
                aria-label="Lint ruleset preset"
              >
                <option hlmNativeSelectOption value="recommended">Recommended</option>
                <option hlmNativeSelectOption value="strict">Strict</option>
                <option hlmNativeSelectOption value="minimal">Minimal</option>
              </hlm-native-select>
            </div>

            <div class="bg-border/70 hidden h-5 w-px sm:block" aria-hidden="true"></div>

            <div class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
              <label
                hlmLabel
                for="lint-profile"
                class="text-muted-foreground text-[0.6875rem] font-semibold tracking-wider uppercase sm:text-xs sm:font-medium sm:tracking-normal sm:normal-case"
              >
                Profile
              </label>
              <hlm-native-select
                size="sm"
                selectId="lint-profile"
                class="w-full sm:w-auto"
                [value]="selectedProfileId()"
                (valueChange)="selectProfile($event)"
                aria-label="Named lint profile"
              >
                @for (profile of profiles(); track profile.id) {
                  <option hlmNativeSelectOption [value]="profile.id">{{ profile.name }}</option>
                }
              </hlm-native-select>
            </div>
          </div>

          <button
            hlmBtn
            type="button"
            [variant]="showRulesConfig() ? 'secondary' : 'outline'"
            size="sm"
            class="bg-background/80 w-full sm:w-auto"
            [attr.aria-expanded]="showRulesConfig()"
            (click)="showRulesConfig.set(!showRulesConfig())"
          >
            <ng-icon name="matTuneRound" class="size-4" aria-hidden="true" />
            <span>{{ showRulesConfig() ? "Hide Settings" : "Profiles & Rules" }}</span>
            @if (overrideCount() > 0) {
              <span hlmBadge variant="secondary" size="sm" class="tabular-nums">
                {{ overrideCount() }}
              </span>
            }
          </button>
        </div>
      </section>

      <!-- Collapsible Profiles & Rule Severities Panel -->
      @if (showRulesConfig()) {
        <section
          hlmCard
          size="sm"
          class="border-border/80 bg-card overflow-hidden rounded-2xl border shadow-xs ring-0"
        >
          <div hlmCardHeader class="border-border/70 bg-muted/25 border-b pb-3">
            <h3 hlmCardTitle class="text-sm text-balance">Profiles &amp; Rule Severities</h3>
            <p hlmCardDescription class="text-xs text-pretty">
              Save named lint profiles locally or customize individual rule levels (error, warning,
              hint, or off).
            </p>
          </div>
          <div hlmCardContent class="space-y-4 pt-4">
            <div class="border-border/75 bg-muted/20 space-y-3.5 rounded-xl border p-3.5">
              <div class="grid gap-3.5 @lg:grid-cols-2">
                <div class="space-y-1.5">
                  <label hlmLabel for="lint-new-profile" class="text-xs font-medium">
                    Save as new profile
                  </label>
                  <div class="flex gap-2">
                    <input
                      hlmInput
                      id="lint-new-profile"
                      class="bg-background h-8 flex-1 text-xs"
                      [value]="newProfileName()"
                      (input)="newProfileName.set($any($event.target).value)"
                      placeholder="Profile name"
                    />
                    <button
                      hlmBtn
                      type="button"
                      variant="outline"
                      size="sm"
                      [disabled]="!newProfileName().trim()"
                      (click)="saveAsNewProfile()"
                    >
                      Save As
                    </button>
                  </div>
                </div>

                <div class="space-y-1.5">
                  <label hlmLabel for="lint-rename-profile" class="text-xs font-medium">
                    Rename current profile
                  </label>
                  <div class="flex gap-2">
                    <input
                      hlmInput
                      id="lint-rename-profile"
                      class="bg-background h-8 flex-1 text-xs"
                      [value]="renameProfileName()"
                      (input)="renameProfileName.set($any($event.target).value)"
                      placeholder="Rename profile"
                    />
                    <button
                      hlmBtn
                      type="button"
                      variant="outline"
                      size="sm"
                      [disabled]="!renameProfileName().trim()"
                      (click)="renameSelectedProfile()"
                    >
                      Rename
                    </button>
                  </div>
                </div>
              </div>

              <div class="border-border/60 flex flex-wrap items-center gap-2 border-t pt-3">
                <button hlmBtn type="button" variant="outline" size="xs" (click)="exportProfile()">
                  Export JSON
                </button>
                <label [class]="fileButtonClasses">
                  Import JSON
                  <input
                    type="file"
                    accept=".json,application/json"
                    class="sr-only"
                    (change)="importProfileFile($event)"
                  />
                </label>
                <button
                  hlmBtn
                  type="button"
                  variant="ghost"
                  size="xs"
                  [disabled]="profiles().length < 2"
                  (click)="deleteSelectedProfile()"
                >
                  Delete Profile
                </button>
                @if (hasOverrides()) {
                  <button
                    hlmBtn
                    type="button"
                    variant="ghost"
                    size="xs"
                    (click)="resetCurrentOverrides()"
                  >
                    Reset Overrides
                  </button>
                }
              </div>
            </div>

            <div class="grid gap-2 @lg:grid-cols-2">
              @for (rule of allRules; track rule.id) {
                <div
                  class="border-border/75 bg-background/60 hover:border-border hover:bg-muted/20 flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 transition-colors"
                >
                  <div class="min-w-0 space-y-0.5">
                    <div class="flex flex-wrap items-center gap-1.5">
                      <span class="font-mono text-xs font-semibold">{{ rule.id }}</span>
                      @if (rule.fixable) {
                        <span hlmBadge variant="secondary" size="sm" class="text-[0.6875rem]">
                          {{ rule.fixable }} fix
                        </span>
                      }
                    </div>
                    <p class="text-muted-foreground truncate text-xs" [title]="rule.description">
                      {{ rule.description }}
                    </p>
                  </div>
                  <hlm-native-select
                    size="sm"
                    [value]="effectiveSeverity(rule.id)"
                    (valueChange)="onRuleSeverityChange(rule.id, $event)"
                    [attr.aria-label]="'Severity for ' + rule.id"
                  >
                    <option hlmNativeSelectOption value="error">error</option>
                    <option hlmNativeSelectOption value="warning">warning</option>
                    <option hlmNativeSelectOption value="hint">hint</option>
                    <option hlmNativeSelectOption value="off">off</option>
                  </hlm-native-select>
                </div>
              }
            </div>
          </div>
        </section>
      }

      <!-- Summary Chips, Severity Filter & View Mode -->
      @if (lintResult(); as res) {
        <div class="flex flex-wrap items-center justify-between gap-3 pt-0.5">
          <p
            class="text-muted-foreground text-xs font-medium tabular-nums"
            role="status"
            aria-live="polite"
          >
            Showing {{ filteredFindings().length }} of {{ res.counts.total }} findings
          </p>

          <hlm-button-group aria-label="Findings view mode">
            <button
              hlmBtn
              type="button"
              size="xs"
              [variant]="viewMode() === 'grouped' ? 'default' : 'outline'"
              [attr.aria-pressed]="viewMode() === 'grouped'"
              (click)="viewMode.set('grouped')"
            >
              By rule
            </button>
            <button
              hlmBtn
              type="button"
              size="xs"
              [variant]="viewMode() === 'flat' ? 'default' : 'outline'"
              [attr.aria-pressed]="viewMode() === 'flat'"
              (click)="viewMode.set('flat')"
            >
              All findings
            </button>
          </hlm-button-group>
        </div>

        @if (ruleOptions().length > 1) {
          <div
            class="scroll-fade-x flex max-w-full flex-nowrap items-center gap-1.5 py-0.5"
            role="group"
            aria-label="Filter by rule"
          >
            <button
              hlmBtn
              type="button"
              size="xs"
              class="touch-target shrink-0"
              [variant]="ruleFilter() === 'all' ? 'secondary' : 'outline'"
              [attr.aria-pressed]="ruleFilter() === 'all'"
              (click)="ruleFilter.set('all')"
            >
              Any rule
            </button>
            @for (opt of ruleOptions(); track opt.ruleId) {
              <button
                hlmBtn
                type="button"
                size="xs"
                class="touch-target shrink-0 font-mono tabular-nums"
                [variant]="ruleFilter() === opt.ruleId ? 'secondary' : 'outline'"
                [attr.aria-pressed]="ruleFilter() === opt.ruleId"
                (click)="ruleFilter.set(opt.ruleId)"
              >
                {{ opt.ruleId }} · {{ opt.count }}
              </button>
            }
          </div>
        }
        <!-- Findings Presentation -->
        @if (filteredFindings().length === 0) {
          <hlm-empty class="border-border/80 bg-card/60 rounded-xl border border-dashed py-10">
            <div hlmEmptyHeader>
              <div
                hlmEmptyMedia
                variant="icon"
                class="bg-success/12 ring-success/25 rounded-full ring-1 ring-inset"
              >
                <ng-icon name="matCheckCircleRound" class="text-success-readable size-5" />
              </div>
              @if (res.counts.total === 0) {
                <div hlmEmptyTitle class="text-balance">All clear</div>
                <div hlmEmptyDescription class="text-pretty">
                  No lint findings for the {{ res.ruleset }} ruleset. Your vault passes every active
                  check.
                </div>
              } @else {
                <div hlmEmptyTitle class="text-balance">No lint findings</div>
                <div hlmEmptyDescription class="text-pretty">
                  No lint findings match the current filter and ruleset.
                </div>
              }
            </div>
            <div hlmEmptyContent>
              @if (res.counts.total > 0) {
                <button
                  hlmBtn
                  type="button"
                  variant="outline"
                  size="sm"
                  (click)="severityFilter.set('all'); ruleFilter.set('all')"
                >
                  Show all findings
                </button>
              } @else if (res.ruleset !== "strict") {
                <button
                  hlmBtn
                  type="button"
                  variant="outline"
                  size="sm"
                  (click)="onRulesetChange('strict')"
                >
                  Try the Strict ruleset
                </button>
              }
            </div>
          </hlm-empty>
        } @else if (viewMode() === "grouped") {
          <div class="space-y-3">
            @for (group of groupedFindings(); track group.ruleId; let i = $index) {
              <details
                class="animated-details group border-border/80 bg-card overflow-hidden rounded-2xl border border-l-[3px] shadow-xs"
                [class.border-l-destructive]="group.severity === 'error'"
                [class.border-l-warning]="group.severity === 'warning'"
                [class.border-l-muted-foreground]="group.severity === 'hint'"
                [open]="i < 2"
              >
                <summary
                  class="bg-muted/25 hover:bg-muted/35 group-open:border-border/70 flex cursor-pointer list-none flex-wrap items-center justify-between gap-x-3 gap-y-1.5 px-4 py-3.5 transition-colors group-open:border-b [&::-webkit-details-marker]:hidden"
                >
                  <div class="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                    <ng-icon
                      name="matKeyboardArrowDownRound"
                      class="text-muted-foreground size-4 shrink-0 -rotate-90 transition-transform duration-150 group-open:rotate-0"
                      aria-hidden="true"
                    />
                    <span
                      hlmBadge
                      size="sm"
                      [variant]="
                        group.severity === 'error'
                          ? 'destructive'
                          : group.severity === 'warning'
                            ? 'warning'
                            : 'outline'
                      "
                      class="uppercase"
                    >
                      {{ group.severity }}
                    </span>
                    <code
                      class="border-border/65 bg-background/80 rounded-md border px-1.5 py-0.5 font-mono text-xs font-semibold tracking-tight"
                      >{{ group.ruleId }}</code
                    >
                    <span hlmBadge variant="secondary" size="sm" class="tabular-nums">
                      {{ group.findings.length }} item{{ group.findings.length === 1 ? "" : "s" }}
                    </span>
                    @if (group.fixable) {
                      <span hlmBadge variant="outline" size="sm" class="text-[0.6875rem]">
                        {{ group.fixable }} autofix
                      </span>
                    }
                  </div>
                  <p class="text-muted-foreground w-full pl-6 text-xs leading-relaxed text-pretty">
                    {{ group.description }}
                  </p>
                </summary>

                <div class="divide-border/65 divide-y">
                  @if (group.fixable === "safe") {
                    <div
                      class="bg-muted/20 flex flex-wrap items-center justify-between gap-2 px-4 py-2.5"
                    >
                      <span class="text-muted-foreground text-xs">
                        Safe to fix automatically for all {{ group.findings.length }} matching
                        item{{ group.findings.length === 1 ? "" : "s" }}.
                      </span>
                      <button
                        hlmBtn
                        type="button"
                        variant="default"
                        size="xs"
                        (click)="autofixRule.emit(group.ruleId)"
                      >
                        <ng-icon name="matBuildRound" class="size-3.5" aria-hidden="true" />
                        Fix all ({{ group.findings.length }})
                      </button>
                    </div>
                  }
                  @for (finding of group.findings; track finding.ruleId + ":" + finding.itemIndex) {
                    <div
                      class="hover:bg-muted/35 flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors"
                    >
                      <div class="min-w-0 flex-1 space-y-0.5">
                        <div class="min-w-0 text-sm font-medium wrap-anywhere">
                          {{ finding.itemName }}
                        </div>
                        <p
                          class="text-muted-foreground min-w-0 text-xs leading-relaxed wrap-anywhere"
                        >
                          {{ finding.message }}
                        </p>
                      </div>
                      <button
                        hlmBtn
                        type="button"
                        variant="outline"
                        size="sm"
                        class="min-h-9 shrink-0"
                        [attr.aria-label]="'Edit item ' + finding.itemName"
                        (click)="editItem.emit(finding.itemIndex)"
                      >
                        Edit Item
                      </button>
                    </div>
                  }
                </div>
              </details>
            }
          </div>
        } @else {
          <section
            hlmCard
            size="sm"
            class="border-border/80 bg-card overflow-hidden rounded-2xl border shadow-xs ring-0"
          >
            <div hlmCardContent class="divide-border/65 divide-y p-0">
              @for (finding of filteredFindings(); track finding.ruleId + ":" + finding.itemIndex) {
                <div
                  class="content-auto hover:bg-muted/35 flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors"
                >
                  <div class="min-w-0 flex-1 space-y-1">
                    <div class="flex flex-wrap items-center gap-2">
                      <span
                        hlmBadge
                        size="sm"
                        [variant]="
                          finding.severity === 'error'
                            ? 'destructive'
                            : finding.severity === 'warning'
                              ? 'warning'
                              : 'outline'
                        "
                        class="uppercase"
                      >
                        {{ finding.severity }}
                      </span>
                      <code
                        class="border-border/65 bg-muted/60 rounded-md border px-1.5 py-0.5 font-mono text-xs font-semibold"
                        >{{ finding.ruleId }}</code
                      >
                      <span class="min-w-0 text-sm font-medium wrap-anywhere">{{
                        finding.itemName
                      }}</span>
                      @if (finding.fixable) {
                        <span hlmBadge variant="outline" size="sm" class="text-[0.6875rem]">
                          {{ finding.fixable }} autofix
                        </span>
                      }
                    </div>
                    <p class="text-muted-foreground min-w-0 text-xs leading-relaxed wrap-anywhere">
                      {{ finding.message }}
                    </p>
                  </div>
                  <div class="flex shrink-0 items-center gap-2">
                    @if (finding.fixable === "safe") {
                      <button
                        hlmBtn
                        type="button"
                        variant="outline"
                        size="sm"
                        class="min-h-9"
                        [attr.aria-label]="'Fix rule ' + finding.ruleId"
                        (click)="autofixRule.emit(finding.ruleId)"
                      >
                        Fix Rule
                      </button>
                    }
                    <button
                      hlmBtn
                      type="button"
                      variant="outline"
                      size="sm"
                      class="min-h-9"
                      [attr.aria-label]="'Edit item ' + finding.itemName"
                      (click)="editItem.emit(finding.itemIndex)"
                    >
                      Edit Item
                    </button>
                  </div>
                </div>
              }
            </div>
          </section>
        }
      }
    </div>
  `,
})
export class LintPanelComponent implements OnInit {
  protected readonly fileButtonClasses = buttonVariants({
    variant: "outline",
    size: "xs",
    class: "cursor-pointer focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2",
  });
  private readonly storage = inject(BROWSER_STORAGE);
  private readonly savedProfiles = this.loadProfiles();
  readonly lintResult = input<LintResult | null>(null);
  readonly ruleset = input<LintPresetName>("recommended");
  readonly overrides = input<Partial<Record<LintRuleId, LintSeverity>>>({});

  readonly rulesetChange = output<LintPresetName>();
  readonly ruleSeverityChange = output<{ ruleId: LintRuleId; severity: LintSeverity }>();
  readonly resetRules = output<void>();
  readonly profileImported = output<VaultLintConfig>();
  /** Re-applies the saved profile on mount without announcing it. */
  readonly profileRestored = output<VaultLintConfig>();
  readonly profileImportFailed = output<string>();
  readonly autofixSafe = output<void>();
  readonly autofixAll = output<void>();
  readonly autofixRule = output<LintRuleId>();
  readonly editItem = output<number>();

  protected readonly allRules = LINT_RULES;
  protected readonly showRulesConfig = signal(false);
  protected readonly viewMode = signal<"grouped" | "flat">("grouped");
  protected readonly severityFilter = signal<"all" | ActiveLintSeverity>("all");
  protected readonly ruleFilter = signal<"all" | LintRuleId>("all");
  protected readonly profiles = signal<NamedLintProfile[]>(this.savedProfiles.profiles);
  protected readonly selectedProfileId = signal(this.savedProfiles.selectedId);
  protected readonly newProfileName = signal("");
  protected readonly renameProfileName = signal("");

  protected readonly overrideCount = computed(() => Object.keys(this.overrides()).length);
  protected readonly hasOverrides = computed(() => this.overrideCount() > 0);

  ngOnInit(): void {
    const selected = this.profiles().find((profile) => profile.id === this.selectedProfileId());
    if (selected) {
      this.renameProfileName.set(selected.name);
      this.profileRestored.emit(selected.config);
    }
  }

  protected readonly filteredFindings = computed(() => {
    const res = this.lintResult();
    if (!res) return [];
    const filter = this.severityFilter();
    const rule = this.ruleFilter();
    return res.findings.filter(
      (f) => (filter === "all" || f.severity === filter) && (rule === "all" || f.ruleId === rule),
    );
  });

  protected readonly fixableTotal = computed(() => {
    const counts = this.lintResult()?.counts;
    return (counts?.fixableSafe ?? 0) + (counts?.fixableUnsafe ?? 0);
  });

  protected readonly status = computed<{
    tone: "success" | "warning" | "danger";
    icon: string;
    title: string;
    detail: string;
  }>(() => {
    const counts = this.lintResult()?.counts;
    if (!counts || counts.total === 0) {
      return {
        tone: "success",
        icon: "matCheckCircleRound",
        title: "All checks passed",
        detail: "No findings under the current ruleset.",
      };
    }
    const fixable = this.fixableTotal();
    const detail = `${counts.total} ${counts.total === 1 ? "finding" : "findings"}${
      fixable > 0 ? `, ${fixable} can be fixed automatically` : ""
    }.`;
    if (counts.error > 0) {
      return { tone: "danger", icon: "matErrorRound", title: "Needs attention", detail };
    }
    if (counts.warning > 0) {
      return { tone: "warning", icon: "matWarningRound", title: "Worth a review", detail };
    }
    return { tone: "success", icon: "matCheckCircleRound", title: "Looking good", detail };
  });

  protected readonly ruleOptions = computed(() => {
    const res = this.lintResult();
    if (!res) return [];
    const filter = this.severityFilter();
    const counts = new Map<LintRuleId, number>();
    for (const f of res.findings) {
      if (filter !== "all" && f.severity !== filter) continue;
      counts.set(f.ruleId, (counts.get(f.ruleId) ?? 0) + 1);
    }
    return [...counts].map(([ruleId, count]) => ({ ruleId, count }));
  });

  protected severityTiles(res: LintResult) {
    return [
      {
        id: "all" as const,
        label: "All",
        count: res.counts.total,
        dotClass: "bg-foreground/60",
        activeClass: "border-primary bg-primary/10",
      },
      {
        id: "error" as const,
        label: "Errors",
        count: res.counts.error,
        dotClass: "bg-destructive",
        activeClass: "border-destructive bg-destructive/10",
      },
      {
        id: "warning" as const,
        label: "Warnings",
        count: res.counts.warning,
        dotClass: "bg-warning",
        activeClass: "border-warning bg-warning/10",
      },
      {
        id: "hint" as const,
        label: "Hints",
        count: res.counts.hint,
        dotClass: "bg-muted-foreground/60",
        activeClass: "border-foreground/40 bg-muted",
      },
    ];
  }

  protected share(part: number, total: number): number {
    return total > 0 ? (part / total) * 100 : 0;
  }

  protected readonly groupedFindings = computed<GroupedLintRule[]>(() => {
    const groups = new Map<LintRuleId, GroupedLintRule>();
    for (const finding of this.filteredFindings()) {
      const existing = groups.get(finding.ruleId);
      if (existing) {
        existing.findings.push(finding);
        if (SEVERITY_RANK[finding.severity] < SEVERITY_RANK[existing.severity]) {
          existing.severity = finding.severity;
        }
        if (finding.fixable === "safe") existing.fixable = "safe";
        else if (finding.fixable === "unsafe" && !existing.fixable) existing.fixable = "unsafe";
      } else {
        const meta = LINT_RULE_MAP.get(finding.ruleId);
        groups.set(finding.ruleId, {
          ruleId: finding.ruleId,
          title: meta?.title ?? finding.ruleId,
          description: meta?.description ?? "",
          severity: finding.severity,
          fixable: finding.fixable,
          findings: [finding],
        });
      }
    }
    return [...groups.values()].sort(
      (a, b) =>
        SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
        b.findings.length - a.findings.length,
    );
  });

  protected effectiveSeverity(ruleId: LintRuleId): LintSeverity {
    return this.lintResult()?.effectiveRules[ruleId] ?? "off";
  }

  protected onRulesetChange(value: string | null | undefined): void {
    if (value === "recommended" || value === "strict" || value === "minimal") {
      this.rulesetChange.emit(value as LintPresetName);
      this.persistCurrentConfig({ extends: value, rules: {} });
    }
  }

  protected onRuleSeverityChange(ruleId: LintRuleId, value: string | null | undefined): void {
    if (value === "error" || value === "warning" || value === "hint" || value === "off") {
      this.ruleSeverityChange.emit({ ruleId, severity: value as LintSeverity });
      this.persistCurrentConfig({
        extends: this.ruleset(),
        rules: { ...this.overrides(), [ruleId]: value },
      });
    }
  }

  protected resetCurrentOverrides(): void {
    this.resetRules.emit();
    this.persistCurrentConfig({ extends: this.ruleset(), rules: {} });
  }

  protected exportProfile(): void {
    const profile = this.profiles().find((entry) => entry.id === this.selectedProfileId());
    const config = profile?.config ?? { extends: this.ruleset(), rules: this.overrides() };
    const blob = new Blob([JSON.stringify(config, null, 2)], { type: "application/json" });
    downloadBlob(blob, `${this.safeFileName(profile?.name ?? "vaultlint-profile")}.json`);
  }

  protected async importProfileFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const config = parseLintConfigJson(await file.text());
      const name = file.name.replace(/\.json$/i, "").trim() || "Imported profile";
      const profile = { id: this.newId(), name, config };
      this.profiles.update((profiles) => [...profiles, profile]);
      this.selectedProfileId.set(profile.id);
      this.renameProfileName.set(name);
      this.persistProfiles();
      this.profileImported.emit(config);
    } catch (err) {
      this.profileImportFailed.emit((err as Error).message);
    }
    input.value = "";
  }

  protected selectProfile(id: string | null | undefined): void {
    if (!id) return;
    const profile = this.profiles().find((entry) => entry.id === id);
    if (!profile) return;
    this.selectedProfileId.set(id);
    this.renameProfileName.set(profile.name);
    this.persistProfiles();
    this.profileImported.emit(profile.config);
  }

  protected saveAsNewProfile(): void {
    const name = this.newProfileName().trim();
    if (!name) return;
    const profile = {
      id: this.newId(),
      name,
      config: { extends: this.ruleset(), rules: this.overrides() },
    } satisfies NamedLintProfile;
    this.profiles.update((profiles) => [...profiles, profile]);
    this.selectedProfileId.set(profile.id);
    this.newProfileName.set("");
    this.renameProfileName.set(name);
    this.persistProfiles();
  }

  protected renameSelectedProfile(): void {
    const name = this.renameProfileName().trim();
    if (!name) return;
    this.profiles.update((profiles) =>
      profiles.map((profile) =>
        profile.id === this.selectedProfileId() ? { ...profile, name } : profile,
      ),
    );
    this.persistProfiles();
  }

  protected deleteSelectedProfile(): void {
    const profiles = this.profiles();
    if (profiles.length < 2) return;
    const remaining = profiles.filter((profile) => profile.id !== this.selectedProfileId());
    const selected = remaining[0];
    this.profiles.set(remaining);
    this.selectedProfileId.set(selected.id);
    this.renameProfileName.set(selected.name);
    this.persistProfiles();
    this.profileImported.emit(selected.config);
  }

  private persistCurrentConfig(config: VaultLintConfig): void {
    this.profiles.update((profiles) =>
      profiles.map((profile) =>
        profile.id === this.selectedProfileId() ? { ...profile, config } : profile,
      ),
    );
    this.persistProfiles();
  }

  private loadProfiles(): SavedLintProfiles {
    try {
      const raw = this.storage.getItem("vaultlint-named-lint-profiles");
      if (raw) {
        const saved = JSON.parse(raw) as Partial<SavedLintProfiles>;
        if (saved.version === 1 && Array.isArray(saved.profiles)) {
          const profiles = saved.profiles.flatMap((entry) => {
            if (!entry || typeof entry.id !== "string" || typeof entry.name !== "string") return [];
            // Lenient: a rule renamed since the profile was saved must not delete the profile.
            const config = sanitizeLintConfig(entry.config);
            return config ? [{ id: entry.id, name: entry.name, config }] : [];
          });
          if (profiles.length) {
            const selectedId = profiles.some((profile) => profile.id === saved.selectedId)
              ? saved.selectedId!
              : profiles[0].id;
            return { version: 1, selectedId, profiles };
          }
        }
      }
    } catch {}
    const id = "default-recommended";
    return {
      version: 1,
      selectedId: id,
      profiles: [{ id, name: "Recommended", config: { extends: "recommended", rules: {} } }],
    };
  }

  private persistProfiles(): void {
    this.storage.setItem(
      "vaultlint-named-lint-profiles",
      JSON.stringify({
        version: 1,
        selectedId: this.selectedProfileId(),
        profiles: this.profiles(),
      } satisfies SavedLintProfiles),
    );
  }

  private newId(): string {
    return (
      globalThis.crypto?.randomUUID?.() ??
      `profile-${Date.now()}-${Math.random().toString(36).slice(2)}`
    );
  }

  private safeFileName(name: string): string {
    return (
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "vaultlint-profile"
    );
  }
}
