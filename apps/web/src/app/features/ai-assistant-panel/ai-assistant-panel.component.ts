import { Component, computed, effect, input, output, signal } from "@angular/core";
import { NgIcon } from "@ng-icons/core";
import { HlmWarningBox } from "@r5industries/spartan-ui/components/warning-box";
import { HlmBadgeImports } from "@r5industries/spartan-ui/helm/badge";
import { HlmButtonImports } from "@r5industries/spartan-ui/helm/button";
import { HlmCardImports } from "@r5industries/spartan-ui/helm/card";
import { HlmInputImports } from "@r5industries/spartan-ui/helm/input";
import { HlmLabelImports } from "@r5industries/spartan-ui/helm/label";
import { HlmNativeSelectImports } from "@r5industries/spartan-ui/helm/native-select";
import { HlmProgressImports } from "@r5industries/spartan-ui/helm/progress";
import {
  AI_PROVIDER_REGISTRY,
  buildAiItemRefs,
  type AiHygieneFinding,
  type AiProviderConfig,
  type AiProviderId,
  type AiUriSuggestion,
  isNonLocalAiEndpoint,
} from "@vaultlint/ai";
import { getUriString, type VaultItem } from "@vaultlint/vault-schema";

import type { AiResolvedDuplicateGroup } from "../../core/vault.models";

@Component({
  selector: "app-ai-assistant-panel",
  imports: [
    NgIcon,
    HlmWarningBox,
    ...HlmProgressImports,
    ...HlmBadgeImports,
    ...HlmButtonImports,
    ...HlmCardImports,
    ...HlmInputImports,
    ...HlmLabelImports,
    ...HlmNativeSelectImports,
  ],
  styles: `
    .ai-surface {
      border-color: color-mix(in oklab, var(--border) 88%, transparent);
      box-shadow: 0 1px 2px color-mix(in oklab, var(--foreground) 4%, transparent);
    }
    .ai-task-card {
      transition:
        border-color 160ms ease,
        box-shadow 160ms ease,
        transform 120ms ease;
    }
    .ai-task-card:hover {
      border-color: color-mix(in oklab, var(--primary) 34%, var(--border));
      box-shadow: 0 4px 14px color-mix(in oklab, var(--foreground) 5%, transparent);
    }
    .ai-task-card:active {
      transform: translateY(0.5px);
    }
    .ai-icon-badge {
      display: inline-grid;
      flex: none;
      place-items: center;
      width: 2.125rem;
      height: 2.125rem;
      border-radius: 0.75rem;
      border: 1px solid color-mix(in oklab, var(--primary) 22%, transparent);
      background: color-mix(in oklab, var(--primary) 10%, transparent);
      color: var(--primary-readable, var(--primary));
    }
    .ai-icon-badge-neutral {
      border-color: color-mix(in oklab, var(--border) 90%, transparent);
      background: color-mix(in oklab, var(--muted) 55%, transparent);
      color: var(--foreground);
    }
    .ai-scope-chip {
      display: inline-flex;
      align-items: center;
      gap: 0.3rem;
      border-radius: 9999px;
      border: 1px solid color-mix(in oklab, var(--border) 85%, transparent);
      background: color-mix(in oklab, var(--background) 85%, transparent);
      padding: 0.125rem 0.5rem;
      font-size: 0.6875rem;
      font-weight: 500;
      line-height: 1.3;
      color: var(--muted-foreground);
      white-space: nowrap;
    }
    .ai-task-active {
      border-color: color-mix(in oklab, var(--primary) 55%, var(--border));
      box-shadow:
        0 0 0 1px color-mix(in oklab, var(--primary) 24%, transparent),
        0 6px 16px color-mix(in oklab, var(--primary) 9%, transparent);
    }
    .ai-result-card {
      border-color: color-mix(in oklab, var(--border) 84%, transparent);
      background: color-mix(in oklab, var(--muted) 16%, var(--card));
    }
    @container (min-width: 42rem) {
      .ai-task-expanded {
        grid-column: span 2 / span 2;
      }
    }
  `,
  template: `
    <div class="@container space-y-4">
      <section hlmCard size="sm" class="ai-surface overflow-hidden rounded-2xl p-0">
        <div hlmCardHeader class="bg-muted/25 border-border/70 space-y-3 border-b px-5 py-4">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="flex min-w-0 items-start gap-3">
              <span class="ai-icon-badge mt-0.5" aria-hidden="true">
                <ng-icon name="matSmartToyRound" class="size-4" />
              </span>
              <div class="min-w-0 space-y-1">
                <div class="flex flex-wrap items-center gap-2">
                  <h3 hlmCardTitle class="text-base leading-tight">AI Vault Assistant (Opt-In)</h3>
                  @if (isNonLocalEndpoint()) {
                    <span hlmBadge variant="warning" size="sm">
                      Cloud · Names &amp; hostnames only
                    </span>
                  } @else {
                    <span hlmBadge variant="success" size="sm">Local · Offline</span>
                  }
                </div>
                <p hlmCardDescription class="text-xs">
                  Opt-in. Nothing is sent until you run an action below.
                </p>
              </div>
            </div>
            <button
              hlmBtn
              type="button"
              variant="outline"
              size="sm"
              class="shrink-0"
              aria-keyshortcuts="Alt+A"
              (click)="openChat.emit()"
            >
              Open Chat Assistant (Alt+A)
            </button>
          </div>

          <div
            class="border-border/70 bg-card/70 overflow-hidden rounded-2xl border"
            aria-label="Privacy summary"
          >
            <div
              class="bg-muted/25 border-border/70 flex items-center justify-between gap-2 border-b px-3.5 py-2"
            >
              <span
                class="text-muted-foreground text-[0.6875rem] font-semibold tracking-wider uppercase"
              >
                Privacy Scope
              </span>
              <span class="ai-scope-chip">
                <ng-icon name="matLockRound" class="size-3" aria-hidden="true" />
                {{ isNonLocalEndpoint() ? "Names + hostnames only" : "On-device only" }}
              </span>
            </div>
            <div class="grid gap-2.5 p-3 text-xs @xl:grid-cols-2">
              <div class="border-success/30 bg-success/8 flex gap-2.5 rounded-xl border p-3">
                <span
                  class="bg-success/15 text-success-readable mt-0.5 inline-grid size-6 shrink-0 place-items-center rounded-lg"
                  aria-hidden="true"
                >
                  <ng-icon name="matCheckCircleRound" class="size-3.5" />
                </span>
                <div class="min-w-0 space-y-0.5">
                  <div class="text-success-readable font-semibold">Sent to the provider</div>
                  <p class="text-muted-foreground leading-relaxed">
                    Item names and hostnames only.
                  </p>
                </div>
              </div>
              <div class="border-border/80 bg-card/85 flex gap-2.5 rounded-xl border p-3">
                <span
                  class="bg-muted text-foreground mt-0.5 inline-grid size-6 shrink-0 place-items-center rounded-lg"
                  aria-hidden="true"
                >
                  <ng-icon name="matLockRound" class="size-3.5" />
                </span>
                <div class="min-w-0 space-y-0.5">
                  <div class="font-semibold">Never sent</div>
                  <p class="text-muted-foreground leading-relaxed">
                    Passwords, usernames, TOTP secrets, FIDO keys, notes, folder names, and item
                    IDs. API keys stay in memory only.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div hlmCardContent class="space-y-3 px-5 py-4">
          <div class="grid grid-cols-[repeat(auto-fit,minmax(min(100%,11.5rem),1fr))] gap-3">
            <div class="space-y-1.5">
              <label hlmLabel for="ai-tab-provider">Provider</label>
              <hlm-native-select
                class="w-full"
                selectId="ai-tab-provider"
                [value]="aiProvider()"
                (valueChange)="onProviderChange($event)"
              >
                @for (p of aiProviders; track p.id) {
                  <option hlmNativeSelectOption [value]="p.id">{{ p.displayName }}</option>
                }
              </hlm-native-select>
            </div>
            <div class="space-y-1.5">
              <label hlmLabel for="ai-tab-model">Model</label>
              <input
                hlmInput
                id="ai-tab-model"
                autocapitalize="none"
                autocorrect="off"
                spellcheck="false"
                [placeholder]="selectedProviderMeta().defaultModel"
                [value]="aiModel()"
                (input)="aiModel.set($any($event.target).value)"
              />
            </div>
            @if (selectedProviderMeta().requiresApiKey) {
              <div class="space-y-1.5">
                <label hlmLabel for="ai-tab-api-key">API Key (in-memory only)</label>
                <input
                  hlmInput
                  id="ai-tab-api-key"
                  type="password"
                  autocomplete="off"
                  autocapitalize="none"
                  autocorrect="off"
                  spellcheck="false"
                  aria-describedby="ai-tab-privacy-note"
                  placeholder="Enter provider API key"
                  [value]="aiApiKey()"
                  (input)="aiApiKey.set($any($event.target).value)"
                />
              </div>
            }
            <div class="space-y-1.5">
              <label hlmLabel for="ai-tab-base-url">Base URL (optional)</label>
              <input
                hlmInput
                id="ai-tab-base-url"
                type="url"
                inputmode="url"
                autocapitalize="none"
                autocorrect="off"
                spellcheck="false"
                [placeholder]="selectedProviderMeta().defaultBaseUrl"
                [value]="aiBaseUrl()"
                (input)="aiBaseUrl.set($any($event.target).value)"
              />
            </div>
          </div>

          <div id="ai-tab-privacy-note" class="pt-0.5">
            @if (isNonLocalEndpoint()) {
              <div hlmWarningBox color="warning" compact="true">
                <strong>Non-Local (Cloud) AI Disclaimer:</strong> Running actions with
                <strong>{{ selectedProviderMeta().displayName }}</strong> sends item names and
                hostnames over the network, subject to that provider's privacy terms. Secrets and
                item IDs stay in this browser. Select <strong>Ollama (Local)</strong> on
                <code>127.0.0.1</code> to keep requests offline.
              </div>
            } @else {
              <p class="text-muted-foreground text-xs leading-relaxed">
                Running locally at
                <code class="bg-muted/70 rounded px-1 py-0.5">{{
                  aiBaseUrl().trim() || selectedProviderMeta().defaultBaseUrl
                }}</code>. No vault metadata leaves your machine. All edits support Undo / Redo.
              </p>
            }
          </div>
        </div>
      </section>

      @if (aiRunning()) {
        <div
          class="border-primary/30 bg-primary/6 space-y-2 rounded-2xl border px-4 py-3"
          role="status"
          aria-live="polite"
        >
          <hlm-progress size="sm" aria-label="AI task running">
            <hlm-progress-indicator />
          </hlm-progress>
          <p class="text-muted-foreground text-xs">
            Waiting for
            <span class="text-foreground font-medium">{{ selectedProviderMeta().displayName }}</span
            >. Only names and hostnames are sent.
          </p>
        </div>
      }

      <div class="grid items-stretch gap-4 @2xl:grid-cols-2">
        <section
          hlmCard
          size="sm"
          class="ai-surface ai-task-card flex h-full flex-col overflow-hidden rounded-2xl p-0"
          [class.ai-task-active]="aiActiveTask() === 'organize' || aiActiveTask() === 'categorize'"
        >
          <div
            hlmCardHeader
            class="bg-muted/25 border-border/70 flex flex-row items-start gap-3 border-b px-5 py-4"
          >
            <span class="ai-icon-badge" aria-hidden="true">
              <ng-icon name="matTuneRound" class="size-4" />
            </span>
            <div class="min-w-0 flex-1 space-y-1">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex flex-wrap items-center gap-2">
                  <h4 hlmCardTitle class="text-sm font-semibold">
                    Folder Suggestions &amp; Name Cleanup
                  </h4>
                  @if (aiActiveTask() === "organize" || aiActiveTask() === "categorize") {
                    <span hlmBadge variant="default" size="sm">Running</span>
                  }
                </div>
                <span class="ai-scope-chip">Names + hostnames only</span>
              </div>
              <p hlmCardDescription class="text-xs leading-relaxed">
                Assign concise folders (reusing existing ones) and clean up messy imported item
                names like "Login - GitHub (2023)".
              </p>
            </div>
          </div>
          <div hlmCardContent class="flex flex-1 flex-col justify-end gap-3 px-5 py-4">
            <div class="flex flex-wrap gap-2">
              <button
                hlmBtn
                variant="default"
                size="sm"
                [disabled]="aiRunning()"
                [attr.aria-busy]="aiActiveTask() === 'organize'"
                (click)="organizeAi.emit(buildConfig())"
              >
                {{
                  aiActiveTask() === "organize" ? "Organizing..." : "Organize Folders & Clean Names"
                }}
              </button>
              <button
                hlmBtn
                variant="outline"
                size="sm"
                [disabled]="aiRunning()"
                [attr.aria-busy]="aiActiveTask() === 'categorize'"
                (click)="categorizeAi.emit(buildConfig())"
              >
                {{
                  aiActiveTask() === "categorize" ? "Categorizing..." : "Categorize Folders Only"
                }}
              </button>
            </div>
            @if (organizeSummary()) {
              <p
                class="border-success/30 bg-success/8 text-foreground rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed"
              >
                {{ organizeSummary() }}
              </p>
            }
          </div>
        </section>

        <section
          hlmCard
          size="sm"
          class="ai-surface ai-task-card flex h-full flex-col overflow-hidden rounded-2xl p-0"
          [class.ai-task-active]="aiActiveTask() === 'suggest-uris'"
          [class.ai-task-expanded]="uriSuggestions().length > 0"
        >
          <div
            hlmCardHeader
            class="bg-muted/25 border-border/70 flex flex-row items-start gap-3 border-b px-5 py-4"
          >
            <span class="ai-icon-badge" aria-hidden="true">
              <ng-icon name="matLinkRound" class="size-4" />
            </span>
            <div class="min-w-0 flex-1 space-y-1">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex flex-wrap items-center gap-2">
                  <h4 hlmCardTitle class="text-sm font-semibold">Missing URI Suggestions</h4>
                  @if (aiActiveTask() === "suggest-uris") {
                    <span hlmBadge variant="default" size="sm">Running</span>
                  } @else if (uriSuggestions().length > 0) {
                    <span hlmBadge variant="secondary" size="sm" class="tabular-nums">
                      {{ uriSuggestions().length }}
                    </span>
                  }
                </div>
                <span class="ai-scope-chip">Names + hostnames only</span>
              </div>
              <p hlmCardDescription class="text-xs leading-relaxed">
                Infer candidate HTTPS login URIs for missing URLs. Review each suggestion before
                applying it.
              </p>
            </div>
          </div>
          <div hlmCardContent class="flex flex-1 flex-col justify-between gap-3 px-5 py-4">
            <p class="text-muted-foreground text-xs leading-relaxed">
              Verify each domain on the service's official site before applying it; an incorrect
              login URI can expose credentials if autofill is used.
            </p>
            <div class="flex flex-wrap gap-2">
              <button
                hlmBtn
                variant="outline"
                size="sm"
                [disabled]="aiRunning()"
                [attr.aria-busy]="aiActiveTask() === 'suggest-uris'"
                (click)="suggestUrisAi.emit(buildConfig())"
              >
                {{ aiActiveTask() === "suggest-uris" ? "Scanning..." : "Suggest Missing URIs" }}
              </button>
              @if (uriSuggestions().length > 0) {
                <button hlmBtn variant="default" size="sm" (click)="applyAllUris.emit()">
                  Apply All ({{ uriSuggestions().length }})
                </button>
              }
            </div>

            @if (uriSuggestions().length > 0) {
              <div class="border-border/70 bg-background/70 overflow-hidden rounded-2xl border">
                <div
                  class="bg-muted/25 border-border/70 flex items-center justify-between border-b px-4 py-2 text-[0.6875rem] font-semibold tracking-wider uppercase"
                >
                  <span class="text-muted-foreground">Suggested URIs</span>
                  <span class="text-muted-foreground tabular-nums">{{
                    uriSuggestions().length
                  }}</span>
                </div>
                <ul class="divide-border/75 divide-y px-4" aria-label="Missing URI suggestions">
                  @for (s of uriSuggestions(); track s.itemId) {
                    <li class="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
                      <div class="min-w-0 flex-1 space-y-0.5">
                        <div class="font-semibold">{{ itemNameFor(s.itemId) }}</div>
                        <div class="text-primary-readable font-mono font-medium break-all">
                          {{ s.suggestedUri }}
                        </div>
                        <div class="text-muted-foreground leading-relaxed">{{ s.reason }}</div>
                      </div>
                      <button
                        hlmBtn
                        variant="outline"
                        size="sm"
                        class="shrink-0"
                        [attr.aria-label]="'Apply suggested URI for ' + itemNameFor(s.itemId)"
                        (click)="applyUri.emit(s)"
                      >
                        Apply
                      </button>
                    </li>
                  }
                </ul>
              </div>
            } @else if (completedTasks().has("suggest-uris") && !aiRunning()) {
              <p
                class="text-muted-foreground border-border/80 rounded-xl border border-dashed px-3.5 py-2.5 text-xs"
                role="status"
              >
                No missing URI suggestions found.
              </p>
            }
          </div>
        </section>

        <section
          hlmCard
          size="sm"
          class="ai-surface ai-task-card flex h-full flex-col overflow-hidden rounded-2xl p-0"
          [class.ai-task-active]="aiActiveTask() === 'duplicates'"
          [class.ai-task-expanded]="duplicateGroups().length > 0"
        >
          <div
            hlmCardHeader
            class="bg-muted/25 border-border/70 flex flex-row items-start gap-3 border-b px-5 py-4"
          >
            <span class="ai-icon-badge ai-icon-badge-neutral" aria-hidden="true">
              <ng-icon name="matCompareArrowsRound" class="size-4" />
            </span>
            <div class="min-w-0 flex-1 space-y-1">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex flex-wrap items-center gap-2">
                  <h4 hlmCardTitle class="text-sm font-semibold">Possible Duplicates</h4>
                  @if (aiActiveTask() === "duplicates") {
                    <span hlmBadge variant="default" size="sm">Running</span>
                  } @else if (duplicateGroups().length > 0) {
                    <span hlmBadge variant="secondary" size="sm" class="tabular-nums">
                      {{ duplicateGroups().length }}
                    </span>
                  }
                </div>
                <span class="ai-scope-chip">Names + hostnames only</span>
              </div>
              <p hlmCardDescription class="text-xs leading-relaxed">
                Find entries that may refer to the same service, even when their names differ.
                Review each group before merging.
              </p>
            </div>
          </div>
          <div hlmCardContent class="flex flex-1 flex-col justify-between gap-3 px-5 py-4">
            <div class="flex flex-wrap gap-2">
              <button
                hlmBtn
                variant="outline"
                size="sm"
                class="shrink-0"
                [disabled]="aiRunning()"
                [attr.aria-busy]="aiActiveTask() === 'duplicates'"
                (click)="detectDuplicatesAi.emit(buildConfig())"
              >
                {{ aiActiveTask() === "duplicates" ? "Checking..." : "Find Possible Duplicates" }}
              </button>
            </div>
            @if (duplicateGroups().length > 0) {
              <div class="border-border/70 bg-background/60 overflow-hidden rounded-2xl border">
                <div
                  class="bg-muted/25 border-border/70 flex items-center justify-between border-b px-4 py-2 text-[0.6875rem] font-semibold tracking-wider uppercase"
                >
                  <span class="text-muted-foreground">Candidate Duplicate Groups</span>
                  <span class="text-muted-foreground tabular-nums">{{
                    duplicateGroups().length
                  }}</span>
                </div>
                <div class="space-y-3 p-4">
                  @for (
                    resolved of duplicateGroups();
                    track resolved.group.groupKey ?? resolved.group.key
                  ) {
                    <div class="ai-result-card space-y-2.5 rounded-xl border p-4">
                      <div class="flex flex-wrap items-center justify-between gap-2">
                        <div class="flex flex-wrap items-center gap-2">
                          <span class="text-sm font-semibold">{{ resolved.group.name }}</span>
                          <span
                            hlmBadge
                            [variant]="confidenceVariant(resolved.confidence)"
                            size="sm"
                          >
                            {{ resolved.confidence }} confidence
                          </span>
                          <span hlmBadge variant="secondary" size="sm" class="tabular-nums">
                            {{ resolved.group.items.length }} items
                          </span>
                          @if (resolved.group.conflicts.hasDifferentUsernames) {
                            <span hlmBadge variant="destructive" size="sm"
                              >Different usernames</span
                            >
                          }
                          @if (resolved.group.conflicts.hasDifferentPasswords) {
                            <span hlmBadge variant="destructive" size="sm"
                              >Different passwords</span
                            >
                          }
                          @if (resolved.group.conflicts.hasDifferentSubdomains) {
                            <span hlmBadge variant="secondary" size="sm">Different subdomains</span>
                          }
                        </div>
                        <button
                          hlmBtn
                          variant="outline"
                          size="sm"
                          (click)="mergeDuplicate.emit(resolved)"
                        >
                          Merge Group
                        </button>
                      </div>
                      <p class="text-muted-foreground text-xs leading-relaxed">
                        {{ resolved.reason }}
                      </p>
                      @if (
                        resolved.group.conflicts.hasDifferentUsernames ||
                        resolved.group.conflicts.hasDifferentPasswords
                      ) {
                        <div hlmWarningBox color="warning" compact="true">
                          Review before merging: entries have differing credentials.
                        </div>
                      }
                      <div class="grid gap-2 @lg:grid-cols-2">
                        @for (entry of resolved.group.items; track entry.index) {
                          <div
                            class="border-border/75 bg-card min-w-0 space-y-0.5 rounded-lg border p-3 text-xs"
                          >
                            <div class="font-semibold">{{ entry.item.name || "(unnamed)" }}</div>
                            <div class="text-muted-foreground break-all">
                              {{ entry.item.login?.username || "(no username)" }} ·
                              {{ formatUris(entry.item.login?.uris) }}
                            </div>
                          </div>
                        }
                      </div>
                    </div>
                  }
                </div>
              </div>
            } @else if (completedTasks().has("duplicates") && !aiRunning()) {
              <p
                class="text-muted-foreground border-border/80 rounded-xl border border-dashed px-3.5 py-2.5 text-xs"
                role="status"
              >
                No possible duplicate groups found.
              </p>
            }
          </div>
        </section>

        <section
          hlmCard
          size="sm"
          class="ai-surface ai-task-card flex h-full flex-col overflow-hidden rounded-2xl p-0"
          [class.ai-task-active]="aiActiveTask() === 'hygiene'"
          [class.ai-task-expanded]="hygieneFindings().length > 0"
        >
          <div
            hlmCardHeader
            class="bg-muted/25 border-border/70 flex flex-row items-start gap-3 border-b px-5 py-4"
          >
            <span class="ai-icon-badge ai-icon-badge-neutral" aria-hidden="true">
              <ng-icon name="matFactCheckRound" class="size-4" />
            </span>
            <div class="min-w-0 flex-1 space-y-1">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex flex-wrap items-center gap-2">
                  <h4 hlmCardTitle class="text-sm font-semibold">AI Review Suggestions</h4>
                  @if (aiActiveTask() === "hygiene") {
                    <span hlmBadge variant="default" size="sm">Running</span>
                  } @else if (hygieneFindings().length > 0) {
                    <span hlmBadge variant="secondary" size="sm" class="tabular-nums">
                      {{ hygieneFindings().length }}
                    </span>
                  }
                </div>
                <span class="ai-scope-chip">Names + hostnames only</span>
              </div>
              <p hlmCardDescription class="text-xs leading-relaxed">
                Find naming, folder, and domain patterns to review.
              </p>
            </div>
          </div>
          <div hlmCardContent class="flex flex-1 flex-col justify-between gap-3 px-5 py-4">
            <p class="text-muted-foreground text-xs leading-relaxed">
              AI output can be inaccurate. Review suggestions before acting; current service status
              and security claims are not verified.
            </p>
            <div class="flex flex-wrap gap-2">
              <button
                hlmBtn
                variant="outline"
                size="sm"
                class="shrink-0"
                [disabled]="aiRunning()"
                [attr.aria-busy]="aiActiveTask() === 'hygiene'"
                (click)="analyzeHygieneAi.emit(buildConfig())"
              >
                {{ aiActiveTask() === "hygiene" ? "Checking..." : "Review Vault Patterns" }}
              </button>
            </div>
            @if (hygieneFindings().length === 0 && aiActiveTask() !== "hygiene") {
              <p
                class="text-muted-foreground border-border/80 rounded-xl border border-dashed px-3.5 py-2.5 text-xs"
                role="status"
              >
                {{
                  completedTasks().has("hygiene")
                    ? "Review complete: no naming, folder, or domain issues found."
                    : "No review has run yet. Choose Review Vault Patterns to get suggestions."
                }}
              </p>
            }
            @if (hygieneFindings().length > 0) {
              <div class="border-border/70 bg-background/60 overflow-hidden rounded-2xl border">
                <div
                  class="bg-muted/25 border-border/70 flex items-center justify-between border-b px-4 py-2 text-[0.6875rem] font-semibold tracking-wider uppercase"
                >
                  <span class="text-muted-foreground">Review Findings</span>
                  <span class="text-muted-foreground tabular-nums">{{
                    hygieneFindings().length
                  }}</span>
                </div>
                <div class="space-y-2.5 p-4">
                  @for (finding of hygieneFindings(); track $index) {
                    <div class="ai-result-card space-y-2 rounded-xl border p-4 text-xs">
                      <div class="flex flex-wrap items-center gap-2">
                        <span hlmBadge [variant]="severityVariant(finding.severity)" size="sm">
                          {{ finding.severity }}
                        </span>
                        <span hlmBadge variant="secondary" size="sm">{{ finding.category }}</span>
                        <span class="text-sm font-semibold">{{ finding.title }}</span>
                        @if (finding.itemIds.length > 0) {
                          <span class="text-muted-foreground tabular-nums">
                            ({{ finding.itemIds.length }}
                            {{ finding.itemIds.length === 1 ? "item" : "items" }})
                          </span>
                        }
                      </div>
                      <p class="text-muted-foreground leading-relaxed">{{ finding.description }}</p>
                      <p
                        class="border-border/70 bg-card/80 rounded-lg border px-3 py-2 leading-relaxed font-medium"
                      >
                        Recommendation: {{ finding.recommendation }}
                      </p>
                    </div>
                  }
                </div>
              </div>
            }
          </div>
        </section>
      </div>
    </div>
  `,
})
export class AiAssistantPanelComponent {
  protected readonly aiProviders = Object.values(AI_PROVIDER_REGISTRY);

  readonly aiRunning = input(false);
  readonly aiActiveTask = input<string | null>(null);
  readonly organizeSummary = input<string | null>(null);
  readonly duplicateGroups = input<AiResolvedDuplicateGroup[]>([]);
  readonly uriSuggestions = input<AiUriSuggestion[]>([]);
  readonly vaultItems = input<VaultItem[]>([]);
  readonly hygieneFindings = input<AiHygieneFinding[]>([]);

  /** Local item references (unique ID, else `index:<position>`) mapped to display names. */
  private readonly nameByRef = computed(() => {
    const items = this.vaultItems();
    const refs = buildAiItemRefs({ items: [...items] });
    return new Map(refs.map((ref, index) => [ref, items[index]?.name?.trim() ?? ""] as const));
  });

  protected itemNameFor(itemId: string): string {
    return this.nameByRef().get(itemId) || itemId;
  }

  readonly categorizeAi = output<AiProviderConfig>();
  readonly organizeAi = output<AiProviderConfig>();
  readonly detectDuplicatesAi = output<AiProviderConfig>();
  readonly mergeDuplicate = output<AiResolvedDuplicateGroup>();
  readonly suggestUrisAi = output<AiProviderConfig>();
  readonly applyUri = output<AiUriSuggestion>();
  readonly applyAllUris = output<void>();
  readonly analyzeHygieneAi = output<AiProviderConfig>();
  readonly openChat = output<void>();

  protected readonly aiProvider = signal<AiProviderId>("openai");
  protected readonly aiModel = signal("");
  protected readonly aiApiKey = signal("");
  protected readonly aiBaseUrl = signal("");
  protected readonly completedTasks = signal<Set<string>>(new Set());
  private activeTaskSnapshot: string | null = null;

  constructor() {
    effect(() => {
      const running = this.aiRunning();
      const task = this.aiActiveTask();
      if (running && task) {
        this.activeTaskSnapshot = task;
      } else if (!running && this.activeTaskSnapshot) {
        const finished = this.activeTaskSnapshot;
        this.activeTaskSnapshot = null;
        this.completedTasks.update((prev) => new Set([...prev, finished]));
      }
    });
  }
  protected readonly selectedProviderMeta = computed(() => AI_PROVIDER_REGISTRY[this.aiProvider()]);
  protected readonly isNonLocalEndpoint = computed(() =>
    isNonLocalAiEndpoint(this.aiProvider(), this.aiBaseUrl()),
  );

  protected onProviderChange(value: string | null | undefined): void {
    if (value && Object.hasOwn(AI_PROVIDER_REGISTRY, value)) {
      if (value !== this.aiProvider()) this.aiApiKey.set("");
      this.aiProvider.set(value as AiProviderId);
      this.aiModel.set("");
      this.aiBaseUrl.set("");
    }
  }

  protected buildConfig(): AiProviderConfig {
    return {
      provider: this.aiProvider(),
      model: this.aiModel().trim() || undefined,
      apiKey: this.aiApiKey().trim() || undefined,
      baseUrl: this.aiBaseUrl().trim() || undefined,
    };
  }

  protected confidenceVariant(
    confidence: string,
  ): "default" | "secondary" | "destructive" | "warning" {
    if (confidence === "high") return "default";
    if (confidence === "low") return "warning";
    return "secondary";
  }

  protected severityVariant(severity: string): "default" | "secondary" | "destructive" | "warning" {
    if (severity === "high") return "destructive";
    if (severity === "medium") return "warning";
    return "secondary";
  }

  protected formatUris(uris: unknown): string {
    if (!Array.isArray(uris) || uris.length === 0) return "No URIs";
    return (
      uris
        .map((u) => getUriString(u))
        .filter(Boolean)
        .join(", ") || "No URIs"
    );
  }
}
