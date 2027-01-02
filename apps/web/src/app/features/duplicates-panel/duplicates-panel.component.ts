import { Component, computed, input, linkedSignal, output } from "@angular/core";
import { NgIcon } from "@ng-icons/core";
import { HlmWarningBox } from "@r5industries/spartan-ui/components/warning-box";
import { HlmBadgeImports } from "@r5industries/spartan-ui/helm/badge";
import { HlmButtonImports } from "@r5industries/spartan-ui/helm/button";
import { HlmCardImports } from "@r5industries/spartan-ui/helm/card";
import { HlmEmptyImports } from "@r5industries/spartan-ui/helm/empty";
import { getUriString } from "@vaultlint/vault-schema";

import type { DuplicateGroup } from "../../core/vault.models";

@Component({
  selector: "app-duplicates-panel",
  imports: [
    NgIcon,
    HlmWarningBox,
    ...HlmBadgeImports,
    ...HlmButtonImports,
    ...HlmCardImports,
    ...HlmEmptyImports,
  ],
  styles: `
    .vl-dt {
      color: var(--muted-foreground);
      font-size: 0.6875rem;
      font-weight: 600;
      letter-spacing: 0.05em;
      text-transform: uppercase;
    }
    .vl-cell {
      min-width: 0;
      border-radius: 0.5rem;
      padding: 0.375rem 0.5rem;
      margin-inline: -0.5rem;
    }
    .vl-diff {
      background: color-mix(in oklab, var(--warning, orange) 14%, transparent);
      box-shadow: inset 2px 0 0 var(--warning, orange);
    }
    .vl-dup-avatar {
      display: inline-grid;
      place-items: center;
      width: 2rem;
      height: 2rem;
      flex-shrink: 0;
      border-radius: 0.625rem;
      font-size: 0.8125rem;
      font-weight: 700;
      background: color-mix(in oklab, var(--primary) 12%, transparent);
      color: var(--primary-readable, var(--primary));
      box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--primary) 22%, transparent);
    }
    .vl-pw-pill {
      display: inline-flex;
      max-width: 100%;
      align-items: center;
      gap: 0.375rem;
      border-radius: 0.5rem;
      border: 1px solid color-mix(in oklab, var(--border) 85%, transparent);
      background: color-mix(in oklab, var(--muted) 50%, var(--background));
      padding: 0.1875rem 0.25rem 0.1875rem 0.625rem;
    }
    .vl-keeper-card {
      background: color-mix(in oklab, var(--success, #16a34a) 3.5%, var(--card));
    }
    .vl-keeper-header {
      background: color-mix(in oklab, var(--success, #16a34a) 9%, var(--card));
      border-bottom-color: color-mix(in oklab, var(--success, #16a34a) 22%, var(--border));
    }
    .vl-merged-card {
      background: color-mix(in oklab, var(--muted) 38%, var(--background));
    }
    .vl-merged-header {
      background: color-mix(in oklab, var(--muted) 55%, var(--background));
    }
    @media (prefers-reduced-motion: reduce) {
      .vl-card-transition {
        transition: none;
      }
    }
  `,
  template: `
    <div class="@container space-y-4">
      @if (groups().length > 0) {
        <div
          class="border-border/80 bg-muted/20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5"
        >
          <div class="min-w-0 space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <h3 class="text-sm font-semibold text-balance">Duplicate Entries</h3>
              <span hlmBadge variant="secondary" size="sm" class="tabular-nums">
                {{ groups().length }} {{ groups().length === 1 ? "group" : "groups" }}
              </span>
              <span hlmBadge variant="warning" size="sm" class="tabular-nums">
                {{ removableCount() }} removable
              </span>
              @if (hasAnyConflicts()) {
                <span hlmBadge variant="destructive" size="sm">Needs review</span>
              }
            </div>
            <p class="text-muted-foreground text-xs leading-relaxed text-pretty tabular-nums">
              Merging all combines {{ mergeableGroups().length }}
              {{ mergeableGroups().length === 1 ? "group" : "groups" }} and removes
              {{ removableCount() }} duplicate entr{{ removableCount() === 1 ? "y" : "ies" }},
              keeping the most recently modified credentials and unique URIs.
            </p>
          </div>
          <button
            hlmBtn
            [variant]="hasAnyConflicts() ? 'outline' : 'default'"
            size="sm"
            class="shrink-0"
            [disabled]="mergeableGroups().length === 0"
            (click)="mergeAll.emit()"
          >
            <ng-icon name="matMergeRound" class="size-4" aria-hidden="true" />
            Merge All Duplicates
          </button>
        </div>
      } @else {
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="min-w-0 space-y-0.5">
            <h3 class="text-sm font-semibold text-balance">Duplicate Entries</h3>
            <p class="text-muted-foreground text-xs leading-relaxed text-pretty tabular-nums">
              Compare matching entries below. Merging combines unique URIs and keeps the most
              recently modified credentials.
            </p>
          </div>
          <button hlmBtn variant="default" size="sm" [disabled]="true" (click)="mergeAll.emit()">
            <ng-icon name="matMergeRound" class="size-4" aria-hidden="true" />
            Merge All Duplicates
          </button>
        </div>
      }

      @for (group of groups(); track group.groupKey ?? group.key) {
        @let keeperIndex = newestIndex(group);
        @let keeper = keeperEntry(group);
        <section
          hlmCard
          size="sm"
          [class]="
            'border-border/80 bg-card overflow-hidden rounded-2xl border border-l-[3px] shadow-xs ring-0 ' +
            (hasConflict(group) ? 'border-l-warning' : 'border-l-success')
          "
        >
          <div
            hlmCardHeader
            class="border-border/70 bg-muted/25 flex flex-row flex-wrap items-center justify-between gap-3 border-b px-4 py-3"
          >
            <div class="flex min-w-0 flex-wrap items-center gap-2.5">
              <span class="vl-dup-avatar" aria-hidden="true">{{ initial(group.name) }}</span>
              <h4 hlmCardTitle class="min-w-0 text-sm font-semibold wrap-anywhere">
                {{ group.name }}
              </h4>
              <span hlmBadge variant="warning" size="sm" class="tabular-nums">
                {{ group.items.length }} entries
              </span>
              @if (group.conflicts.hasDifferentUsernames) {
                <span hlmBadge variant="destructive" size="sm">Different usernames</span>
              }
              @if (group.conflicts.hasDifferentPasswords) {
                <span hlmBadge variant="destructive" size="sm">Different passwords</span>
              }
              @if (group.conflicts.hasDifferentSubdomains) {
                <span hlmBadge variant="secondary" size="sm">Different subdomains</span>
              }
              @if (!hasConflict(group)) {
                <span hlmBadge variant="success" size="sm">Safe to merge</span>
              }
            </div>
            <button
              hlmBtn
              variant="outline"
              size="sm"
              [disabled]="group.conflicts.hasConflictingSecondFactors"
              (click)="mergeGroup.emit(group)"
            >
              <ng-icon name="matMergeRound" class="size-4" aria-hidden="true" />
              Merge Group
            </button>
          </div>
          <div hlmCardContent class="space-y-3.5 p-4">
            @if (hasConflict(group)) {
              <div hlmWarningBox color="warning" compact="true">
                {{ conflictMessage(group) }}
              </div>
            }
            <div
              class="scroll-fade-x -mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-1"
              tabindex="0"
              role="group"
              [attr.aria-label]="'Compare ' + group.items.length + ' entries named ' + group.name"
            >
              @for (entry of group.items; track entry.index; let n = $index) {
                @let isKeeper = entry.index === keeperIndex;
                <article
                  [class]="
                    'vl-card-transition flex max-w-full min-w-64 flex-1 snap-start flex-col overflow-hidden rounded-xl border text-xs transition-colors ' +
                    (isKeeper
                      ? 'vl-keeper-card border-success/45 ring-success/20 shadow-xs ring-1'
                      : 'vl-merged-card border-border/75')
                  "
                >
                  <header
                    [class]="
                      'flex flex-wrap items-center justify-between gap-2 border-b px-3.5 py-2.5 ' +
                      (isKeeper ? 'vl-keeper-header' : 'vl-merged-header border-border/60')
                    "
                  >
                    <span class="flex items-center gap-1.5">
                      @if (isKeeper) {
                        <ng-icon
                          name="matCheckCircleRound"
                          class="text-success-readable size-3.5 shrink-0"
                          aria-hidden="true"
                        />
                      }
                      <span
                        [class]="
                          'text-[0.6875rem] font-semibold tracking-wider uppercase ' +
                          (isKeeper ? 'text-foreground' : 'text-muted-foreground')
                        "
                      >
                        Entry {{ n + 1 }}
                      </span>
                    </span>
                    @if (isKeeper) {
                      <span hlmBadge variant="success" size="sm">Newest · kept</span>
                    } @else {
                      <span hlmBadge variant="outline" size="sm">Merged in</span>
                    }
                  </header>
                  <dl class="flex-1 space-y-2.5 p-3.5">
                    <div [class]="cell(differs(group, entry, 'username'))">
                      <dt class="vl-dt">Username</dt>
                      <dd
                        class="mt-0.5 truncate text-xs font-medium"
                        [title]="entry.item.login?.username || ''"
                      >
                        {{ entry.item.login?.username || "(no username)" }}
                      </dd>
                    </div>
                    <div [class]="cell(differs(group, entry, 'password'))">
                      <dt class="vl-dt">Password</dt>
                      <dd class="mt-1">
                        @if (entry.item.login?.password; as pw) {
                          <span class="vl-pw-pill font-mono">
                            <span class="min-w-0 break-all">
                              {{ isRevealed(entry.index) ? pw : "••••••••••••" }}
                            </span>
                            <span
                              class="text-muted-foreground shrink-0 text-[0.6875rem] tabular-nums"
                            >
                              {{ pw.length }} chars
                            </span>
                            <button
                              hlmBtn
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              class="touch-target hover:bg-background shrink-0"
                              [attr.aria-pressed]="isRevealed(entry.index)"
                              [attr.aria-label]="
                                (isRevealed(entry.index) ? 'Hide' : 'Show') +
                                ' password for ' +
                                (entry.item.login?.username || group.name)
                              "
                              (click)="toggleReveal(entry.index)"
                            >
                              <ng-icon
                                [name]="
                                  isRevealed(entry.index)
                                    ? 'matVisibilityOffRound'
                                    : 'matVisibilityRound'
                                "
                                class="size-3.5"
                                aria-hidden="true"
                              />
                            </button>
                          </span>
                        } @else {
                          <span class="text-muted-foreground">None</span>
                        }
                      </dd>
                    </div>
                    <div [class]="cell(differs(group, entry, 'uris'))">
                      <dt class="vl-dt">Websites</dt>
                      <dd class="mt-0.5 leading-relaxed break-all">
                        {{ formatUris(entry.item.login?.uris) }}
                      </dd>
                    </div>
                    <div class="vl-cell">
                      <dt class="vl-dt">Modified</dt>
                      <dd class="mt-0.5">
                        <time
                          class="text-muted-foreground tabular-nums"
                          [attr.datetime]="
                            entry.item.lastModified || entry.item.revisionDate || null
                          "
                        >
                          {{ formatTimestamp(entry.item.lastModified || entry.item.revisionDate) }}
                        </time>
                      </dd>
                    </div>
                  </dl>
                  @if (
                    entry.item.login?.totp ||
                    (entry.item.login?.fido2Credentials?.length ?? 0) > 0 ||
                    entry.item.notes?.trim() ||
                    ((entry.item.type === 1 || entry.item.login) && !entry.item.login?.password)
                  ) {
                    <div class="border-border/60 flex flex-wrap gap-1.5 border-t px-3.5 py-2.5">
                      @if (entry.item.login?.totp) {
                        <span hlmBadge variant="info" size="sm">TOTP</span>
                      }
                      @if ((entry.item.login?.fido2Credentials?.length ?? 0) > 0) {
                        <span hlmBadge variant="info" size="sm">FIDO</span>
                      }
                      @if (entry.item.notes?.trim()) {
                        <span hlmBadge variant="secondary" size="sm">Notes</span>
                      }
                      @if (
                        (entry.item.type === 1 || entry.item.login) && !entry.item.login?.password
                      ) {
                        <span hlmBadge variant="outline" size="sm">No password</span>
                      }
                    </div>
                  }
                </article>
              }
            </div>
            <p
              class="border-border/70 bg-muted/20 text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed tabular-nums"
            >
              <ng-icon
                name="matMergeRound"
                class="text-primary size-4 shrink-0"
                aria-hidden="true"
              />
              <span>
                <strong class="text-foreground font-semibold">Result:</strong>
                1 entry keeping
                <strong class="text-foreground font-semibold wrap-anywhere">{{
                  keeper?.item?.login?.username || "no username"
                }}</strong>
                with {{ group.uris.length }} unique
                {{ group.uris.length === 1 ? "website" : "websites" }}; {{ group.items.length - 1 }}
                {{ group.items.length === 2 ? "entry is" : "entries are" }} removed.
              </span>
            </p>
          </div>
        </section>
      } @empty {
        <hlm-empty class="border-border/80 bg-card/70 rounded-2xl border px-6 py-14 shadow-xs">
          <div hlmEmptyHeader>
            <div
              hlmEmptyMedia
              variant="icon"
              class="bg-success/12 ring-success/25 size-12 rounded-2xl shadow-xs ring-1 ring-inset"
            >
              <ng-icon
                name="matCheckCircleRound"
                class="text-success-readable size-6"
                aria-hidden="true"
              />
            </div>
            <div hlmEmptyTitle class="text-balance">No duplicate entries detected</div>
            <div hlmEmptyDescription class="text-pretty">
              Entries with matching names and login types will appear here for side-by-side merging.
            </div>
          </div>
        </hlm-empty>
      }
    </div>
  `,
})
export class DuplicatesPanelComponent {
  readonly groups = input.required<DuplicateGroup[]>();
  readonly mergeGroup = output<DuplicateGroup>();
  readonly mergeAll = output<void>();

  /**
   * Revealed passwords, keyed by vault index. Reset whenever the groups change: a merge or any
   * other edit shifts indices, and a stale entry would unmask a different item's password unasked.
   */
  protected readonly revealedIndices = linkedSignal<DuplicateGroup[], Set<number>>({
    source: this.groups,
    computation: () => new Set(),
  });

  protected isRevealed(index: number): boolean {
    return this.revealedIndices().has(index);
  }

  protected toggleReveal(index: number): void {
    this.revealedIndices.update((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  protected readonly mergeableGroups = computed(() =>
    this.groups().filter((group) => !group.conflicts.hasConflictingSecondFactors),
  );
  protected readonly removableCount = computed(() =>
    this.mergeableGroups().reduce((sum, g) => sum + Math.max(0, g.items.length - 1), 0),
  );
  protected readonly hasAnyConflicts = computed(() =>
    this.groups().some((group) => this.hasConflict(group)),
  );

  protected newestIndex(group: DuplicateGroup): number {
    if (group.items.length === 0) return -1;
    let bestIndex = group.items[0].index;
    let bestMs =
      new Date(
        group.items[0].item.lastModified || group.items[0].item.revisionDate || 0,
      ).getTime() || 0;
    for (let i = 1; i < group.items.length; i++) {
      const entry = group.items[i];
      const ms = new Date(entry.item.lastModified || entry.item.revisionDate || 0).getTime() || 0;
      if (ms > bestMs) {
        bestMs = ms;
        bestIndex = entry.index;
      }
    }
    return bestIndex;
  }

  protected initial(name: string): string {
    const ch = [...name.trim()][0];
    return ch ? ch.toUpperCase() : "?";
  }

  protected hasConflict(group: DuplicateGroup): boolean {
    return (
      group.conflicts.hasDifferentUsernames ||
      group.conflicts.hasDifferentPasswords ||
      group.conflicts.hasConflictingSecondFactors ||
      group.conflicts.hasDifferentSubdomains
    );
  }

  protected keeperEntry(group: DuplicateGroup) {
    const idx = this.newestIndex(group);
    return group.items.find((e) => e.index === idx);
  }

  protected cell(diff: boolean): string {
    return diff ? "vl-cell vl-diff" : "vl-cell";
  }

  /** True when this entry's field differs from the kept (newest) entry's, i.e. a conflict. */
  protected differs(
    group: DuplicateGroup,
    entry: { item: DuplicateGroup["items"][number]["item"]; index: number },
    field: "username" | "password" | "uris",
  ): boolean {
    const keeper = this.keeperEntry(group);
    if (!keeper || keeper.index === entry.index) {
      // Highlight the keeper too when any sibling disagrees, so both sides of a conflict show.
      return group.items.some(
        (other) =>
          other.index !== entry.index &&
          this.fieldKey(other.item, field) !== this.fieldKey(entry.item, field),
      );
    }
    return this.fieldKey(entry.item, field) !== this.fieldKey(keeper.item, field);
  }

  private fieldKey(
    item: DuplicateGroup["items"][number]["item"],
    field: "username" | "password" | "uris",
  ): string {
    if (field === "uris") {
      const uris = item.login?.uris;
      return Array.isArray(uris)
        ? uris
            .map((u) => getUriString(u))
            .filter(Boolean)
            .sort()
            .join("\n")
        : "";
    }
    return item.login?.[field] ?? "";
  }

  protected conflictMessage(group: DuplicateGroup): string {
    if (group.conflicts.hasConflictingSecondFactors) {
      return "These entries have conflicting two-factor credentials and must be kept separate.";
    }
    const reasons: string[] = [];
    if (group.conflicts.hasDifferentUsernames) reasons.push("different usernames");
    if (group.conflicts.hasDifferentPasswords) reasons.push("different passwords");
    if (group.conflicts.hasDifferentSubdomains) {
      reasons.push(`subdomains (${group.conflicts.distinctHostnames.join(", ")})`);
    }
    return `Review before merging: entries have ${reasons.join(", ")}.`;
  }

  protected formatTimestamp(raw: string | null | undefined): string {
    if (!raw) return "no date";
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) return raw;
    return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(parsed);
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
