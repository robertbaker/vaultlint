import { NgTemplateOutlet } from "@angular/common";
import {
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  model,
  output,
  signal,
  TemplateRef,
  untracked,
  viewChild,
} from "@angular/core";
import { NgIcon, provideIcons } from "@ng-icons/core";
import {
  matArrowDownwardRound,
  matArrowUpwardRound,
  matStarFillRound,
  matStarRound,
  matSwapVertRound,
} from "@ng-icons/material-symbols/round";
import { HlmBadgeImports } from "@spartan-ng/helm/badge";
import { HlmButtonImports } from "@spartan-ng/helm/button";
import { HlmEmptyImports } from "@spartan-ng/helm/empty";
import { HlmInputImports } from "@spartan-ng/helm/input";
import { HlmKbdImports } from "@spartan-ng/helm/kbd";
import { HlmNativeSelectImports } from "@spartan-ng/helm/native-select";
import { HlmTableImports } from "@spartan-ng/helm/table";
import {
  type ColumnDef,
  createColumnHelper,
  createPaginatedRowModel,
  createSortedRowModel,
  FlexRender,
  injectTable,
  type PaginationState,
  rowPaginationFeature,
  rowSelectionFeature,
  type RowSelectionState,
  rowSortingFeature,
  sortFns,
  type SortingState,
  tableFeatures,
} from "@tanstack/angular-table";
import { SearchBoxComponent } from "@ui/blocks/search-box";
import type { VaultFolder } from "@vaultlint/vault-schema";

import type { ExplorerFilterMode, ExplorerRow, ExplorerTypeFilter } from "../../core/vault.models";

const FILTER_MODE_LABELS: Record<Exclude<ExplorerFilterMode, "all">, string> = {
  weak: "Weak passwords",
  reused: "Reused passwords",
  duplicate: "Duplicates",
  fido: "Has FIDO key",
  favorite: "Favorites",
};

const TYPE_FILTER_LABELS: Record<Exclude<ExplorerTypeFilter, "all">, string> = {
  login: "Logins",
  app: "Mobile apps",
  card: "Cards",
  note: "Secure notes",
  identity: "Identities",
};

// TanStack Table v9 only sorts and paginates when the row-model factories are registered here.
const features = tableFeatures({
  rowSortingFeature,
  rowPaginationFeature,
  rowSelectionFeature,
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  sortFns,
});
const columnHelper = createColumnHelper<typeof features, ExplorerRow>();

@Component({
  selector: "app-vault-explorer",
  providers: [
    provideIcons({
      matArrowDownwardRound,
      matArrowUpwardRound,
      matStarFillRound,
      matStarRound,
      matSwapVertRound,
    }),
  ],
  imports: [
    NgIcon,
    NgTemplateOutlet,
    FlexRender,
    SearchBoxComponent,
    ...HlmBadgeImports,
    ...HlmButtonImports,
    ...HlmEmptyImports,
    ...HlmInputImports,
    ...HlmKbdImports,
    ...HlmNativeSelectImports,
    ...HlmTableImports,
  ],
  host: {
    "(document:keydown)": "onKeydown($event)",
  },
  styles: `
    .vl-avatar {
      --vl-hue: 250;
      display: inline-grid;
      flex: none;
      place-items: center;
      width: 2.25rem;
      height: 2.25rem;
      border-radius: 0.625rem;
      font-size: 0.9rem;
      font-weight: 700;
      line-height: 1;
      background: light-dark(oklch(0.93 0.045 var(--vl-hue)), oklch(0.33 0.07 var(--vl-hue)));
      color: light-dark(oklch(0.42 0.12 var(--vl-hue)), oklch(0.9 0.08 var(--vl-hue)));
    }
    .vl-avatar-sm {
      width: 1.5rem;
      height: 1.5rem;
      border-radius: 0.4rem;
      font-size: 0.7rem;
    }
    .vl-compact td {
      padding-block: 0.25rem;
    }
  `,
  template: `
    <div class="@container space-y-3.5">
      <!-- Primary search & filter toolbar -->
      <search aria-label="Filter vault items" class="block space-y-2.5">
        <div class="flex flex-wrap items-center gap-2">
          <div
            #searchContainer
            class="min-w-0 basis-full @[44rem]:min-w-48 @[44rem]:flex-1 @[44rem]:basis-0"
          >
            <app-search-box
              #searchBox
              class="w-full"
              placeholder="Search names, users, sites"
              ariaLabel="Search vault items"
              [value]="searchQuery()"
              (search)="onSearchInput($event)"
            >
              <kbd hlmKbd slot="hint" class="hidden @[44rem]:inline-flex">/</kbd>
            </app-search-box>
          </div>

          <button
            hlmBtn
            type="button"
            variant="outline"
            size="sm"
            class="@[44rem]:hidden"
            aria-controls="explorer-mobile-filters"
            [attr.aria-expanded]="mobileFiltersOpen()"
            (click)="mobileFiltersOpen.set(!mobileFiltersOpen())"
          >
            <ng-icon name="matFilterListRound" class="size-4" aria-hidden="true" />
            Filters
            @if (activeFilterCount() > 0) {
              <span hlmBadge variant="default" size="sm">{{ activeFilterCount() }}</span>
            }
          </button>

          <div class="hidden @[44rem]:contents">
            <ng-container
              [ngTemplateOutlet]="filterControls"
              [ngTemplateOutletContext]="{ mobile: false }"
            />
            <hlm-native-select
              [value]="mobileSortValue()"
              (valueChange)="onMobileSortChange($event)"
              aria-label="Sort vault items"
            >
              <option hlmNativeSelectOption value="default">Sort: Default</option>
              <option hlmNativeSelectOption value="name-asc">Sort: Name (A–Z)</option>
              <option hlmNativeSelectOption value="name-desc">Sort: Name (Z–A)</option>
              <option hlmNativeSelectOption value="username-asc">Sort: Username</option>
              <option hlmNativeSelectOption value="status-desc">Sort: Issues first</option>
            </hlm-native-select>
            <button
              hlmBtn
              type="button"
              variant="outline"
              size="icon-sm"
              [attr.aria-pressed]="compact()"
              [attr.aria-label]="compact() ? 'Use comfortable rows' : 'Use compact rows'"
              [title]="compact() ? 'Comfortable rows' : 'Compact rows'"
              (click)="compact.set(!compact())"
            >
              <ng-icon name="matTuneRound" class="size-4" aria-hidden="true" />
            </button>
          </div>

          @if (hasActiveFilters()) {
            <button
              hlmBtn
              type="button"
              variant="ghost"
              size="sm"
              class="hidden @[44rem]:inline-flex"
              (click)="clearFilters()"
            >
              Reset Filters
            </button>
          }

          <button hlmBtn type="button" variant="default" size="sm" (click)="addItem.emit()">
            <ng-icon name="matAddRound" class="size-4" aria-hidden="true" />
            Add Item
          </button>
        </div>

        <!-- Collapsible mobile filter & sort drawer -->
        @if (mobileFiltersOpen()) {
          <div
            id="explorer-mobile-filters"
            class="border-border bg-muted/30 grid grid-cols-1 gap-2.5 rounded-lg border p-3 sm:grid-cols-2 @[44rem]:hidden"
          >
            <ng-container
              [ngTemplateOutlet]="filterControls"
              [ngTemplateOutletContext]="{ mobile: true }"
            />
            <label class="grid gap-1 text-xs font-medium">
              <span>Sort by</span>
              <hlm-native-select
                class="w-full"
                [value]="mobileSortValue()"
                (valueChange)="onMobileSortChange($event)"
              >
                <option hlmNativeSelectOption value="default">Default order</option>
                <option hlmNativeSelectOption value="name-asc">Name (A–Z)</option>
                <option hlmNativeSelectOption value="name-desc">Name (Z–A)</option>
                <option hlmNativeSelectOption value="username-asc">Username (A–Z)</option>
                <option hlmNativeSelectOption value="status-desc">Issues first</option>
              </hlm-native-select>
            </label>
          </div>
        }
      </search>

      @if (filterMode() === "all" && quickChips().length > 0) {
        <div class="flex flex-wrap items-center gap-1.5" role="group" aria-label="Quick filters">
          <span class="text-muted-foreground text-xs">Needs attention:</span>
          @for (chip of quickChips(); track chip.mode) {
            <button
              type="button"
              class="touch-target border-border bg-card hover:bg-muted focus-visible:ring-ring/50 inline-flex min-h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors focus-visible:ring-[3px] focus-visible:outline-none"
              [title]="'Show ' + chip.label.toLowerCase() + ' only'"
              (click)="filterMode.set(chip.mode)"
            >
              <span class="size-1.5 rounded-full" [class]="chip.dot" aria-hidden="true"></span>
              {{ chip.short }}
              <span class="text-muted-foreground tabular-nums">{{ chip.count }}</span>
            </button>
          }
        </div>
      }

      <!-- Summary, active filter chips & mobile select-all -->
      <div class="text-muted-foreground flex flex-wrap items-center justify-between gap-2 text-xs">
        <div class="flex flex-wrap items-center gap-2">
          <span aria-live="polite" aria-atomic="true">
            {{ rows().length }} matching item{{ rows().length === 1 ? "" : "s" }}
          </span>
          @if (filterMode() !== "all") {
            <button
              type="button"
              hlmBtn
              variant="secondary"
              size="xs"
              class="touch-target max-w-44 truncate rounded-full"
              [attr.aria-label]="'Remove ' + filterModeLabel(filterMode()) + ' filter'"
              (click)="filterMode.set('all')"
            >
              {{ filterModeLabel(filterMode()) }} <span aria-hidden="true">×</span>
            </button>
          }
          @if (typeFilter() !== "all") {
            <button
              type="button"
              hlmBtn
              variant="secondary"
              size="xs"
              class="touch-target max-w-44 truncate rounded-full"
              [attr.aria-label]="'Remove ' + typeFilterLabel(typeFilter()) + ' filter'"
              (click)="typeFilter.set('all')"
            >
              {{ typeFilterLabel(typeFilter()) }} <span aria-hidden="true">×</span>
            </button>
          }
          @if (folderFilter() !== "all") {
            <button
              type="button"
              hlmBtn
              variant="secondary"
              size="xs"
              class="touch-target max-w-44 truncate rounded-full"
              [attr.aria-label]="'Remove folder ' + folderLabel(folderFilter()) + ' filter'"
              (click)="folderFilter.set('all')"
            >
              Folder: {{ folderLabel(folderFilter()) }} <span aria-hidden="true">×</span>
            </button>
          }
          @if (searchQuery().trim()) {
            <button
              type="button"
              hlmBtn
              variant="secondary"
              size="xs"
              class="touch-target max-w-44 truncate rounded-full"
              aria-label="Clear search query"
              (click)="searchQuery.set('')"
            >
              “{{ searchQuery().trim() }}” <span aria-hidden="true">×</span>
            </button>
          }
          @if (hasActiveFilters()) {
            <button
              type="button"
              hlmBtn
              variant="ghost"
              size="xs"
              class="@[44rem]:hidden"
              (click)="clearFilters()"
            >
              Clear all
            </button>
          }
        </div>

        @if (table.getRowModel().rows.length > 0) {
          <label
            class="text-foreground inline-flex min-h-9 cursor-pointer items-center gap-2 font-medium @[44rem]:hidden"
          >
            <input
              type="checkbox"
              class="accent-primary size-4"
              [checked]="table.getIsAllPageRowsSelected()"
              [indeterminate]="table.getIsSomePageRowsSelected()"
              (change)="table.toggleAllPageRowsSelected($any($event.target).checked)"
            />
            <span>Select page</span>
          </label>
        }
      </div>

      <!-- Bulk action bar -->
      @if (selectedIndices().length > 0) {
        <div
          role="region"
          aria-label="Bulk actions for selected items"
          class="bulk-action-bar border-primary/30 bg-primary/5 sticky z-[15] flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs shadow-sm backdrop-blur"
        >
          <span class="font-medium" aria-live="polite">
            {{ selectedIndices().length }}
            {{ selectedIndices().length === 1 ? "item" : "items" }} selected
          </span>
          <div class="flex flex-wrap items-center gap-2">
            @if (folders().length > 0) {
              <hlm-native-select
                size="sm"
                [value]="bulkFolderTarget()"
                (valueChange)="bulkFolderTarget.set($event || '')"
                aria-label="Target folder for selected items"
              >
                <option hlmNativeSelectOption value="">No folder</option>
                @for (f of folders(); track f.id) {
                  <option hlmNativeSelectOption [value]="f.id">{{ f.name }}</option>
                }
              </hlm-native-select>
              <button
                hlmBtn
                variant="outline"
                size="xs"
                class="touch-target"
                (click)="onBulkMove()"
              >
                Move to Folder
              </button>
            }
            <button
              hlmBtn
              variant="outline"
              size="xs"
              class="touch-target"
              (click)="onBulkRegenerate()"
            >
              <ng-icon name="matRefreshRound" class="size-3.5" aria-hidden="true" />
              Regenerate Passwords
            </button>
            <button hlmBtn variant="danger" size="xs" class="touch-target" (click)="onBulkDelete()">
              <ng-icon name="matDeleteRound" class="size-3.5" aria-hidden="true" />
              Delete Selected
            </button>
            <button
              hlmBtn
              variant="ghost"
              size="xs"
              class="touch-target"
              (click)="rowSelection.set({})"
            >
              Clear Selection
            </button>
          </div>
        </div>
      }

      @if (table.getRowModel().rows.length === 0) {
        <hlm-empty class="border">
          <div hlmEmptyHeader>
            <div hlmEmptyMedia variant="icon">
              <ng-icon
                [name]="hasActiveFilters() ? 'matSearchRound' : 'matLockRound'"
                class="size-5"
                aria-hidden="true"
              />
            </div>
            <div hlmEmptyTitle>
              {{ hasActiveFilters() ? "No vault items match" : "No vault items yet" }}
            </div>
            <div hlmEmptyDescription>
              {{
                hasActiveFilters()
                  ? "Try a different search query or clear your active filters."
                  : "Add an item to start building this vault."
              }}
            </div>
          </div>
          <div hlmEmptyContent>
            @if (hasActiveFilters()) {
              <button hlmBtn variant="outline" size="sm" (click)="clearFilters()">
                Clear Filters
              </button>
            } @else {
              <button hlmBtn variant="default" size="sm" (click)="addItem.emit()">
                <ng-icon name="matAddRound" class="size-4" aria-hidden="true" />
                Add Item
              </button>
            }
          </div>
        </hlm-empty>
      } @else {
        <!-- Touch-friendly mobile card list -->
        <div role="list" aria-label="Vault items" class="space-y-3 @[44rem]:hidden">
          @for (row of table.getRowModel().rows; track row.original.key) {
            <article
              role="listitem"
              [class]="
                'border-border bg-card @container flex flex-col gap-2.5 rounded-xl border p-3 shadow-2xs transition-colors ' +
                (row.getIsSelected() ? 'border-primary/60 bg-primary/5 ring-primary/25 ring-1' : '')
              "
            >
              <!-- Identity & metadata header -->
              <header class="flex items-start gap-1.5">
                <div class="-mt-1 -ml-2 flex shrink-0 items-center">
                  <label class="grid size-11 cursor-pointer place-items-center rounded-md">
                    <input
                      type="checkbox"
                      class="accent-primary size-[1.125rem]"
                      [checked]="row.getIsSelected()"
                      (change)="row.toggleSelected($any($event.target).checked)"
                      [attr.aria-label]="'Select ' + row.original.name"
                    />
                  </label>
                  <button
                    type="button"
                    class="hover:bg-muted -ml-1 grid size-11 place-items-center rounded-md text-xl leading-none"
                    [class.text-warning-text]="row.original.isFavorite"
                    [class.text-muted-foreground]="!row.original.isFavorite"
                    [attr.aria-pressed]="row.original.isFavorite"
                    (click)="toggleFavorite.emit(row.original.index)"
                    [attr.aria-label]="
                      row.original.isFavorite
                        ? 'Unstar ' + row.original.name
                        : 'Favorite ' + row.original.name
                    "
                  >
                    <ng-icon
                      [name]="row.original.isFavorite ? 'matStarFillRound' : 'matStarRound'"
                      class="size-5"
                      aria-hidden="true"
                    />
                  </button>
                </div>

                <span
                  class="vl-avatar mt-0.5"
                  [style.--vl-hue]="avatarHue(row.original.name)"
                  aria-hidden="true"
                  >{{ avatarInitial(row.original.name) }}</span
                >
                <div class="min-w-0 flex-1 space-y-1 pt-0.5">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <h3 class="min-w-0 flex-1 text-sm leading-snug font-semibold">
                      <button
                        type="button"
                        class="min-h-6 max-w-full truncate py-0.5 text-left hover:underline"
                        (click)="editRow.emit(row.original)"
                      >
                        {{ row.original.name }}
                      </button>
                    </h3>
                    @if (row.original.itemType !== 1 || row.original.isMobileApp) {
                      <span hlmBadge variant="secondary" size="sm" class="shrink-0">
                        {{ itemTypeLabel(row.original) }}
                      </span>
                    }
                    @if (row.original.folderName) {
                      <span hlmBadge variant="outline" size="sm" class="max-w-28 shrink-0 truncate">
                        {{ row.original.folderName }}
                      </span>
                    }
                  </div>

                  @if (row.original.uris.length > 0) {
                    <div class="flex min-w-0 items-center gap-1.5 text-xs">
                      <p
                        class="text-muted-foreground min-w-0 flex-1 truncate"
                        [title]="row.original.uris.join(', ')"
                      >
                        {{ row.original.uris[0] }}
                      </p>
                      @if (extraUriCount(row.original.uris) > 0) {
                        <span hlmBadge variant="outline" size="sm" class="shrink-0 tabular-nums">
                          +{{ extraUriCount(row.original.uris) }}
                        </span>
                      }
                    </div>
                  }
                </div>
              </header>

              <!-- Side-by-side credentials group -->
              @if (row.original.username || row.original.password) {
                <div
                  [class]="
                    'grid gap-2 ' +
                    (row.original.username && row.original.password
                      ? 'grid-cols-1 @[18rem]:grid-cols-2'
                      : 'grid-cols-1')
                  "
                >
                  @if (row.original.username) {
                    <div
                      class="border-border/70 bg-muted/35 flex min-w-0 flex-col justify-between gap-1 rounded-lg border px-2.5 py-1.5"
                    >
                      <div class="flex items-center justify-between gap-1">
                        <span
                          class="text-muted-foreground text-xs font-semibold tracking-wide uppercase"
                        >
                          User
                        </span>
                        <button
                          hlmBtn
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          class="touch-target -mr-1"
                          (click)="onCopyField(row.original.key, 'username', row.original.username)"
                          [attr.aria-label]="'Copy username for ' + row.original.name"
                        >
                          <ng-icon
                            [name]="
                              copiedKey() === row.original.key + ':username'
                                ? 'matCheckRound'
                                : 'matContentCopyRound'
                            "
                            [class]="
                              copiedKey() === row.original.key + ':username'
                                ? 'text-success-readable size-3.5'
                                : 'size-3.5'
                            "
                            aria-hidden="true"
                          />
                        </button>
                      </div>
                      <span
                        class="min-w-0 truncate text-xs font-medium"
                        [title]="row.original.username"
                      >
                        {{ row.original.username }}
                      </span>
                    </div>
                  }

                  @if (row.original.password) {
                    <div
                      class="border-border/70 bg-muted/35 flex min-w-0 flex-col justify-between gap-1 rounded-lg border px-2.5 py-1.5"
                    >
                      <div class="flex items-center justify-between gap-1">
                        <span
                          class="text-muted-foreground text-xs font-semibold tracking-wide uppercase"
                        >
                          Pass
                        </span>
                        <div class="-mr-1 flex items-center">
                          <button
                            hlmBtn
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            class="touch-target"
                            (click)="toggleReveal.emit(row.original.key)"
                            [attr.aria-label]="
                              (revealedIds().has(row.original.key) ? 'Hide' : 'Show') +
                              ' password for ' +
                              row.original.name
                            "
                          >
                            <ng-icon
                              [name]="
                                revealedIds().has(row.original.key)
                                  ? 'matVisibilityOffRound'
                                  : 'matVisibilityRound'
                              "
                              class="size-3.5"
                              aria-hidden="true"
                            />
                          </button>
                          <button
                            hlmBtn
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            class="touch-target"
                            (click)="
                              onCopyField(row.original.key, 'password', row.original.password)
                            "
                            [attr.aria-label]="
                              (copiedKey() === row.original.key + ':password'
                                ? 'Copied password for '
                                : 'Copy password for ') + row.original.name
                            "
                          >
                            <ng-icon
                              [name]="
                                copiedKey() === row.original.key + ':password'
                                  ? 'matCheckRound'
                                  : 'matContentCopyRound'
                              "
                              [class]="
                                copiedKey() === row.original.key + ':password'
                                  ? 'text-success-readable size-3.5'
                                  : 'size-3.5'
                              "
                              aria-hidden="true"
                            />
                          </button>
                        </div>
                      </div>
                      <span class="min-w-0 truncate font-mono text-xs">
                        {{
                          revealedIds().has(row.original.key)
                            ? row.original.password
                            : "••••••••••••"
                        }}
                      </span>
                    </div>
                  }
                </div>
              }

              <!-- Status & footer actions -->
              <footer
                class="border-border/70 flex flex-wrap items-center justify-between gap-2 border-t pt-2"
              >
                <ng-container
                  [ngTemplateOutlet]="statusBadges"
                  [ngTemplateOutletContext]="{ $implicit: row.original }"
                />
                <div class="ml-auto flex items-center gap-1.5">
                  <button
                    hlmBtn
                    type="button"
                    variant="outline"
                    size="xs"
                    class="min-h-9"
                    (click)="editRow.emit(row.original)"
                    [attr.aria-label]="'Edit ' + row.original.name"
                  >
                    <ng-icon name="matEditRound" class="size-3.5" aria-hidden="true" />
                    Edit
                  </button>
                  <button
                    hlmBtn
                    type="button"
                    variant="outline"
                    size="xs"
                    class="hover:bg-destructive/10 hover:text-destructive-readable hover:border-destructive/40 min-h-9"
                    (click)="deleteRow.emit(row.original)"
                    [attr.aria-label]="'Delete ' + row.original.name"
                  >
                    <ng-icon name="matDeleteRound" class="size-3.5" aria-hidden="true" />
                    Delete
                  </button>
                </div>
              </footer>
            </article>
          }
        </div>

        <!-- Dense sticky-header desktop data table -->
        <div
          hlmTableContainer
          tabindex="0"
          role="region"
          aria-label="Vault items table"
          [class.vl-compact]="compact()"
          class="border-border scroll-shadow-y hidden max-h-[640px] [scrollbar-gutter:stable] overscroll-contain rounded-md border @[44rem]:block"
        >
          <table hlmTable>
            <thead hlmTHead class="bg-card sticky top-0 z-[5]">
              @for (headerGroup of table.getHeaderGroups(); track headerGroup.id) {
                <tr hlmTr>
                  @for (header of headerGroup.headers; track header.id) {
                    <th
                      hlmTh
                      scope="col"
                      [attr.aria-sort]="
                        header.column.getCanSort()
                          ? header.column.getIsSorted() === 'asc'
                            ? 'ascending'
                            : header.column.getIsSorted() === 'desc'
                              ? 'descending'
                              : 'none'
                          : null
                      "
                      [class]="header.id === 'actions' ? 'text-right' : ''"
                    >
                      @if (!header.isPlaceholder) {
                        @if (header.column.getCanSort()) {
                          <button
                            type="button"
                            class="group hover:text-foreground inline-flex min-h-9 items-center gap-1 font-medium"
                            (click)="header.column.getToggleSortingHandler()?.($event)"
                          >
                            <ng-container *flexRenderHeader="header; let text">
                              {{ text }}
                            </ng-container>
                            @if (header.column.getIsSorted() === "asc") {
                              <ng-icon
                                name="matArrowUpwardRound"
                                class="size-3.5 shrink-0"
                                aria-hidden="true"
                              />
                            } @else if (header.column.getIsSorted() === "desc") {
                              <ng-icon
                                name="matArrowDownwardRound"
                                class="size-3.5 shrink-0"
                                aria-hidden="true"
                              />
                            } @else {
                              <ng-icon
                                name="matSwapVertRound"
                                class="text-muted-foreground size-3.5 shrink-0 opacity-40 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                                aria-hidden="true"
                              />
                            }
                          </button>
                        } @else {
                          <ng-container *flexRenderHeader="header; let text">
                            {{ text }}
                          </ng-container>
                        }
                      }
                    </th>
                  }
                </tr>
              }
            </thead>
            <tbody hlmTBody>
              @for (row of table.getRowModel().rows; track row.original.key) {
                <tr
                  hlmTr
                  class="content-auto group/row"
                  [attr.data-state]="row.getIsSelected() ? 'selected' : null"
                >
                  @for (cell of row.getAllCells(); track cell.id) {
                    <td hlmTd [class]="cell.column.id === 'actions' ? 'text-right' : ''">
                      <ng-container *flexRenderCell="cell; let value">
                        {{ value }}
                      </ng-container>
                    </td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>
      }

      <!-- Pagination Controls -->
      @if (rows().length > 0) {
        <div
          class="text-muted-foreground flex flex-wrap items-center justify-between gap-3 text-xs"
        >
          <span class="tabular-nums">
            Showing {{ pageRangeStart() }}–{{ pageRangeEnd() }} of {{ rows().length }}
            {{ rows().length === 1 ? "item" : "items" }} · Page {{ pagination().pageIndex + 1 }} of
            {{ table.getPageCount() }}
          </span>
          <div class="flex items-center gap-2">
            <hlm-native-select
              size="sm"
              [value]="String(pagination().pageSize)"
              (valueChange)="onPageSizeChange($event)"
              aria-label="Rows per page"
            >
              <option hlmNativeSelectOption value="10">10 / page</option>
              <option hlmNativeSelectOption value="25">25 / page</option>
              <option hlmNativeSelectOption value="50">50 / page</option>
            </hlm-native-select>
            <button
              hlmBtn
              variant="outline"
              size="xs"
              class="min-h-8"
              aria-label="Previous page"
              [disabled]="!table.getCanPreviousPage()"
              (click)="table.previousPage()"
            >
              Previous
            </button>
            <button
              hlmBtn
              variant="outline"
              size="xs"
              class="min-h-8"
              aria-label="Next page"
              [disabled]="!table.getCanNextPage()"
              (click)="table.nextPage()"
            >
              Next
            </button>
          </div>
        </div>
      }
    </div>

    <ng-template #statusFilterSelect let-mobile="mobile">
      <hlm-native-select
        [class.w-full]="mobile"
        [value]="filterMode()"
        (valueChange)="onFilterChange($event)"
        [attr.aria-label]="mobile ? null : 'Filter items'"
      >
        <option hlmNativeSelectOption value="all">All items</option>
        <option hlmNativeSelectOption value="weak">Weak passwords</option>
        <option hlmNativeSelectOption value="reused">Reused passwords</option>
        <option hlmNativeSelectOption value="duplicate">Duplicates</option>
        <option hlmNativeSelectOption value="fido">Has FIDO key</option>
        <option hlmNativeSelectOption value="favorite">Favorites</option>
      </hlm-native-select>
    </ng-template>

    <ng-template #typeFilterSelect let-mobile="mobile">
      <hlm-native-select
        [class.w-full]="mobile"
        [value]="typeFilter()"
        (valueChange)="onTypeFilterChange($event)"
        [attr.aria-label]="mobile ? null : 'Filter by item type'"
      >
        <option hlmNativeSelectOption value="all">All types</option>
        <option hlmNativeSelectOption value="login">Logins</option>
        <option hlmNativeSelectOption value="app">Mobile Apps</option>
        <option hlmNativeSelectOption value="card">Cards</option>
        <option hlmNativeSelectOption value="note">Secure Notes</option>
        <option hlmNativeSelectOption value="identity">Identities</option>
      </hlm-native-select>
    </ng-template>

    <ng-template #folderFilterSelect let-mobile="mobile">
      <hlm-native-select
        [class.w-full]="mobile"
        [value]="folderFilter()"
        (valueChange)="onFolderFilterChange($event)"
        [attr.aria-label]="mobile ? null : 'Filter by folder'"
      >
        <option hlmNativeSelectOption value="all">All folders</option>
        @for (f of folders(); track f.id) {
          <option hlmNativeSelectOption [value]="f.id">{{ f.name }}</option>
        }
      </hlm-native-select>
    </ng-template>

    <ng-template #filterFieldWrapper let-mobile="mobile" let-label="label" let-control="control">
      @if (mobile) {
        <label class="grid gap-1 text-xs font-medium">
          <span>{{ label }}</span>
          <ng-container [ngTemplateOutlet]="control" [ngTemplateOutletContext]="{ mobile }" />
        </label>
      } @else {
        <ng-container [ngTemplateOutlet]="control" [ngTemplateOutletContext]="{ mobile }" />
      }
    </ng-template>

    <ng-template #filterControls let-mobile="mobile">
      <ng-container
        [ngTemplateOutlet]="filterFieldWrapper"
        [ngTemplateOutletContext]="{
          mobile,
          label: 'Status filter',
          control: statusFilterSelect,
        }"
      />
      <ng-container
        [ngTemplateOutlet]="filterFieldWrapper"
        [ngTemplateOutletContext]="{
          mobile,
          label: 'Item type',
          control: typeFilterSelect,
        }"
      />
      @if (folders().length > 0) {
        <ng-container
          [ngTemplateOutlet]="filterFieldWrapper"
          [ngTemplateOutletContext]="{
            mobile,
            label: 'Folder',
            control: folderFilterSelect,
          }"
        />
      }
    </ng-template>

    <ng-template #statusBadges let-row>
      <div class="flex flex-wrap gap-1">
        @if (row.isWeak) {
          <span hlmBadge variant="destructive" size="sm">Weak</span>
        }
        @if (row.isReused) {
          <span hlmBadge variant="warning" size="sm">Reused</span>
        }
        @if (row.isBreached) {
          <span hlmBadge variant="destructive" size="sm">Breached</span>
        }
        @if (row.isDup) {
          <span hlmBadge variant="warning" size="sm">Duplicate</span>
        }
        @if (row.hasFido) {
          <span hlmBadge variant="info" size="sm">FIDO</span>
        }
        @if (!row.isWeak && !row.isReused && !row.isBreached && !row.isDup && !row.hasFido) {
          <span hlmBadge variant="success" size="sm">OK</span>
        }
      </div>
    </ng-template>

    <ng-template #selectHeader>
      <label class="touch-target inline-flex size-6 cursor-pointer items-center justify-center">
        <input
          type="checkbox"
          class="accent-primary size-4"
          [checked]="table.getIsAllPageRowsSelected()"
          [indeterminate]="table.getIsSomePageRowsSelected()"
          (change)="table.toggleAllPageRowsSelected($any($event.target).checked)"
          aria-label="Select all rows on page"
        />
      </label>
    </ng-template>

    <ng-template #selectCell let-context>
      <label class="touch-target inline-flex size-6 cursor-pointer items-center justify-center">
        <input
          type="checkbox"
          class="accent-primary size-4"
          [checked]="context.row.getIsSelected()"
          (change)="context.row.toggleSelected($any($event.target).checked)"
          [attr.aria-label]="'Select ' + context.row.original.name"
        />
      </label>
    </ng-template>

    <ng-template #nameCell let-context>
      <div class="flex min-w-0 flex-nowrap items-center gap-2.5">
        <span
          class="vl-avatar"
          [class.vl-avatar-sm]="compact()"
          [style.--vl-hue]="avatarHue(context.row.original.name)"
          aria-hidden="true"
          >{{ avatarInitial(context.row.original.name) }}</span
        >
        <div class="min-w-0">
          <div class="flex min-w-0 items-center gap-1">
            <button
              type="button"
              class="min-h-6 max-w-56 truncate text-left hover:underline"
              [title]="context.row.original.name"
              (click)="editRow.emit(context.row.original)"
            >
              <span class="font-medium">{{ context.row.original.name }}</span>
            </button>
            <button
              type="button"
              class="touch-target inline-flex size-6 shrink-0 items-center justify-center rounded text-sm leading-none transition-colors hover:scale-110"
              [class]="
                context.row.original.isFavorite ? 'text-warning-text' : 'text-muted-foreground'
              "
              (click)="toggleFavorite.emit(context.row.original.index)"
              [attr.aria-pressed]="context.row.original.isFavorite"
              [attr.aria-label]="
                context.row.original.isFavorite
                  ? 'Unstar ' + context.row.original.name
                  : 'Favorite ' + context.row.original.name
              "
            >
              <ng-icon
                [name]="context.row.original.isFavorite ? 'matStarFillRound' : 'matStarRound'"
                class="size-4"
                aria-hidden="true"
              />
            </button>
          </div>
          @if (!compact()) {
            <div class="text-muted-foreground flex min-w-0 items-center gap-1.5 text-xs">
              @if (context.row.original.uris.length > 0) {
                <span class="max-w-48 truncate" [title]="context.row.original.uris.join(', ')">{{
                  domainOf(context.row.original.uris[0])
                }}</span>
                @if (extraUriCount(context.row.original.uris) > 0) {
                  <span hlmBadge variant="outline" size="sm" class="shrink-0 tabular-nums">
                    +{{ extraUriCount(context.row.original.uris) }}
                  </span>
                }
              } @else {
                <span>No website</span>
              }
              @if (context.row.original.itemType !== 1 || context.row.original.isMobileApp) {
                <span hlmBadge variant="secondary" size="sm" class="shrink-0">
                  {{ itemTypeLabel(context.row.original) }}
                </span>
              }
              @if (context.row.original.folderName) {
                <span
                  hlmBadge
                  variant="outline"
                  size="sm"
                  class="max-w-28 shrink-0 truncate"
                  [title]="context.row.original.folderName"
                  >{{ context.row.original.folderName }}</span
                >
              }
            </div>
          }
        </div>
      </div>
    </ng-template>

    <ng-template #usernameCell let-context>
      <div class="flex items-center gap-1.5">
        <span class="max-w-44 truncate">{{ context.row.original.username || "—" }}</span>
        @if (context.row.original.username) {
          <button
            hlmBtn
            variant="ghost"
            size="icon-xs"
            class="touch-target"
            (click)="
              onCopyField(context.row.original.key, 'username', context.row.original.username)
            "
            [attr.aria-label]="'Copy username for ' + context.row.original.name"
          >
            <ng-icon
              [name]="
                copiedKey() === context.row.original.key + ':username'
                  ? 'matCheckRound'
                  : 'matContentCopyRound'
              "
              [class]="
                copiedKey() === context.row.original.key + ':username'
                  ? 'text-success-readable size-3.5'
                  : 'size-3.5'
              "
              aria-hidden="true"
            />
          </button>
        }
      </div>
    </ng-template>

    <ng-template #passwordCell let-context>
      <div class="flex items-center gap-1.5 font-mono text-xs">
        <span class="inline-block max-w-44 truncate align-bottom">
          {{
            context.row.original.password
              ? revealedIds().has(context.row.original.key)
                ? context.row.original.password
                : "••••••••••••"
              : "—"
          }}
        </span>
        @if (context.row.original.password) {
          <button
            hlmBtn
            variant="ghost"
            size="icon-xs"
            class="touch-target"
            (click)="toggleReveal.emit(context.row.original.key)"
            [attr.aria-label]="
              (revealedIds().has(context.row.original.key) ? 'Hide' : 'Show') +
              ' password for ' +
              context.row.original.name
            "
          >
            <ng-icon
              [name]="
                revealedIds().has(context.row.original.key)
                  ? 'matVisibilityOffRound'
                  : 'matVisibilityRound'
              "
              class="size-3.5"
              aria-hidden="true"
            />
          </button>
          <button
            hlmBtn
            variant="ghost"
            size="icon-xs"
            class="touch-target"
            (click)="
              onCopyField(context.row.original.key, 'password', context.row.original.password)
            "
            [attr.aria-label]="'Copy password for ' + context.row.original.name"
          >
            <ng-icon
              [name]="
                copiedKey() === context.row.original.key + ':password'
                  ? 'matCheckRound'
                  : 'matContentCopyRound'
              "
              [class]="
                copiedKey() === context.row.original.key + ':password'
                  ? 'text-success-readable size-3.5'
                  : 'size-3.5'
              "
              aria-hidden="true"
            />
          </button>
        }
      </div>
    </ng-template>

    <ng-template #statusCell let-context>
      <ng-container
        [ngTemplateOutlet]="statusBadges"
        [ngTemplateOutletContext]="{ $implicit: context.row.original }"
      />
    </ng-template>

    <ng-template #actionsCell let-context>
      <div
        class="inline-flex gap-1 opacity-100 transition-opacity [@media(hover:hover)]:opacity-75 [@media(hover:hover)]:group-focus-within/row:opacity-100 [@media(hover:hover)]:group-hover/row:opacity-100"
      >
        <button
          hlmBtn
          variant="ghost"
          size="icon-sm"
          [attr.aria-label]="'Edit ' + context.row.original.name"
          [title]="'Edit ' + context.row.original.name"
          (click)="editRow.emit(context.row.original)"
        >
          <ng-icon name="matEditRound" class="size-4" aria-hidden="true" />
        </button>
        <button
          hlmBtn
          variant="ghost"
          size="icon-sm"
          class="hover:bg-destructive/10 hover:text-destructive-readable"
          [attr.aria-label]="'Delete ' + context.row.original.name"
          [title]="'Delete ' + context.row.original.name"
          (click)="deleteRow.emit(context.row.original)"
        >
          <ng-icon name="matDeleteRound" class="size-4" aria-hidden="true" />
        </button>
      </div>
    </ng-template>
  `,
})
export class VaultExplorerComponent {
  protected readonly String = String;
  protected readonly compact = signal(false);

  protected readonly quickChips = computed(() => {
    const rows = this.rows();
    const defs: Array<{
      mode: ExplorerFilterMode;
      short: string;
      label: string;
      dot: string;
      count: number;
    }> = [
      {
        mode: "weak",
        short: "Weak",
        label: FILTER_MODE_LABELS.weak,
        dot: "bg-destructive",
        count: rows.filter((r) => r.isWeak).length,
      },
      {
        mode: "reused",
        short: "Reused",
        label: FILTER_MODE_LABELS.reused,
        dot: "bg-warning",
        count: rows.filter((r) => r.isReused).length,
      },
      {
        mode: "duplicate",
        short: "Duplicates",
        label: FILTER_MODE_LABELS.duplicate,
        dot: "bg-warning",
        count: rows.filter((r) => r.isDup).length,
      },
      {
        mode: "favorite",
        short: "Favorites",
        label: FILTER_MODE_LABELS.favorite,
        dot: "bg-primary",
        count: rows.filter((r) => r.isFavorite).length,
      },
    ];
    return defs.filter((d) => d.count > 0);
  });

  readonly rows = input.required<ExplorerRow[]>();
  /** Changes whenever the open vault is replaced or cleared; drops selection from the old vault. */
  readonly vaultGeneration = input(0);
  readonly folders = input<VaultFolder[]>([]);
  readonly revealedIds = input.required<Set<string>>();
  readonly searchQuery = model("");
  readonly filterMode = model<ExplorerFilterMode>("all");
  readonly typeFilter = model<ExplorerTypeFilter>("all");
  readonly folderFilter = model<string>("all");

  readonly toggleReveal = output<string>();
  readonly toggleFavorite = output<number>();
  readonly copyValue = output<{ label: string; value: string }>();
  readonly addItem = output<void>();
  readonly editRow = output<ExplorerRow>();
  readonly deleteRow = output<ExplorerRow>();
  readonly bulkDelete = output<number[]>();
  readonly bulkRegenerate = output<number[]>();
  readonly bulkMoveFolder = output<{ indices: number[]; folderId: string | null }>();

  private readonly searchBox = viewChild<SearchBoxComponent>("searchBox");
  private readonly searchContainer = viewChild<ElementRef<HTMLElement>>("searchContainer");
  private readonly selectHeader = viewChild.required<TemplateRef<unknown>>("selectHeader");
  private readonly selectCell = viewChild.required<TemplateRef<unknown>>("selectCell");
  private readonly nameCell = viewChild.required<TemplateRef<unknown>>("nameCell");
  private readonly usernameCell = viewChild.required<TemplateRef<unknown>>("usernameCell");
  private readonly passwordCell = viewChild.required<TemplateRef<unknown>>("passwordCell");
  private readonly statusCell = viewChild.required<TemplateRef<unknown>>("statusCell");
  private readonly actionsCell = viewChild.required<TemplateRef<unknown>>("actionsCell");

  protected readonly sorting = signal<SortingState>([]);
  protected readonly pagination = signal<PaginationState>({ pageIndex: 0, pageSize: 10 });
  protected readonly pageRangeStart = computed(() =>
    this.rows().length === 0 ? 0 : this.pagination().pageIndex * this.pagination().pageSize + 1,
  );
  protected readonly pageRangeEnd = computed(() =>
    Math.min(this.rows().length, (this.pagination().pageIndex + 1) * this.pagination().pageSize),
  );
  protected readonly rowSelection = signal<RowSelectionState>({});
  protected readonly bulkFolderTarget = signal("");
  protected readonly mobileFiltersOpen = signal(false);
  protected readonly copiedKey = signal<string | null>(null);
  private readonly destroyRef = inject(DestroyRef);
  private copyResetTimer: ReturnType<typeof setTimeout> | undefined;

  protected readonly hasActiveFilters = computed(
    () =>
      Boolean(this.searchQuery().trim()) ||
      this.filterMode() !== "all" ||
      this.typeFilter() !== "all" ||
      this.folderFilter() !== "all",
  );

  protected readonly activeFilterCount = computed(
    () =>
      (this.filterMode() !== "all" ? 1 : 0) +
      (this.typeFilter() !== "all" ? 1 : 0) +
      (this.folderFilter() !== "all" ? 1 : 0),
  );

  protected readonly mobileSortValue = computed(() => {
    const active = this.sorting()[0];
    if (!active) return "default";
    if (active.id === "name") return active.desc ? "name-desc" : "name-asc";
    if (active.id === "username") return "username-asc";
    if (active.id === "status") return "status-desc";
    return "default";
  });

  private readonly columns = [
    columnHelper.display({
      id: "select",
      header: () => this.selectHeader(),
      cell: () => this.selectCell(),
    }),
    columnHelper.accessor("name", {
      header: "Name",
      enableSorting: true,
      cell: () => this.nameCell(),
    }),
    columnHelper.accessor((row) => row.username || "—", {
      id: "username",
      header: "Username",
      enableSorting: true,
      cell: () => this.usernameCell(),
    }),
    columnHelper.display({
      id: "password",
      header: "Password",
      cell: () => this.passwordCell(),
    }),
    columnHelper.accessor(
      (row) =>
        (row.isBreached ? 16 : 0) +
        (row.isWeak ? 8 : 0) +
        (row.isReused ? 4 : 0) +
        (row.isDup ? 2 : 0) +
        (row.hasFido ? 1 : 0),
      {
        id: "status",
        header: "Status",
        enableSorting: true,
        cell: () => this.statusCell(),
      },
    ),
    columnHelper.display({
      id: "actions",
      header: "Actions",
      cell: () => this.actionsCell(),
    }),
  ] as unknown as ColumnDef<typeof features, ExplorerRow, unknown>[];

  protected readonly table = injectTable(() => ({
    features,
    columns: this.columns,
    data: this.rows(),
    getRowId: (row) => row.key,
    state: {
      sorting: this.sorting(),
      pagination: this.pagination(),
      rowSelection: this.rowSelection(),
    },
    onSortingChange: (updater) =>
      typeof updater === "function" ? this.sorting.update(updater) : this.sorting.set(updater),
    onPaginationChange: (updater) =>
      typeof updater === "function"
        ? this.pagination.update(updater)
        : this.pagination.set(updater),
    onRowSelectionChange: (updater) =>
      typeof updater === "function"
        ? this.rowSelection.update(updater)
        : this.rowSelection.set(updater),
  }));

  protected readonly selectedIndices = computed(() => {
    const selection = this.rowSelection();
    const keyToIndex = new Map(this.rows().map((r) => [r.key, r.index]));
    const indices: number[] = [];
    for (const [key, isSelected] of Object.entries(selection)) {
      if (isSelected && keyToIndex.has(key)) {
        indices.push(keyToIndex.get(key)!);
      }
    }
    return indices;
  });

  /** Previous row set and the item snapshots of selected id-less rows (see selection effect). */
  private previousRows: ExplorerRow[] = [];
  private readonly selectedSnapshots = new Map<string, string>();

  constructor() {
    this.destroyRef.onDestroy(() => clearTimeout(this.copyResetTimer));

    effect(() => {
      this.vaultGeneration();
      untracked(() => {
        this.rowSelection.set({});
        this.selectedSnapshots.clear();
        this.bulkFolderTarget.set("");
        this.pagination.update((p) => ({ ...p, pageIndex: 0 }));
      });
    });

    // Any filter change (including ones made by the parent, e.g. stat-card jumps or a vault
    // replace) restarts at the first page.
    effect(() => {
      this.searchQuery();
      this.filterMode();
      this.typeFilter();
      this.folderFilter();
      untracked(() => {
        if (this.pagination().pageIndex !== 0) {
          this.pagination.update((p) => ({ ...p, pageIndex: 0 }));
        }
      });
    });

    // Deleting/merging/undoing shrinks the row set; never strand the table on a page that no
    // longer exists (it would render as "no items" while items remain).
    effect(() => {
      const total = this.rows().length;
      const { pageIndex, pageSize } = this.pagination();
      const lastPage = Math.max(0, Math.ceil(total / pageSize) - 1);
      if (pageIndex > lastPage) {
        untracked(() => this.pagination.update((p) => ({ ...p, pageIndex: lastPage })));
      }
    });

    // Rows are keyed by item id, or by position for id-less items. A positional key can start
    // pointing at a different item once the list shifts, so a selection of an id-less row only
    // survives while that row still holds the item that was selected.
    effect(() => {
      const rows = this.rows();
      const selection = this.rowSelection();
      untracked(() => {
        const previous = new Map(this.previousRows.map((row) => [row.key, row]));
        const current = new Map(rows.map((row) => [row.key, row]));
        const next = { ...selection };
        let changed = false;
        for (const [key, selected] of Object.entries(selection)) {
          if (!selected) {
            this.selectedSnapshots.delete(key);
            continue;
          }
          if (!this.selectedSnapshots.has(key)) {
            const source = previous.get(key) ?? current.get(key);
            if (source && !source.item.id) {
              this.selectedSnapshots.set(key, JSON.stringify(source.item));
            }
          }
          const snapshot = this.selectedSnapshots.get(key);
          const row = current.get(key);
          if (row && snapshot !== undefined && JSON.stringify(row.item) !== snapshot) {
            delete next[key];
            this.selectedSnapshots.delete(key);
            changed = true;
          }
        }
        for (const key of this.selectedSnapshots.keys()) {
          if (!selection[key]) this.selectedSnapshots.delete(key);
        }
        this.previousRows = rows;
        if (changed) this.rowSelection.set(next);
      });
    });
  }

  protected avatarInitial(name: string): string {
    const ch = [...name.trim()][0];
    return ch ? ch.toUpperCase() : "?";
  }

  /** Stable 0-359 hue per name (case-insensitive) so the same site always gets the same colour. */
  protected avatarHue(name: string): number {
    let h = 0;
    for (const ch of name.trim().toLowerCase()) h = (h * 31 + ch.codePointAt(0)!) % 360;
    return h;
  }

  protected domainOf(uri: string): string {
    try {
      const u = new URL(uri);
      return u.hostname || uri;
    } catch {
      return uri;
    }
  }

  protected itemTypeLabel(row: ExplorerRow): string {
    switch (row.itemType) {
      case 2:
        return "Note";
      case 3:
        return "Card";
      case 4:
        return "Identity";
      default:
        return row.isMobileApp ? "Mobile app" : "Login";
    }
  }

  protected filterModeLabel(mode: ExplorerFilterMode): string {
    return mode === "all" ? "All items" : FILTER_MODE_LABELS[mode];
  }

  protected typeFilterLabel(type: ExplorerTypeFilter): string {
    return type === "all" ? "All types" : TYPE_FILTER_LABELS[type];
  }

  protected folderLabel(folderId: string): string {
    return this.folders().find((f) => f.id === folderId)?.name || folderId;
  }

  protected onMobileSortChange(value: string | null | undefined): void {
    switch (value) {
      case "name-asc":
        this.sorting.set([{ id: "name", desc: false }]);
        break;
      case "name-desc":
        this.sorting.set([{ id: "name", desc: true }]);
        break;
      case "username-asc":
        this.sorting.set([{ id: "username", desc: false }]);
        break;
      case "status-desc":
        this.sorting.set([{ id: "status", desc: true }]);
        break;
      default:
        this.sorting.set([]);
        break;
    }
    this.pagination.update((p) => ({ ...p, pageIndex: 0 }));
  }

  protected onKeydown(e: KeyboardEvent): void {
    const target = document.activeElement as HTMLElement | null;
    const tag = target?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) {
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (document.querySelector("dialog[open], [role='dialog'], [role='alertdialog']")) return;
    if (e.key === "/") {
      const containerEl = this.searchContainer()?.nativeElement;
      const box = this.searchBox();
      // The explorer tab is kept in the DOM while hidden; do not swallow "/" for an invisible field.
      if (!box || !containerEl || containerEl.getClientRects().length === 0) return;
      e.preventDefault();
      box.focus();
    }
  }

  protected onBulkRegenerate(): void {
    const indices = this.selectedIndices();
    if (indices.length === 0) return;
    this.bulkRegenerate.emit(indices);
    this.rowSelection.set({});
  }

  protected onBulkDelete(): void {
    const indices = this.selectedIndices();
    if (indices.length === 0) return;
    this.bulkDelete.emit(indices);
    this.rowSelection.set({});
  }

  protected onBulkMove(): void {
    const indices = this.selectedIndices();
    if (indices.length === 0) return;
    this.bulkMoveFolder.emit({
      indices,
      folderId: this.bulkFolderTarget() || null,
    });
    this.rowSelection.set({});
  }

  protected onSearchInput(value: string): void {
    this.searchQuery.set(value);
    this.pagination.update((p) => ({ ...p, pageIndex: 0 }));
  }

  protected onFilterChange(value: string | null | undefined): void {
    const next: ExplorerFilterMode =
      value === "weak" ||
      value === "reused" ||
      value === "duplicate" ||
      value === "fido" ||
      value === "favorite"
        ? value
        : "all";
    this.filterMode.set(next);
    this.pagination.update((p) => ({ ...p, pageIndex: 0 }));
  }

  protected onTypeFilterChange(value: string | null | undefined): void {
    const next: ExplorerTypeFilter =
      value === "login" ||
      value === "note" ||
      value === "card" ||
      value === "identity" ||
      value === "app"
        ? value
        : "all";
    this.typeFilter.set(next);
    this.pagination.update((p) => ({ ...p, pageIndex: 0 }));
  }

  protected onFolderFilterChange(value: string | null | undefined): void {
    this.folderFilter.set(value || "all");
    this.pagination.update((p) => ({ ...p, pageIndex: 0 }));
  }

  protected onPageSizeChange(value: string | null | undefined): void {
    const pageSize = Number(value) || 10;
    this.pagination.set({ pageIndex: 0, pageSize });
  }

  protected clearFilters(): void {
    this.searchQuery.set("");
    this.filterMode.set("all");
    this.typeFilter.set("all");
    this.folderFilter.set("all");
    this.pagination.update((p) => ({ ...p, pageIndex: 0 }));
  }

  protected onCopyField(rowKey: string, label: "username" | "password", value: string): void {
    this.copyValue.emit({ label, value });
    clearTimeout(this.copyResetTimer);
    this.copiedKey.set(`${rowKey}:${label}`);
    this.copyResetTimer = setTimeout(() => {
      if (this.copiedKey() === `${rowKey}:${label}`) {
        this.copiedKey.set(null);
      }
    }, 1800);
  }

  protected extraUriCount(uris: string[]): number {
    return Math.max(0, uris.length - 1);
  }
}
