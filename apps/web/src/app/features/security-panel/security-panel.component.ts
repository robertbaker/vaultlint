import { Component, computed, input, model, output, signal } from "@angular/core";
import { NgIcon } from "@ng-icons/core";
import { HlmBadgeImports } from "@r5industries/spartan-ui/helm/badge";
import { HlmButtonImports } from "@r5industries/spartan-ui/helm/button";
import { HlmCardImports } from "@r5industries/spartan-ui/helm/card";
import { HlmLabelImports } from "@r5industries/spartan-ui/helm/label";
import { HlmNativeSelectImports } from "@r5industries/spartan-ui/helm/native-select";
import { HlmProgressImports } from "@r5industries/spartan-ui/helm/progress";

import type {
  InvalidUriInfo,
  ReusedPasswordGroup,
  VaultChartBreakdown,
  WeakItemInfo,
  WebDeadLinkFinding,
  WebMobileUriFinding,
  WebRedirectFinding,
} from "../../core/vault.models";

@Component({
  selector: "app-security-panel",
  imports: [
    NgIcon,
    ...HlmBadgeImports,
    ...HlmButtonImports,
    ...HlmCardImports,
    ...HlmLabelImports,
    ...HlmNativeSelectImports,
    ...HlmProgressImports,
  ],
  styles: `
    .vl-sec-summary {
      background: linear-gradient(
        135deg,
        color-mix(in oklab, var(--_tone, var(--success)) 8%, var(--card)) 0%,
        var(--card) 58%
      );
    }
    .vl-sec-tone-danger {
      --_tone: var(--destructive);
    }
    .vl-sec-tone-warning {
      --_tone: var(--warning);
    }
    .vl-sec-tone-success {
      --_tone: var(--success);
    }
    .vl-health-ring {
      --_pct: 0%;
      --_ring-color: var(--success);
      position: relative;
      display: grid;
      place-items: center;
      width: 3.5rem;
      height: 3.5rem;
      flex-shrink: 0;
      border-radius: 9999px;
      background: conic-gradient(
        var(--_ring-color) var(--_pct),
        color-mix(in oklab, var(--muted) 90%, var(--border)) 0
      );
      padding: 4px;
    }
    .vl-health-ring-inner {
      display: flex;
      width: 100%;
      height: 100%;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      border-radius: 9999px;
      background: var(--card);
    }
    .vl-ring-success {
      --_ring-color: var(--success);
    }
    .vl-ring-warning {
      --_ring-color: var(--warning);
    }
    .vl-ring-danger {
      --_ring-color: var(--destructive);
    }
  `,
  template: `
    <div class="@container space-y-5">
      <p class="sr-only" role="status" aria-live="polite">
        @if (checkingHibp()) {
          Checking breaches.
        }
        @if (checkingLinks()) {
          Checking links.
        }
        @if (checkingMobileUris()) {
          Checking mobile app URIs.
        }
      </p>
      <!-- Summary header -->
      <section
        hlmCard
        size="sm"
        aria-label="Security summary"
        [class]="
          'vl-sec-summary border-border/80 overflow-hidden rounded-2xl border border-l-[3px] shadow-xs ring-0 ' +
          (issueTotal() === 0
            ? 'vl-sec-tone-success border-l-success'
            : weakItems().length > 0
              ? 'vl-sec-tone-danger border-l-destructive'
              : 'vl-sec-tone-warning border-l-warning')
        "
      >
        <div hlmCardContent class="space-y-4 py-4">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="flex min-w-0 items-center gap-3.5">
              <div
                class="vl-health-ring"
                [class]="
                  healthScore() >= 80
                    ? 'vl-ring-success text-success-readable'
                    : healthScore() >= 50
                      ? 'vl-ring-warning text-warning-readable'
                      : 'vl-ring-danger text-destructive-readable'
                "
                [style.--_pct]="healthScore() + '%'"
                [attr.aria-label]="'Password health ' + healthScore() + ' percent'"
              >
                <div class="vl-health-ring-inner tabular-nums">
                  <span class="text-sm leading-none font-bold">{{ healthScore() }}</span>
                  <span class="text-[0.625rem] leading-tight font-medium opacity-80">%</span>
                </div>
              </div>
              <div class="min-w-0 space-y-0.5">
                <h3 class="text-base leading-tight font-semibold text-balance">
                  {{
                    issueTotal() === 0
                      ? "No security issues found"
                      : issueTotal() +
                        (issueTotal() === 1 ? " issue to review" : " issues to review")
                  }}
                </h3>
                <p class="text-muted-foreground text-xs leading-relaxed text-pretty">
                  Checked locally. Network checks below only run when you start them.
                </p>
              </div>
            </div>
          </div>
          <div
            class="grid grid-cols-2 gap-2.5 @lg:grid-cols-4"
            role="group"
            aria-label="Jump to findings"
          >
            @for (tile of summaryTiles(); track tile.id) {
              <button
                type="button"
                class="focus-visible:ring-ring/50 flex min-h-13 items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left transition-all outline-none focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-55"
                [class]="
                  findingFilter() === tile.id
                    ? tile.activeClass + ' shadow-xs ring-1 ring-inset'
                    : tile.count > 0
                      ? tile.alertClass
                      : 'border-border/80 bg-background/75 hover:border-border hover:bg-background'
                "
                [attr.aria-pressed]="findingFilter() === tile.id"
                [disabled]="tile.id === 'network' && tile.count === 0"
                (click)="findingFilter.set(tile.id)"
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

      <!-- Top Overview: Password Health + Item Breakdown -->
      <div class="grid gap-4 @2xl:grid-cols-2">
        <section
          hlmCard
          size="sm"
          class="border-border/80 bg-card flex flex-col justify-between overflow-hidden rounded-2xl border shadow-xs ring-0"
        >
          <div
            hlmCardHeader
            class="border-border/70 bg-muted/25 flex flex-row items-start justify-between gap-2.5 border-b pb-3"
          >
            <div class="space-y-0.5">
              <h3 hlmCardTitle class="text-sm text-balance">Password Health &amp; Generator</h3>
              <p hlmCardDescription class="text-xs text-pretty">
                @if (chartBreakdown(); as chart) {
                  Local breakdown across {{ chart.totalItems }} vault
                  {{ chart.totalItems === 1 ? "item" : "items" }}.
                } @else {
                  Local password strength summary.
                }
              </p>
            </div>
            <span
              hlmBadge
              [variant]="
                healthScore() >= 80 ? 'success' : healthScore() >= 50 ? 'warning' : 'destructive'
              "
              size="sm"
              class="shrink-0 tabular-nums"
            >
              {{ healthScore() }}% Health
            </span>
          </div>

          <div hlmCardContent class="space-y-4 pt-4">
            <div class="flex items-center gap-4">
              @if (chartBreakdown(); as chart) {
                <div class="min-w-0 flex-1 space-y-3">
                  @let denom = barDenom(chart);
                  <div
                    class="bg-muted/80 ring-border/50 flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full p-0.5 ring-1 ring-inset"
                    role="img"
                    [attr.aria-label]="
                      'Password strength: ' +
                      chart.strongCount +
                      ' strong, ' +
                      chart.weakCount +
                      ' weak, ' +
                      chart.reusedCount +
                      ' reused'
                    "
                  >
                    @if (chart.strongCount > 0) {
                      <div
                        class="bg-success h-full rounded-full transition-all duration-300"
                        [style.width.%]="pct(chart.strongCount, denom)"
                        title="Strong"
                      ></div>
                    }
                    @if (chart.weakCount > 0) {
                      <div
                        class="bg-destructive h-full rounded-full transition-all duration-300"
                        [style.width.%]="pct(chart.weakCount, denom)"
                        title="Weak"
                      ></div>
                    }
                    @if (chart.reusedCount > 0) {
                      <div
                        class="bg-warning h-full rounded-full transition-all duration-300"
                        [style.width.%]="pct(chart.reusedCount, denom)"
                        title="Reused"
                      ></div>
                    }
                  </div>
                  <div class="grid grid-cols-2 gap-2 text-xs tabular-nums">
                    <div
                      class="border-border/60 bg-muted/20 flex items-center justify-between rounded-lg border px-2.5 py-1.5"
                    >
                      <span class="flex items-center gap-1.5">
                        <span class="bg-success inline-block size-2 rounded-full"></span>
                        Strong
                      </span>
                      <span class="font-semibold">{{ chart.strongCount }}</span>
                    </div>
                    <div
                      class="border-border/60 bg-muted/20 flex items-center justify-between rounded-lg border px-2.5 py-1.5"
                    >
                      <span class="flex items-center gap-1.5">
                        <span class="bg-destructive inline-block size-2 rounded-full"></span>
                        Weak
                      </span>
                      <span class="font-semibold">{{ chart.weakCount }}</span>
                    </div>
                    <div
                      class="border-border/60 bg-muted/20 flex items-center justify-between rounded-lg border px-2.5 py-1.5"
                    >
                      <span class="flex items-center gap-1.5">
                        <span class="bg-warning inline-block size-2 rounded-full"></span>
                        Reused
                      </span>
                      <span class="font-semibold">{{ chart.reusedCount }}</span>
                    </div>
                    <div
                      class="border-border/60 bg-muted/20 flex items-center justify-between rounded-lg border px-2.5 py-1.5"
                    >
                      <span class="flex items-center gap-1.5">
                        <span
                          class="bg-muted-foreground/45 inline-block size-2 rounded-full"
                        ></span>
                        No Password
                      </span>
                      <span class="font-semibold">{{ chart.noPasswordCount }}</span>
                    </div>
                  </div>
                </div>
              }
            </div>

            <div
              class="border-border/75 bg-muted/30 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border p-3"
            >
              <div class="flex items-center gap-2">
                <label
                  hlmLabel
                  for="security-pw-length"
                  class="text-muted-foreground text-xs font-medium"
                >
                  Length
                </label>
                <hlm-native-select
                  size="sm"
                  selectId="security-pw-length"
                  [value]="String(passwordLength())"
                  (valueChange)="onLengthChange($event)"
                  aria-label="Generated password length"
                >
                  <option hlmNativeSelectOption value="16">16 chars</option>
                  <option hlmNativeSelectOption value="20">20 chars</option>
                  <option hlmNativeSelectOption value="24">24 chars</option>
                  <option hlmNativeSelectOption value="32">32 chars</option>
                </hlm-native-select>
              </div>
              <button
                hlmBtn
                type="button"
                variant="default"
                size="sm"
                [disabled]="weakItems().length === 0"
                (click)="regenerateAll.emit()"
              >
                <ng-icon name="matRefreshRound" class="size-4" aria-hidden="true" />
                Regenerate All Weak
              </button>
            </div>
          </div>
        </section>

        @if (chartBreakdown(); as chart) {
          <section
            hlmCard
            size="sm"
            class="border-border/80 bg-card overflow-hidden rounded-2xl border shadow-xs ring-0"
          >
            <div hlmCardHeader class="border-border/70 bg-muted/25 space-y-0.5 border-b pb-3">
              <h3 hlmCardTitle class="text-sm text-balance">Vault Item Categories</h3>
              <p hlmCardDescription class="text-xs text-pretty">
                Logins, mobile apps, cards, notes, and identities.
              </p>
            </div>
            <div hlmCardContent class="space-y-3 pt-4 text-xs">
              @for (bar of typeBars(); track bar.label) {
                <div class="space-y-1.5">
                  <div class="flex items-center justify-between">
                    <span class="font-medium">{{ bar.label }}</span>
                    <span class="text-muted-foreground font-medium tabular-nums">
                      {{ bar.count }}
                      @if (chart.totalItems > 0) {
                        <span>· {{ pct(bar.count, chart.totalItems) }}%</span>
                      }
                    </span>
                  </div>
                  <div class="bg-muted/80 h-2 w-full overflow-hidden rounded-full">
                    <div
                      class="bg-primary h-full rounded-full transition-[width] duration-300"
                      [style.width.%]="pct(bar.count, chart.totalItems)"
                    ></div>
                  </div>
                </div>
              }
            </div>
          </section>
        }
      </div>

      <!-- Opt-In Network Checks -->
      <section
        hlmCard
        size="sm"
        class="border-border/80 bg-muted/15 overflow-hidden rounded-2xl border border-dashed shadow-none ring-0"
      >
        <div hlmCardHeader class="border-border/60 space-y-0.5 border-b pb-3">
          <div class="flex flex-wrap items-center gap-2">
            <h3 hlmCardTitle class="text-sm text-balance">Opt-In Network Checks</h3>
            <span hlmBadge variant="outline" size="sm" class="bg-background/80">
              Opt-in · Network
            </span>
          </div>
          <p hlmCardDescription class="text-xs text-pretty">
            Nothing runs automatically. Each external lookup runs only when you start it.
          </p>
        </div>
        <div hlmCardContent class="grid gap-3 pt-3.5 @3xl:grid-cols-3">
          <div
            class="border-border/75 bg-card/90 hover:border-border flex flex-col justify-between gap-3.5 rounded-2xl border p-4 shadow-xs transition-colors"
          >
            <div class="space-y-2">
              <div class="flex items-center justify-between gap-2">
                <div class="flex min-w-0 items-center gap-2 text-xs font-semibold">
                  <span
                    class="bg-primary/10 ring-primary/20 flex size-8 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset"
                  >
                    <ng-icon
                      name="matSecurityRound"
                      class="text-primary size-4"
                      aria-hidden="true"
                    />
                  </span>
                  <span class="truncate">Breach check (HIBP)</span>
                </div>
                <span
                  hlmBadge
                  variant="outline"
                  size="sm"
                  class="bg-muted/40 shrink-0 text-[0.6875rem]"
                >
                  Opt-in · Network
                </span>
              </div>
              <p class="text-muted-foreground text-xs leading-relaxed text-pretty">
                Sends only the 5-character SHA-1 prefix (k-anonymity) to api.pwnedpasswords.com;
                passwords stay local.
              </p>
            </div>
            <div class="space-y-2">
              <button
                hlmBtn
                type="button"
                variant="outline"
                size="sm"
                class="w-full"
                [disabled]="checkingHibp()"
                [attr.aria-busy]="checkingHibp()"
                (click)="checkHibp.emit()"
              >
                <ng-icon name="matSecurityRound" class="size-4" aria-hidden="true" />
                {{ checkingHibp() ? "Checking HIBP..." : "Check Breaches (HIBP)" }}
              </button>
              @if (checkingHibp()) {
                <hlm-progress size="sm" aria-label="HIBP breach check in progress">
                  <hlm-progress-indicator />
                </hlm-progress>
              }
            </div>
          </div>

          <div
            class="border-border/75 bg-card/90 hover:border-border flex flex-col justify-between gap-3.5 rounded-2xl border p-4 shadow-xs transition-colors"
          >
            <div class="space-y-2">
              <div class="flex items-center justify-between gap-2">
                <div class="flex min-w-0 items-center gap-2 text-xs font-semibold">
                  <span
                    class="bg-primary/10 ring-primary/20 flex size-8 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset"
                  >
                    <ng-icon name="matLinkRound" class="text-primary size-4" aria-hidden="true" />
                  </span>
                  <span class="truncate">Redirects &amp; dead links</span>
                </div>
                <span
                  hlmBadge
                  variant="outline"
                  size="sm"
                  class="bg-muted/40 shrink-0 text-[0.6875rem]"
                >
                  Opt-in · Network
                </span>
              </div>
              <p class="text-muted-foreground text-xs leading-relaxed text-pretty">
                Contacts each saved HTTPS site directly from your browser to see whether it
                redirects or fails. Site operators will see the request.
              </p>
            </div>
            <div class="space-y-2">
              <button
                hlmBtn
                type="button"
                variant="outline"
                size="sm"
                class="w-full"
                [disabled]="checkingLinks()"
                [attr.aria-busy]="checkingLinks()"
                (click)="checkLinks.emit()"
              >
                <ng-icon name="matLinkRound" class="size-4" aria-hidden="true" />
                {{ checkingLinks() ? "Checking Links..." : "Check Redirects / Dead Links" }}
              </button>
              @if (checkingLinks()) {
                <hlm-progress size="sm" aria-label="Redirect and dead link check in progress">
                  <hlm-progress-indicator />
                </hlm-progress>
              }
            </div>
          </div>

          <div
            class="border-border/75 bg-card/90 hover:border-border flex flex-col justify-between gap-3.5 rounded-2xl border p-4 shadow-xs transition-colors"
          >
            <div class="space-y-2">
              <div class="flex items-center justify-between gap-2">
                <div class="flex min-w-0 items-center gap-2 text-xs font-semibold">
                  <span
                    class="bg-primary/10 ring-primary/20 flex size-8 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset"
                  >
                    <ng-icon
                      name="matDevicesRound"
                      class="text-primary size-4"
                      aria-hidden="true"
                    />
                  </span>
                  <span class="truncate">Mobile app URIs</span>
                </div>
                <span
                  hlmBadge
                  variant="outline"
                  size="sm"
                  class="bg-muted/40 shrink-0 text-[0.6875rem]"
                >
                  Opt-in · Network
                </span>
              </div>
              <p class="text-muted-foreground text-xs leading-relaxed text-pretty">
                Validates <code>androidapp://</code> &amp; <code>iosapp://</code> IDs and suggests
                official app links. Looks up app IDs on the Apple App Store and Google Play.
              </p>
            </div>
            <div class="space-y-2">
              <button
                hlmBtn
                type="button"
                variant="outline"
                size="sm"
                class="w-full"
                [disabled]="checkingMobileUris()"
                [attr.aria-busy]="checkingMobileUris()"
                (click)="checkMobileUris.emit()"
              >
                <ng-icon name="matDevicesRound" class="size-4" aria-hidden="true" />
                {{ checkingMobileUris() ? "Checking Apps..." : "Validate Mobile App URIs" }}
              </button>
              @if (checkingMobileUris()) {
                <hlm-progress size="sm" aria-label="Mobile app URI validation in progress">
                  <hlm-progress-indicator />
                </hlm-progress>
              }
            </div>
          </div>
        </div>
      </section>

      <!-- Findings Filter Strip -->
      <div class="scroll-fade-x flex max-w-full flex-nowrap items-center gap-2 py-0.5">
        <button
          hlmBtn
          type="button"
          size="xs"
          class="touch-target shrink-0 tabular-nums"
          [variant]="findingFilter() === 'all' ? 'default' : 'outline'"
          [attr.aria-pressed]="findingFilter() === 'all'"
          (click)="findingFilter.set('all')"
        >
          All
        </button>
        <button
          hlmBtn
          type="button"
          size="xs"
          class="touch-target shrink-0 tabular-nums"
          [variant]="findingFilter() === 'weak' ? 'default' : 'outline'"
          [attr.aria-pressed]="findingFilter() === 'weak'"
          (click)="findingFilter.set('weak')"
        >
          Weak ({{ weakItems().length }})
        </button>
        <button
          hlmBtn
          type="button"
          size="xs"
          class="touch-target shrink-0 tabular-nums"
          [variant]="findingFilter() === 'reused' ? 'default' : 'outline'"
          [attr.aria-pressed]="findingFilter() === 'reused'"
          (click)="findingFilter.set('reused')"
        >
          Reused ({{ reusedGroups().length }})
        </button>
        <button
          hlmBtn
          type="button"
          size="xs"
          class="touch-target shrink-0 tabular-nums"
          [variant]="findingFilter() === 'uris' ? 'default' : 'outline'"
          [attr.aria-pressed]="findingFilter() === 'uris'"
          (click)="findingFilter.set('uris')"
        >
          Invalid URIs ({{ invalidUriItems().length }})
        </button>
        @if (networkFindingsCount() > 0) {
          <button
            hlmBtn
            type="button"
            size="xs"
            class="touch-target shrink-0 tabular-nums"
            [variant]="findingFilter() === 'network' ? 'default' : 'outline'"
            [attr.aria-pressed]="findingFilter() === 'network'"
            (click)="findingFilter.set('network')"
          >
            Links &amp; Apps ({{ networkFindingsCount() }})
          </button>
        }
      </div>

      <!-- Weak Passwords -->
      @if (findingFilter() === "all" || findingFilter() === "weak") {
        <section
          hlmCard
          size="sm"
          [class]="
            'border-border/80 bg-card overflow-hidden rounded-2xl border border-l-[3px] shadow-xs ring-0 ' +
            (weakItems().length > 0 ? 'border-l-destructive' : 'border-l-success')
          "
        >
          <div hlmCardHeader class="border-border/70 bg-muted/25 space-y-0.5 border-b pb-3">
            <h3 hlmCardTitle class="text-sm text-balance tabular-nums">
              Weak Passwords ({{ weakItems().length }})
            </h3>
            <p hlmCardDescription class="text-xs text-pretty">
              Passwords shorter than 12 characters or missing numbers and symbols.
            </p>
          </div>
          <div hlmCardContent [class]="weakItems().length > 0 ? 'p-0' : 'pt-3.5'">
            @if (weakItems().length === 0) {
              <p class="text-muted-foreground flex items-center gap-2 text-sm">
                <ng-icon
                  name="matCheckCircleRound"
                  class="text-success-readable size-4 shrink-0"
                  aria-hidden="true"
                />
                All passwords meet strength requirements (12+ chars, digits, special characters).
              </p>
            } @else {
              <div class="divide-border/65 divide-y">
                @for (weak of weakItems(); track weak.index) {
                  <div
                    class="content-auto hover:bg-muted/35 flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors"
                  >
                    <div class="min-w-0 flex-1 space-y-1">
                      <div class="min-w-0 text-sm font-medium wrap-anywhere">
                        {{ weak.item.name || "Unnamed" }}
                        <span class="text-muted-foreground font-normal wrap-anywhere">
                          ({{ weak.item.login?.username || "no username" }})
                        </span>
                      </div>
                      <div class="flex flex-wrap items-center gap-1.5 text-xs">
                        <span class="text-muted-foreground">Issues:</span>
                        @for (reason of weak.reasons; track reason) {
                          <span hlmBadge variant="destructive" size="sm">{{ reason }}</span>
                        }
                      </div>
                    </div>
                    <div class="flex shrink-0 flex-wrap items-center gap-2">
                      <button
                        hlmBtn
                        type="button"
                        variant="outline"
                        size="sm"
                        class="min-h-9"
                        [attr.aria-label]="
                          'Generate strong password for ' + (weak.item.name || 'Unnamed')
                        "
                        (click)="regenerateOne.emit(weak.index)"
                      >
                        Generate Strong Password
                      </button>
                      <button
                        hlmBtn
                        type="button"
                        variant="outline"
                        size="sm"
                        class="min-h-9"
                        [attr.aria-label]="'Edit item ' + (weak.item.name || 'Unnamed')"
                        (click)="editItem.emit(weak.index)"
                      >
                        Edit
                      </button>
                    </div>
                  </div>
                }
              </div>
            }
          </div>
        </section>
      }

      <!-- Reused Passwords -->
      @if (findingFilter() === "all" || findingFilter() === "reused") {
        <section
          hlmCard
          size="sm"
          [class]="
            'border-border/80 bg-card overflow-hidden rounded-2xl border border-l-[3px] shadow-xs ring-0 ' +
            (reusedGroups().length > 0 ? 'border-l-warning' : 'border-l-success')
          "
        >
          <div hlmCardHeader class="border-border/70 bg-muted/25 space-y-0.5 border-b pb-3">
            <h3 hlmCardTitle class="text-sm text-balance tabular-nums">
              Reused Passwords ({{ reusedGroups().length }}
              {{ reusedGroups().length === 1 ? "group" : "groups" }})
            </h3>
            <p hlmCardDescription class="text-xs text-pretty">
              Logins sharing the same password should be rotated to distinct values.
            </p>
          </div>
          <div hlmCardContent class="pt-3.5">
            @if (reusedGroups().length === 0) {
              <p class="text-muted-foreground flex items-center gap-2 text-sm">
                <ng-icon
                  name="matCheckCircleRound"
                  class="text-success-readable size-4 shrink-0"
                  aria-hidden="true"
                />
                No reused passwords detected — every login in your vault uses a distinct password.
              </p>
            } @else {
              <div class="space-y-3">
                @for (group of reusedGroups(); track $index) {
                  <div
                    class="border-border/80 border-l-warning bg-background/60 overflow-hidden rounded-xl border border-l-[3px]"
                  >
                    <div
                      class="border-border/70 bg-muted/25 flex items-center gap-2 border-b px-3.5 py-2"
                    >
                      <span class="text-xs font-semibold">Shared Password</span>
                      <span hlmBadge variant="warning" size="sm" class="tabular-nums">
                        {{ group.items.length }} items
                      </span>
                    </div>
                    <div class="divide-border/65 divide-y">
                      @for (entry of group.items; track entry.index) {
                        <div
                          class="hover:bg-muted/35 flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs transition-colors"
                        >
                          <span class="min-w-0 flex-1 wrap-anywhere">
                            <strong class="font-medium wrap-anywhere">{{
                              entry.item.name || "Unnamed"
                            }}</strong>
                            <span class="text-muted-foreground wrap-anywhere">
                              ({{ entry.item.login?.username || "no username" }})
                            </span>
                          </span>
                          <div class="flex shrink-0 flex-wrap items-center gap-1.5">
                            <button
                              hlmBtn
                              type="button"
                              variant="outline"
                              size="xs"
                              class="min-h-8"
                              [attr.aria-label]="
                                'Make password unique for ' + (entry.item.name || 'Unnamed')
                              "
                              (click)="regenerateOne.emit(entry.index)"
                            >
                              Make Unique
                            </button>
                            <button
                              hlmBtn
                              type="button"
                              variant="outline"
                              size="xs"
                              class="min-h-8"
                              [attr.aria-label]="'Edit item ' + (entry.item.name || 'Unnamed')"
                              (click)="editItem.emit(entry.index)"
                            >
                              Edit
                            </button>
                          </div>
                        </div>
                      }
                    </div>
                  </div>
                }
              </div>
            }
          </div>
        </section>
      }

      <!-- Invalid URIs -->
      @if (findingFilter() === "all" || findingFilter() === "uris") {
        <section
          hlmCard
          size="sm"
          [class]="
            'border-border/80 bg-card overflow-hidden rounded-2xl border border-l-[3px] shadow-xs ring-0 ' +
            (invalidUriItems().length > 0 ? 'border-l-warning' : 'border-l-success')
          "
        >
          <div hlmCardHeader class="border-border/70 bg-muted/25 space-y-0.5 border-b pb-3">
            <h3 hlmCardTitle class="text-sm text-balance tabular-nums">
              Invalid / Malformed URIs ({{ invalidUriItems().length }})
            </h3>
            <p hlmCardDescription class="text-xs text-pretty">
              URIs missing a valid scheme or host.
            </p>
          </div>
          <div hlmCardContent [class]="invalidUriItems().length > 0 ? 'p-0' : 'pt-3.5'">
            @if (invalidUriItems().length === 0) {
              <p class="text-muted-foreground flex items-center gap-2 text-sm">
                <ng-icon
                  name="matCheckCircleRound"
                  class="text-success-readable size-4 shrink-0"
                  aria-hidden="true"
                />
                All vault URIs are valid.
              </p>
            } @else {
              <div class="divide-border/65 divide-y">
                @for (entry of invalidUriItems(); track entry.index) {
                  <div
                    class="content-auto hover:bg-muted/35 flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors"
                  >
                    <div class="min-w-0 flex-1 space-y-0.5">
                      <div class="min-w-0 text-sm font-medium wrap-anywhere">
                        {{ entry.item.name || "Unnamed" }}
                      </div>
                      <p class="text-muted-foreground font-mono text-xs break-all">
                        {{ entry.invalidUris.length === 1 ? "Invalid URI:" : "Invalid URIs:" }}
                        {{ entry.invalidUris.join(", ") }}
                      </p>
                    </div>
                    <button
                      hlmBtn
                      type="button"
                      variant="outline"
                      size="sm"
                      class="min-h-9 shrink-0"
                      [attr.aria-label]="'Edit URI for ' + (entry.item.name || 'Unnamed')"
                      (click)="editItem.emit(entry.index)"
                    >
                      Edit URI
                    </button>
                  </div>
                }
              </div>
            }
          </div>
        </section>
      }

      <!-- Opt-in Redirects & Dead Links -->
      @if (
        (findingFilter() === "all" || findingFilter() === "network") &&
        (redirectFindings().length > 0 || deadLinkFindings().length > 0)
      ) {
        <section
          hlmCard
          size="sm"
          [class]="
            'border-border/80 bg-card overflow-hidden rounded-2xl border border-l-[3px] shadow-xs ring-0 ' +
            (deadLinkFindings().length > 0 ? 'border-l-destructive' : 'border-l-info')
          "
        >
          <div hlmCardHeader class="border-border/70 bg-muted/25 border-b pb-3">
            <h3 hlmCardTitle class="text-sm text-balance tabular-nums">
              Redirects ({{ redirectFindings().length }}) &amp; Unreachable Links ({{
                deadLinkFindings().length
              }})
            </h3>
          </div>
          <div hlmCardContent class="divide-border/65 divide-y p-0">
            @for (redir of redirectFindings(); track $index) {
              <div
                class="content-auto hover:bg-muted/35 flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors"
              >
                <div class="min-w-0 flex-1 space-y-1">
                  <div class="min-w-0 text-sm font-medium wrap-anywhere">{{ redir.itemName }}</div>
                  <p class="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-xs">
                    <span class="text-muted-foreground break-all line-through">{{
                      redir.originalUri
                    }}</span>
                    <span class="text-muted-foreground" aria-hidden="true">&rarr;</span>
                    <span class="text-primary-readable font-medium break-all">{{
                      redir.redirectedUri
                    }}</span>
                  </p>
                </div>
                <div class="flex shrink-0 flex-wrap gap-2">
                  <button
                    hlmBtn
                    type="button"
                    variant="outline"
                    size="xs"
                    class="min-h-8"
                    (click)="applyRedirect.emit({ finding: redir, replaceOriginal: false })"
                  >
                    Add Redirected URI
                  </button>
                  <button
                    hlmBtn
                    type="button"
                    variant="secondary"
                    size="xs"
                    class="min-h-8"
                    (click)="applyRedirect.emit({ finding: redir, replaceOriginal: true })"
                  >
                    Replace URI
                  </button>
                </div>
              </div>
            }
            @for (dead of deadLinkFindings(); track $index) {
              <div
                class="content-auto hover:bg-muted/35 flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors"
              >
                <div class="min-w-0 flex-1 space-y-0.5">
                  <div class="min-w-0 text-sm font-medium wrap-anywhere">{{ dead.itemName }}</div>
                  <p class="text-muted-foreground text-xs break-all">
                    <code
                      class="border-border/65 bg-muted/60 rounded border px-1 py-0.5 font-mono text-[0.75rem]"
                      >{{ dead.uri }}</code
                    >
                    ({{ dead.reason }})
                  </p>
                </div>
                <div class="flex shrink-0 flex-wrap gap-2">
                  <button
                    hlmBtn
                    type="button"
                    variant="outline"
                    size="xs"
                    class="min-h-8"
                    (click)="editItem.emit(dead.itemIndex)"
                  >
                    Edit
                  </button>
                  <button
                    hlmBtn
                    type="button"
                    variant="danger"
                    size="xs"
                    class="min-h-8"
                    (click)="removeDeadUri.emit(dead)"
                  >
                    Remove URI
                  </button>
                </div>
              </div>
            }
          </div>
        </section>
      }

      <!-- Mobile App URI Findings & Suggestions -->
      @if (
        (findingFilter() === "all" || findingFilter() === "network") &&
        mobileUriFindings().length > 0
      ) {
        <section
          hlmCard
          size="sm"
          class="border-border/80 border-l-info bg-card overflow-hidden rounded-2xl border border-l-[3px] shadow-xs ring-0"
        >
          <div hlmCardHeader class="border-border/70 bg-muted/25 border-b pb-3">
            <h3 hlmCardTitle class="text-sm text-balance tabular-nums">
              Mobile App URIs ({{ mobileUriFindings().length }})
            </h3>
          </div>
          <div hlmCardContent class="divide-border/65 divide-y p-0">
            @for (finding of mobileUriFindings(); track $index) {
              <div
                class="content-auto hover:bg-muted/35 flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors"
              >
                <div class="min-w-0 flex-1 space-y-0.5">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="min-w-0 text-sm font-medium wrap-anywhere">{{
                      finding.itemName
                    }}</span>
                    <span
                      hlmBadge
                      size="sm"
                      [variant]="
                        finding.status === 'invalid'
                          ? 'destructive'
                          : finding.status === 'suggested'
                            ? 'secondary'
                            : finding.status === 'unverified'
                              ? 'warning'
                              : 'default'
                      "
                    >
                      {{ finding.status }}
                    </span>
                  </div>
                  <p class="text-muted-foreground text-xs break-all">
                    <code
                      class="border-border/65 bg-muted/60 rounded border px-1 py-0.5 font-mono text-[0.75rem]"
                      >{{ finding.uri }}</code
                    >
                    — {{ finding.detail }}
                  </p>
                </div>
                <div class="flex shrink-0 flex-wrap gap-2">
                  @if (finding.status === "suggested") {
                    <button
                      hlmBtn
                      type="button"
                      variant="outline"
                      size="xs"
                      class="min-h-8"
                      (click)="applySuggestedMobileUri.emit(finding)"
                    >
                      Add App URI
                    </button>
                  } @else {
                    <button
                      hlmBtn
                      type="button"
                      variant="outline"
                      size="xs"
                      class="min-h-8"
                      (click)="editItem.emit(finding.itemIndex)"
                    >
                      Edit
                    </button>
                  }
                </div>
              </div>
            }
          </div>
        </section>
      }
    </div>
  `,
})
export class SecurityPanelComponent {
  protected readonly String = String;

  readonly weakItems = input.required<WeakItemInfo[]>();
  readonly reusedGroups = input.required<ReusedPasswordGroup[]>();
  readonly invalidUriItems = input<InvalidUriInfo[]>([]);
  readonly healthScore = input.required<number>();
  readonly checkingHibp = input.required<boolean>();
  readonly checkingLinks = input(false);
  readonly checkingMobileUris = input(false);
  readonly chartBreakdown = input<VaultChartBreakdown | null>(null);
  readonly redirectFindings = input<WebRedirectFinding[]>([]);
  readonly deadLinkFindings = input<WebDeadLinkFinding[]>([]);
  readonly mobileUriFindings = input<WebMobileUriFinding[]>([]);
  readonly passwordLength = model(16);

  readonly checkHibp = output<void>();
  readonly checkLinks = output<void>();
  readonly checkMobileUris = output<void>();
  readonly regenerateOne = output<number>();
  readonly regenerateAll = output<void>();
  readonly editItem = output<number>();
  readonly applyRedirect = output<{ finding: WebRedirectFinding; replaceOriginal: boolean }>();
  readonly removeDeadUri = output<WebDeadLinkFinding>();
  readonly applySuggestedMobileUri = output<WebMobileUriFinding>();

  protected readonly findingFilter = signal<"all" | "weak" | "reused" | "uris" | "network">("all");
  protected readonly networkFindingsCount = computed(
    () =>
      this.redirectFindings().length +
      this.deadLinkFindings().length +
      this.mobileUriFindings().length,
  );

  protected readonly issueTotal = computed(
    () =>
      this.weakItems().length +
      this.reusedGroups().length +
      this.invalidUriItems().length +
      this.networkFindingsCount(),
  );

  protected readonly summaryTiles = computed(() => {
    const alert = "border-warning/40 bg-warning/10 hover:bg-warning/15";
    const danger = "border-destructive/40 bg-destructive/10 hover:bg-destructive/15";
    return [
      {
        id: "weak" as const,
        label: "Weak",
        count: this.weakItems().length,
        alertClass: danger,
        activeClass: "border-destructive bg-destructive/12 ring-destructive/30",
        dotClass: "bg-destructive",
      },
      {
        id: "reused" as const,
        label: "Reused groups",
        count: this.reusedGroups().length,
        alertClass: alert,
        activeClass: "border-warning bg-warning/12 ring-warning/30",
        dotClass: "bg-warning",
      },
      {
        id: "uris" as const,
        label: "Invalid URIs",
        count: this.invalidUriItems().length,
        alertClass: alert,
        activeClass: "border-warning bg-warning/12 ring-warning/30",
        dotClass: "bg-warning",
      },
      {
        id: "network" as const,
        label: "Links & apps",
        count: this.networkFindingsCount(),
        alertClass: alert,
        activeClass: "border-info bg-info/12 ring-info/30",
        dotClass: "bg-info",
      },
    ];
  });

  protected readonly typeBars = computed(() => {
    const c = this.chartBreakdown();
    if (!c) return [];
    return [
      { label: "Logins", count: c.loginCount },
      { label: "Mobile Apps", count: c.appCount },
      { label: "Cards", count: c.cardCount },
      { label: "Secure Notes", count: c.noteCount },
      { label: "Identities", count: c.identityCount },
    ];
  });

  protected barDenom(chart: {
    totalItems: number;
    strongCount: number;
    weakCount: number;
    reusedCount: number;
  }): number {
    return Math.max(chart.totalItems, chart.strongCount + chart.weakCount + chart.reusedCount);
  }

  protected pct(part: number, total: number): number {
    if (!total) return 0;
    return Math.round((part / total) * 100);
  }

  protected onLengthChange(value: string | null | undefined): void {
    const len = Number(value) || 16;
    this.passwordLength.set(len);
  }
}
