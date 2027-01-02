import { Component, computed, inject, input, output, signal } from "@angular/core";
import { NgIcon } from "@ng-icons/core";
import { SearchBoxComponent } from "@r5industries/spartan-ui/blocks/search-box";
import { HlmBadgeImports } from "@r5industries/spartan-ui/helm/badge";
import { HlmButtonImports } from "@r5industries/spartan-ui/helm/button";
import { HlmCardImports } from "@r5industries/spartan-ui/helm/card";
import { HlmEmptyImports } from "@r5industries/spartan-ui/helm/empty";

import { VaultStoreService } from "../../core/vault-store.service";
import type { AuditLogEntry } from "../../core/vault.models";

@Component({
  selector: "app-activity-log-panel",
  imports: [
    NgIcon,
    SearchBoxComponent,
    ...HlmBadgeImports,
    ...HlmButtonImports,
    ...HlmCardImports,
    ...HlmEmptyImports,
  ],
  styles: `
    .log-surface {
      border-color: color-mix(in oklab, var(--border) 88%, transparent);
      box-shadow: 0 1px 2px color-mix(in oklab, var(--foreground) 4%, transparent);
    }
    .log-icon-badge {
      display: inline-grid;
      flex: none;
      place-items: center;
      width: 2rem;
      height: 2rem;
      border-radius: 0.625rem;
      border: 1px solid color-mix(in oklab, var(--border) 90%, transparent);
      background: color-mix(in oklab, var(--muted) 55%, transparent);
      color: var(--foreground);
    }
    .log-rail {
      background: color-mix(in oklab, var(--border) 80%, transparent);
    }
    .log-node-latest {
      border-color: color-mix(in oklab, var(--primary) 55%, transparent);
      background: color-mix(in oklab, var(--primary) 12%, var(--card));
      color: var(--primary-readable, var(--primary));
    }
  `,
  template: `
    <div class="@container space-y-4">
      <div
        class="border-border/80 bg-muted/20 flex flex-wrap items-start justify-between gap-3 rounded-2xl border p-3.5"
      >
        <div class="flex min-w-0 items-start gap-3">
          <span class="log-icon-badge mt-0.5" aria-hidden="true">
            <ng-icon name="matHistoryRound" class="size-4" />
          </span>
          <div class="min-w-0 space-y-0.5">
            <div class="flex flex-wrap items-center gap-2">
              <h3 class="text-base leading-tight font-semibold">Session Activity Log</h3>
              @if (entries().length > 0) {
                <span hlmBadge variant="secondary" size="sm" class="tabular-nums">
                  {{ entries().length }}
                </span>
              }
            </div>
            <p class="text-muted-foreground text-xs leading-relaxed">
              Recent local operations performed on your vault during this session.
            </p>
          </div>
        </div>
        <div class="flex flex-wrap gap-2">
          @if (store.canUndo()) {
            <button hlmBtn variant="default" size="sm" (click)="store.undo()">
              <ng-icon name="matUndoRound" class="size-4" aria-hidden="true" />
              Revert last change
            </button>
          }
          @if (entries().length > 0) {
            <button hlmBtn variant="outline" size="sm" (click)="clearLog.emit()">Clear Log</button>
          }
          <button hlmBtn variant="outline" size="sm" (click)="exportReport.emit()">
            <ng-icon name="matDownloadRound" class="size-4" aria-hidden="true" />
            Export JSON
          </button>
          <button hlmBtn variant="outline" size="sm" (click)="exportMarkdown.emit()">
            <ng-icon name="matDownloadRound" class="size-4" aria-hidden="true" />
            Export Markdown
          </button>
        </div>
      </div>

      @if (entries().length >= 5) {
        <search aria-label="Filter activity log" class="flex flex-wrap items-center gap-3">
          <app-search-box
            compact
            class="min-w-52 flex-1 sm:max-w-sm"
            placeholder="Filter session activity..."
            ariaLabel="Filter session activity"
            [value]="query()"
            (search)="query.set($event)"
          />
          @if (query().trim()) {
            <span
              class="text-muted-foreground text-xs tabular-nums"
              role="status"
              aria-live="polite"
            >
              Showing {{ filteredEntries().length }} of {{ entries().length }}
            </span>
          }
        </search>
      }

      @if (entries().length === 0) {
        <hlm-empty class="border-border/80 bg-muted/15 rounded-2xl border border-dashed py-10">
          <div hlmEmptyHeader>
            <div hlmEmptyMedia variant="icon" class="rounded-xl">
              <ng-icon name="matHistoryRound" class="size-5" aria-hidden="true" />
            </div>
            <div hlmEmptyTitle>No actions recorded yet</div>
            <div hlmEmptyDescription>
              Local edits, merges, and exports performed in this session will appear here. Every
              change can be reverted with Undo.
            </div>
          </div>
        </hlm-empty>
      } @else if (filteredEntries().length === 0) {
        <hlm-empty class="border-border/80 bg-muted/15 rounded-2xl border border-dashed py-10">
          <div hlmEmptyHeader>
            <div hlmEmptyTitle>No matching activity entries</div>
            <div hlmEmptyDescription>No activity entries match your current filter query.</div>
          </div>
          <div hlmEmptyContent>
            <button hlmBtn type="button" variant="outline" size="sm" (click)="query.set('')">
              Clear Filter
            </button>
          </div>
        </hlm-empty>
      } @else {
        <section hlmCard size="sm" class="log-surface overflow-hidden rounded-2xl p-0">
          <div
            class="border-border/70 bg-muted/25 flex items-center justify-between gap-2 border-b px-5 py-2.5 text-xs"
          >
            <span class="text-muted-foreground font-medium tracking-wide uppercase">
              Session timeline
            </span>
            <span class="text-muted-foreground tabular-nums">
              {{ filteredEntries().length }}
              {{ filteredEntries().length === 1 ? "entry" : "entries" }} · newest first
            </span>
          </div>
          <ol
            hlmCardContent
            tabindex="0"
            class="scroll-shadow-y max-h-[32rem] overflow-y-auto px-5 py-4"
            aria-label="Session activity entries, newest first as recorded"
          >
            @for (
              entry of filteredEntries();
              track entry.id;
              let last = $last;
              let first = $first
            ) {
              <li class="relative flex gap-3.5 pb-4 text-xs last:pb-0.5">
                @if (!last) {
                  <span
                    class="log-rail absolute top-7 bottom-0 left-3 w-px -translate-x-1/2"
                    aria-hidden="true"
                  ></span>
                }
                <span
                  class="bg-card relative mt-1 flex size-6 shrink-0 items-center justify-center rounded-full border"
                  [class]="
                    first ? 'log-node-latest' : 'border-border/85 text-muted-foreground shadow-2xs'
                  "
                  aria-hidden="true"
                >
                  <ng-icon [name]="iconFor(entry.action)" class="size-3.5" />
                </span>
                <div
                  class="border-border/60 bg-background/50 hover:border-border hover:bg-muted/30 flex min-w-0 flex-1 flex-wrap items-start justify-between gap-x-4 gap-y-1.5 rounded-xl border px-3.5 py-2.5 transition-colors duration-150"
                >
                  <div class="flex min-w-0 flex-wrap items-center gap-2">
                    <span hlmBadge [variant]="actionBadgeVariant(entry.action)" size="sm">
                      {{ actionTypeLabel(entry.action) }}
                    </span>
                    <span class="min-w-0 text-sm leading-snug font-medium break-words">
                      {{ entry.action }}
                    </span>
                  </div>
                  <time
                    class="text-muted-foreground shrink-0 pt-0.5 font-mono text-[11px] tabular-nums"
                  >
                    {{ entry.timestamp }}
                  </time>
                </div>
              </li>
            }
          </ol>
        </section>
      }
    </div>
  `,
})
export class ActivityLogPanelComponent {
  protected readonly store = inject(VaultStoreService);
  readonly entries = input.required<AuditLogEntry[]>();
  readonly exportReport = output<void>();
  readonly exportMarkdown = output<void>();
  readonly clearLog = output<void>();

  protected readonly query = signal("");

  protected iconFor(action: string): string {
    const a = action.toLowerCase();
    if (/delet|remov|clear/.test(a)) return "matDeleteRound";
    if (/export|download/.test(a)) return "matDownloadRound";
    if (/merg/.test(a)) return "matMergeRound";
    if (/load|import|added|add /.test(a)) return "matAddRound";
    if (/undo|redo|restor/.test(a)) return "matUndoRound";
    return "matEditRound";
  }

  protected actionTypeLabel(action: string): string {
    const a = action.toLowerCase();
    if (/delet|remov|clear/.test(a)) return "Removed";
    if (/export|download/.test(a)) return "Exported";
    if (/merg/.test(a)) return "Merged";
    if (/load|import|added|add /.test(a)) return "Added";
    if (/undo|redo|restor/.test(a)) return "History";
    return "Edited";
  }

  protected actionBadgeVariant(
    action: string,
  ): "default" | "secondary" | "destructive" | "warning" {
    const a = action.toLowerCase();
    if (/delet|remov|clear/.test(a)) return "destructive";
    if (/export|download/.test(a)) return "default";
    if (/merg/.test(a)) return "warning";
    return "secondary";
  }
  protected readonly filteredEntries = computed(() => {
    const q = this.query().trim().toLowerCase();
    const list = this.entries();
    if (!q) return list;
    return list.filter(
      (entry) =>
        entry.action.toLowerCase().includes(q) || entry.timestamp.toLowerCase().includes(q),
    );
  });
}
