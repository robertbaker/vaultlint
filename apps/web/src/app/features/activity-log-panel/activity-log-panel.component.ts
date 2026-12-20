import { Component, computed, inject, input, output, signal } from "@angular/core";
import { NgIcon } from "@ng-icons/core";
import { HlmBadgeImports } from "@spartan-ng/helm/badge";
import { HlmButtonImports } from "@spartan-ng/helm/button";
import { HlmCardImports } from "@spartan-ng/helm/card";
import { HlmEmptyImports } from "@spartan-ng/helm/empty";
import { SearchBoxComponent } from "@ui/blocks/search-box";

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
  template: `
    <div class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div class="flex flex-wrap items-center gap-2">
            <h3 class="text-sm font-semibold">Session Activity Log</h3>
            @if (entries().length > 0) {
              <span hlmBadge variant="secondary" size="sm" class="tabular-nums">
                {{ entries().length }}
              </span>
            }
          </div>
          <p class="text-muted-foreground text-xs">
            Recent local operations performed on your vault during this session.
          </p>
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
        <hlm-empty class="border">
          <div hlmEmptyHeader>
            <div hlmEmptyMedia variant="icon">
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
        <hlm-empty class="border">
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
        <section hlmCard size="sm">
          <ol
            hlmCardContent
            tabindex="0"
            class="scroll-shadow-y max-h-[32rem] overflow-y-auto py-2"
            aria-label="Session activity entries, newest first as recorded"
          >
            @for (
              entry of filteredEntries();
              track entry.id;
              let last = $last;
              let first = $first
            ) {
              <li class="relative flex gap-3 pb-4 text-xs last:pb-1">
                @if (!last) {
                  <span
                    class="bg-border absolute top-5 bottom-0 left-[9px] w-px"
                    aria-hidden="true"
                  ></span>
                }
                <span
                  class="bg-card relative mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border"
                  [class]="
                    first ? 'border-primary text-primary' : 'border-border text-muted-foreground'
                  "
                  aria-hidden="true"
                >
                  <ng-icon [name]="iconFor(entry.action)" class="size-3" />
                </span>
                <div
                  class="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-x-3 gap-y-1"
                >
                  <span class="min-w-0 pt-0.5 text-sm font-medium break-words">{{
                    entry.action
                  }}</span>
                  <time class="text-muted-foreground shrink-0 pt-0.5 font-mono tabular-nums">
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
