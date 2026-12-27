import { Component, computed, input, output } from "@angular/core";
import { NgIcon } from "@ng-icons/core";
import { HlmButtonImports } from "@spartan-ng/helm/button";

import type { ExplorerFilterMode, VaultTabId } from "../../core/vault.models";

export interface StatJumpEvent {
  tab: VaultTabId;
  filter?: ExplorerFilterMode;
}

interface StatCard {
  id: string;
  label: string;
  value: number;
  icon: string;
  tone: "neutral" | "warning" | "danger" | "info";
  jump: StatJumpEvent;
}

@Component({
  selector: "app-vault-stats",
  imports: [NgIcon, ...HlmButtonImports],
  template: `
    <section
      class="border-border/80 bg-card stats-panel @container rounded-2xl border p-4 shadow-sm ring-1 ring-black/[0.03] sm:p-5 dark:ring-white/[0.04]"
      aria-label="Vault health summary"
    >
      <div class="flex flex-col gap-5 @3xl:flex-row @3xl:items-center @3xl:justify-between">
        <div class="flex min-w-0 items-start gap-4 sm:items-center sm:gap-5">
          <div class="progress-ring-wrapper">
            <progress
              class="progress-ring"
              style="--size: 5rem; --thickness: 7px"
              [value]="healthScore()"
              max="100"
              aria-label="Password health score"
              [attr.aria-valuetext]="healthScore() + '% password health'"
              [style.--value]="healthScore()"
              [style.--fill-color]="
                healthScore() >= 80
                  ? 'var(--success)'
                  : healthScore() >= 50
                    ? 'var(--warning)'
                    : 'var(--destructive)'
              "
            ></progress>
            <span
              class="progress-ring-content flex flex-col items-center leading-none"
              aria-hidden="true"
            >
              <span class="text-xl font-bold tracking-tight tabular-nums">{{ healthScore() }}%</span>
              <span class="text-muted-foreground mt-0.5 text-[0.6875rem] font-semibold">Health</span>
            </span>
          </div>

          <div class="min-w-0 flex-1 space-y-2.5">
            <div>
              <span class="health-pill" [attr.data-tone]="tier().tone">{{ tier().label }}</span>
              <h2 class="mt-1.5 text-base leading-snug font-semibold tracking-tight sm:text-lg">
                @if (duplicateCount() + weakCount() > 0) {
                  Review items that need attention
                } @else {
                  Vault password health looks good
                }
              </h2>
              <p class="text-muted-foreground mt-0.5 text-sm leading-relaxed">
                @if (duplicateCount() > 0 || weakCount() > 0) {
                  @if (duplicateCount() > 0) {
                    {{ duplicateCount() }} duplicate group{{ duplicateCount() === 1 ? "" : "s" }}
                  }
                  @if (duplicateCount() > 0 && weakCount() > 0) {
                    ·
                  }
                  @if (weakCount() > 0) {
                    {{ weakCount() }} weak password{{ weakCount() === 1 ? "" : "s" }}
                  }
                  {{ duplicateCount() + weakCount() === 1 ? "needs" : "need" }} review. Choose a
                  finding to start.
                } @else {
                  No duplicate groups or weak passwords detected. Run vault checks for a wider
                  audit.
                }
              </p>
            </div>

            <div class="flex flex-wrap gap-2">
              @if (duplicateCount() > 0) {
                <button
                  hlmBtn
                  type="button"
                  variant="outline"
                  size="xs"
                  (click)="jumpTo.emit({ tab: 'duplicates' })"
                >
                  Review duplicates
                </button>
              }
              @if (weakCount() > 0) {
                <button
                  hlmBtn
                  type="button"
                  variant="outline"
                  size="xs"
                  (click)="jumpTo.emit({ tab: 'security' })"
                >
                  Improve passwords
                </button>
              }
              @if (duplicateCount() === 0 && weakCount() === 0) {
                <button
                  hlmBtn
                  type="button"
                  variant="default"
                  size="xs"
                  (click)="jumpTo.emit({ tab: 'lint' })"
                >
                  Run vault checks
                  @if (lintCount() > 0) {
                    ({{ lintCount() }})
                  }
                </button>
              } @else if (lintCount() > 0) {
                <button
                  hlmBtn
                  type="button"
                  variant="outline"
                  size="xs"
                  (click)="jumpTo.emit({ tab: 'lint' })"
                >
                  Vault checks ({{ lintCount() }})
                </button>
              }
            </div>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-2.5 @lg:grid-cols-4 @3xl:shrink-0">
          @for (card of cards(); track card.id; let i = $index) {
            <button
              type="button"
              class="stat-card"
              [attr.data-tone]="card.tone"
              [style.--i]="i"
              (click)="jumpTo.emit(card.jump)"
            >
              <span class="stat-card-head">
                <span class="stat-card-label">{{ card.label }}</span>
                <ng-icon [name]="card.icon" class="stat-card-icon" aria-hidden="true" />
              </span>
              <strong class="stat-card-value">{{ card.value }}</strong>
            </button>
          }
        </div>
      </div>
    </section>
  `,
})
export class VaultStatsComponent {
  readonly totalItems = input.required<number>();
  readonly duplicateCount = input.required<number>();
  readonly weakCount = input.required<number>();
  readonly fidoCount = input.required<number>();
  readonly healthScore = input<number>(100);
  readonly lintCount = input<number>(0);

  readonly jumpTo = output<StatJumpEvent>();

  protected readonly cards = computed<StatCard[]>(() => [
    {
      id: "total",
      label: "Total Items",
      value: this.totalItems(),
      icon: "matListAltRound",
      tone: "neutral",
      jump: { tab: "explorer", filter: "all" },
    },
    {
      id: "duplicates",
      label: "Duplicate Groups",
      value: this.duplicateCount(),
      icon: "matMergeRound",
      tone: this.duplicateCount() > 0 ? "warning" : "neutral",
      jump: { tab: "duplicates" },
    },
    {
      id: "weak",
      label: "Weak Passwords",
      value: this.weakCount(),
      icon: "matWarningRound",
      tone: this.weakCount() > 0 ? "danger" : "neutral",
      jump: { tab: "security" },
    },
    {
      id: "fido",
      label: "FIDO2 Keys",
      value: this.fidoCount(),
      icon: "matKeyRound",
      tone: this.fidoCount() > 0 ? "info" : "neutral",
      jump: { tab: "explorer", filter: "fido" },
    },
  ]);

  protected readonly tier = computed(() => {
    const score = this.healthScore();
    if (score >= 80) return { label: "Healthy", tone: "success" };
    if (score >= 50) return { label: "Needs attention", tone: "warning" };
    return { label: "At risk", tone: "danger" };
  });
}
