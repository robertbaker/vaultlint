import { Component, computed, inject, input, output, signal, viewChild } from "@angular/core";
import { NgIcon } from "@ng-icons/core";
import { ModalDialogComponent } from "@r5industries/spartan-ui/blocks/modal-dialog";
import { SearchBoxComponent } from "@r5industries/spartan-ui/blocks/search-box";
import { HlmAlertImports } from "@r5industries/spartan-ui/helm/alert";
import { HlmBadgeImports } from "@r5industries/spartan-ui/helm/badge";
import { HlmButtonImports } from "@r5industries/spartan-ui/helm/button";
import { HlmCardImports } from "@r5industries/spartan-ui/helm/card";
import { HlmEmptyImports } from "@r5industries/spartan-ui/helm/empty";
import { HlmSkeletonImports } from "@r5industries/spartan-ui/helm/skeleton";

import {
  CHANGELOG_CACHE_KEY,
  CHANGELOG_PAGE_URL,
  CHANGELOG_READ_KEY,
  CHANGELOG_SEEN_KEY,
  CHANGELOG_URL,
  SECTION_KIND_LABELS,
  countItems,
  filterReleases,
  findRelease,
  isOlderThanLatest,
  parseChangelog,
  presentKinds,
  releasesSince,
  sectionKind,
  shortHash,
  type ChangelogRelease,
  type SectionKind,
} from "../../core/changelog";
import { BROWSER_STORAGE } from "../../core/storage.token";

const MAX_RELEASES = 20;
const OPEN_BY_DEFAULT = 2;
const FETCH_TIMEOUT_MS = 8000;

interface CachedChangelog {
  text: string;
  fetchedAt: string;
}

@Component({
  selector: "app-changelog-dialog",
  imports: [
    ModalDialogComponent,
    SearchBoxComponent,
    NgIcon,
    ...HlmAlertImports,
    ...HlmBadgeImports,
    ...HlmButtonImports,
    ...HlmCardImports,
    ...HlmEmptyImports,
    ...HlmSkeletonImports,
  ],
  styles: `
    .cl-shell {
      border-color: color-mix(in oklab, var(--border) 90%, transparent);
      box-shadow: 0 20px 50px color-mix(in oklab, var(--foreground) 16%, transparent);
    }
    .cl-band {
      background: color-mix(in oklab, var(--muted) 30%, transparent);
    }
    .cl-icon-badge {
      display: inline-grid;
      flex: none;
      place-items: center;
      width: 2.25rem;
      height: 2.25rem;
      border-radius: 0.625rem;
      border: 1px solid color-mix(in oklab, var(--primary) 24%, transparent);
      background: color-mix(in oklab, var(--primary) 12%, transparent);
      color: var(--primary-readable, var(--primary));
    }
    .cl-release {
      border-color: color-mix(in oklab, var(--border) 84%, transparent);
    }
    .cl-release[open] > summary {
      background: color-mix(in oklab, var(--muted) 26%, transparent);
    }
    .cl-bullet {
      width: 0.375rem;
      height: 0.375rem;
      margin-top: 0.45rem;
      flex: none;
      border-radius: 9999px;
      background: color-mix(in oklab, var(--primary) 55%, var(--muted-foreground));
    }
  `,
  template: `
    <app-modal-dialog
      #modal
      dialogClass="max-w-3xl w-[calc(100dvw-1.5rem)] rounded-2xl border-0 bg-transparent p-0"
      ariaLabelledBy="changelog-title"
      ariaDescribedBy="changelog-sub"
      (closed)="onClosed()"
    >
      <div
        hlmCard
        size="sm"
        class="cl-shell flex max-h-[85dvh] w-full flex-col overflow-hidden rounded-2xl p-0"
        id="changelog-dialog"
      >
        <div hlmCardHeader class="cl-band border-border/80 shrink-0 space-y-3 border-b px-5 py-4">
          <div class="flex items-start justify-between gap-3">
            <div class="flex min-w-0 items-start gap-3">
              <span class="cl-icon-badge mt-0.5" aria-hidden="true">
                <ng-icon name="matCampaignRound" class="size-4" />
              </span>
              <div class="min-w-0 space-y-1">
                <div class="flex flex-wrap items-center gap-2">
                  <h2 id="changelog-title" hlmCardTitle class="text-lg leading-tight">
                    What's new
                  </h2>
                  @if (badgeText()) {
                    <span
                      hlmBadge
                      size="sm"
                      [variant]="newCount() > 0 ? 'default' : 'secondary'"
                      role="status"
                    >
                      {{ badgeText() }}
                    </span>
                  }
                </div>
                <p id="changelog-sub" class="text-muted-foreground text-xs">
                  Read from vaultlint's changelog on GitHub.
                </p>
              </div>
            </div>
            <button
              hlmBtn
              type="button"
              variant="ghost"
              size="icon-sm"
              class="touch-target shrink-0"
              aria-label="Close changelog"
              (click)="close()"
            >
              <ng-icon name="matCloseRound" class="size-4" aria-hidden="true" />
            </button>
          </div>

          <search
            aria-label="Filter changelog"
            class="flex flex-col gap-2.5 sm:flex-row sm:items-center"
          >
            <app-search-box
              inputId="changelog-search"
              class="flex-1"
              placeholder="Search changes"
              ariaLabel="Search the changelog"
              compact
              [value]="query()"
              (search)="query.set($event)"
            />

            @if (kinds().length >= 2) {
              <div
                class="flex flex-wrap gap-1.5"
                role="group"
                aria-label="Show only these types of change"
              >
                @for (kind of kinds(); track kind) {
                  <button
                    hlmBtn
                    type="button"
                    size="xs"
                    class="rounded-full"
                    [variant]="selectedKinds().has(kind) ? 'default' : 'outline'"
                    [attr.aria-pressed]="selectedKinds().has(kind)"
                    (click)="toggleKind(kind)"
                  >
                    {{ kindLabels[kind] }}
                  </button>
                }
              </div>
            }
          </search>
        </div>

        <div
          id="changelog-content"
          class="scroll-shadow-y flex-1 space-y-3.5 overflow-y-auto p-5"
          tabindex="0"
          role="region"
          aria-label="Release notes"
          [attr.aria-busy]="loading()"
        >
          @if (loading()) {
            <p class="sr-only" role="status">Loading the changelog…</p>
            @for (item of [0, 1]; track item) {
              <div class="border-border/80 space-y-2.5 rounded-xl border p-5" aria-hidden="true">
                <hlm-skeleton class="h-5 w-32" />
                <hlm-skeleton class="h-3.5 w-full" />
                <hlm-skeleton class="h-3.5 w-4/5" />
              </div>
            }
          } @else if (errorMessage()) {
            <div id="changelog-error" hlmAlert variant="destructive" class="rounded-xl">
              <h3 hlmAlertTitle>Could not load the changelog</h3>
              <p hlmAlertDescription>{{ errorMessage() }}</p>
              <div class="col-start-2 mt-2 flex flex-wrap gap-2">
                <button hlmBtn type="button" size="sm" (click)="reload()">Try again</button>
                <a
                  hlmBtn
                  variant="outline"
                  size="sm"
                  [href]="changelogPageUrl"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open it on GitHub
                </a>
              </div>
            </div>
          } @else {
            @if (shownReleases().length >= 2) {
              <nav class="flex flex-wrap gap-1.5 pb-0.5" aria-label="Jump to a release">
                @for (release of shownReleases(); track release.version; let i = $index) {
                  <button
                    hlmBtn
                    type="button"
                    variant="outline"
                    size="xs"
                    class="rounded-full font-mono tabular-nums"
                    [attr.aria-label]="'Jump to version ' + release.version"
                    (click)="jumpTo(i)"
                  >
                    v{{ release.version }}
                  </button>
                }
              </nav>
            }

            @for (message of statusMessages(); track message) {
              <p
                class="border-border/70 bg-muted/50 text-muted-foreground rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed"
                role="status"
              >
                {{ message }}
              </p>
            }

            @if (shownReleases().length > 0) {
              @for (release of shownReleases(); track release.version; let i = $index) {
                <details
                  [id]="'cl-release-' + i"
                  class="animated-details cl-release group bg-card overflow-hidden rounded-2xl border"
                  [open]="isFiltering() || i < openByDefault"
                >
                  <summary
                    class="hover:bg-muted/35 flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5 transition-colors [&::-webkit-details-marker]:hidden"
                  >
                    <div class="flex flex-wrap items-center gap-2">
                      <ng-icon
                        name="matKeyboardArrowDownRound"
                        class="text-muted-foreground size-4 shrink-0 -rotate-90 transition-transform duration-150 group-open:rotate-0"
                        aria-hidden="true"
                      />
                      <span
                        class="bg-muted/80 rounded-full px-2.5 py-0.5 font-mono text-xs font-semibold tabular-nums"
                      >
                        v{{ release.version }}
                      </span>
                      @if (release.date) {
                        <time
                          class="text-muted-foreground text-xs tabular-nums"
                          [attr.datetime]="release.date"
                        >
                          {{ formatDate(release.date) }}
                        </time>
                      }
                    </div>
                    <div class="flex flex-wrap items-center gap-1.5">
                      @if (newVersions().has(release.version)) {
                        <span hlmBadge variant="default" size="sm">New</span>
                      }
                      @if (release.version === currentVersion()) {
                        <span hlmBadge variant="secondary" size="sm">You are here</span>
                      }
                      <span class="text-muted-foreground text-xs tabular-nums">
                        {{ countItems(release) }}
                        {{ countItems(release) === 1 ? "change" : "changes" }}
                      </span>
                    </div>
                  </summary>

                  <div class="border-border/75 space-y-4 border-t px-5 py-4">
                    @for (section of release.sections; track section.title) {
                      <section
                        class="space-y-2"
                        [attr.data-kind]="sectionKind(section.title)"
                        [attr.aria-label]="section.title + ', version ' + release.version"
                      >
                        <h4
                          class="text-muted-foreground flex items-center gap-1.5 text-[11px] font-semibold tracking-wider uppercase"
                        >
                          <span>{{ section.title }}</span>
                          <span class="tabular-nums">({{ section.items.length }})</span>
                        </h4>
                        <ul class="space-y-2 text-sm leading-relaxed">
                          @for (item of section.items; track $index) {
                            <li class="flex items-start gap-2.5">
                              <span class="cl-bullet" aria-hidden="true"></span>
                              <div class="flex min-w-0 flex-wrap items-baseline gap-1.5">
                                @if (item.scope) {
                                  <span
                                    class="border-border/70 bg-muted/70 text-foreground rounded-md border px-1.5 py-0.5 font-mono text-[11px] font-medium"
                                  >
                                    {{ item.scope }}
                                  </span>
                                }
                                <span>{{ item.text }}</span>
                                @if (item.commits.length > 0) {
                                  <span class="inline-flex gap-1 font-mono text-xs">
                                    @for (commit of item.commits; track commit.hash) {
                                      @if (commit.url) {
                                        <a
                                          class="text-primary-readable hover:underline"
                                          [href]="commit.url"
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          [attr.aria-label]="
                                            'Commit ' + shortHash(commit.hash) + ' on GitHub'
                                          "
                                        >
                                          {{ shortHash(commit.hash) }}
                                        </a>
                                      } @else {
                                        <span class="text-muted-foreground">{{
                                          shortHash(commit.hash)
                                        }}</span>
                                      }
                                    }
                                  </span>
                                }
                              </div>
                            </li>
                          }
                        </ul>
                      </section>
                    }

                    @if (release.url) {
                      <p class="border-border/60 border-t pt-3 text-xs">
                        <a
                          class="text-primary-readable font-medium hover:underline"
                          [href]="release.url"
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Compare changes on GitHub
                        </a>
                      </p>
                    }
                  </div>
                </details>
              }
            } @else if (releases().length > 0) {
              <hlm-empty class="border-border/80 bg-muted/15 rounded-xl border border-dashed py-10">
                <div hlmEmptyHeader>
                  <div hlmEmptyTitle>No changes match.</div>
                  <div hlmEmptyDescription>Try a different word or turn off a type filter.</div>
                </div>
                <div hlmEmptyContent>
                  <button hlmBtn type="button" variant="outline" size="sm" (click)="clearFilters()">
                    Clear search and filters
                  </button>
                </div>
              </hlm-empty>
            } @else {
              <hlm-empty class="border-border/80 bg-muted/15 rounded-xl border border-dashed py-10">
                <div hlmEmptyHeader>
                  <div hlmEmptyTitle>No releases yet</div>
                  <div hlmEmptyDescription>The changelog has no releases yet.</div>
                </div>
              </hlm-empty>
            }

            <p class="pt-2 text-center text-xs">
              <a
                class="text-primary-readable font-medium hover:underline"
                [href]="changelogPageUrl"
                target="_blank"
                rel="noopener noreferrer"
              >
                {{
                  releases().length > maxReleases
                    ? "See all releases on GitHub"
                    : "Open the changelog on GitHub"
                }}
              </a>
            </p>
          }
        </div>
      </div>
    </app-modal-dialog>
  `,
})
export class ChangelogDialogComponent {
  readonly currentVersion = input.required<string>();
  readonly opened = output<void>();

  private readonly storage = inject(BROWSER_STORAGE);
  private readonly modal = viewChild.required(ModalDialogComponent);

  protected readonly changelogPageUrl = CHANGELOG_PAGE_URL;
  protected readonly kindLabels = SECTION_KIND_LABELS;
  protected readonly maxReleases = MAX_RELEASES;
  protected readonly openByDefault = OPEN_BY_DEFAULT;
  protected readonly countItems = countItems;
  protected readonly sectionKind = sectionKind;
  protected readonly shortHash = shortHash;

  protected readonly releases = signal<ChangelogRelease[]>([]);
  protected readonly loading = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly note = signal<string | null>(null);
  protected readonly seenVersion = signal<string | null>(null);
  protected readonly query = signal("");
  protected readonly selectedKinds = signal<ReadonlySet<SectionKind>>(new Set());

  private requestId = 0;

  protected readonly isFiltering = computed(
    () => this.selectedKinds().size > 0 || this.query().trim() !== "",
  );

  protected readonly kinds = computed(() => presentKinds(this.releases().slice(0, MAX_RELEASES)));

  protected readonly shownReleases = computed(() =>
    filterReleases(this.releases().slice(0, MAX_RELEASES), {
      kinds: this.selectedKinds(),
      query: this.query(),
    }),
  );

  protected readonly newVersions = computed(
    () => new Set(releasesSince(this.releases(), this.seenVersion()).map((r) => r.version)),
  );

  protected readonly newCount = computed(() => this.newVersions().size);

  protected readonly badgeText = computed(() => {
    if (this.loading() || this.errorMessage()) return "";
    const count = this.newCount();
    if (count > 0 && this.seenVersion()) {
      return `${count} new since v${this.seenVersion()}`;
    }
    return this.releases().length > 0 ? "You are up to date" : "";
  });

  protected readonly statusMessages = computed(() => {
    const all = this.releases();
    const current = this.currentVersion();
    const messages: string[] = [];
    const customNote = this.note();
    if (customNote) messages.push(customNote);
    if (all.length > 0) {
      if (!findRelease(all, current)) {
        messages.push(
          `Version ${current} is not in the changelog yet, so it includes changes that have not been released.`,
        );
      } else if (isOlderThanLatest(all, current)) {
        messages.push(
          `A newer version, ${all[0]!.version}, is available. Reload the page to get it.`,
        );
      }
    }
    return messages;
  });

  open(): void {
    const current = this.currentVersion();
    this.seenVersion.set(this.safeReadStorage(CHANGELOG_READ_KEY));
    this.query.set("");
    this.selectedKinds.set(new Set());
    this.errorMessage.set(null);
    this.note.set(null);
    this.modal().open();
    this.safeWriteStorage(CHANGELOG_SEEN_KEY, current);
    this.safeWriteStorage(CHANGELOG_READ_KEY, current);
    this.opened.emit();
    void this.load();
  }

  close(): void {
    this.modal().close();
  }

  protected reload(): void {
    void this.load();
  }

  protected onClosed(): void {
    this.requestId += 1;
  }

  protected toggleKind(kind: SectionKind): void {
    const next = new Set(this.selectedKinds());
    if (next.has(kind)) next.delete(kind);
    else next.add(kind);
    this.selectedKinds.set(next);
  }

  protected clearFilters(): void {
    this.query.set("");
    this.selectedKinds.set(new Set());
  }

  protected jumpTo(index: number): void {
    const target = document.getElementById(`cl-release-${index}`) as HTMLDetailsElement | null;
    if (!target) return;
    target.open = true;
    target.scrollIntoView({ block: "start", behavior: "smooth" });
    target.querySelector<HTMLElement>("summary")?.focus({ preventScroll: true });
  }

  protected formatDate(date: string): string {
    const parsed = new Date(`${date}T00:00:00`);
    return Number.isNaN(parsed.getTime())
      ? date
      : parsed.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  }

  private async load(): Promise<void> {
    const id = ++this.requestId;
    const cached = this.readCache();
    this.errorMessage.set(null);
    if (cached) {
      this.releases.set(parseChangelog(cached.text));
      this.loading.set(false);
    } else {
      this.releases.set([]);
      this.loading.set(true);
    }

    try {
      const response = await fetch(CHANGELOG_URL, {
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        cache: "no-cache",
      });
      if (!response.ok) throw new Error(`GitHub answered ${response.status}.`);
      const text = await response.text();
      if (id !== this.requestId) return;
      this.safeWriteStorage(
        CHANGELOG_CACHE_KEY,
        JSON.stringify({ text, fetchedAt: new Date().toISOString() }),
      );
      this.releases.set(parseChangelog(text));
      this.note.set(null);
      this.loading.set(false);
    } catch (error) {
      if (id !== this.requestId) return;
      const reason =
        error instanceof Error && error.name !== "AbortError" && error.name !== "TimeoutError"
          ? error.message
          : "It took too long to answer.";
      this.loading.set(false);
      if (cached) {
        this.releases.set(parseChangelog(cached.text));
        this.note.set(
          `Could not reach GitHub (${reason.replace(/\.+$/, "")}). Showing the copy saved on ${new Date(cached.fetchedAt).toLocaleDateString()}.`,
        );
      } else {
        this.errorMessage.set(reason);
      }
    }
  }

  private readCache(): CachedChangelog | null {
    try {
      const parsed = JSON.parse(
        this.safeReadStorage(CHANGELOG_CACHE_KEY) ?? "null",
      ) as Partial<CachedChangelog> | null;
      return parsed && typeof parsed.text === "string" && typeof parsed.fetchedAt === "string"
        ? { text: parsed.text, fetchedAt: parsed.fetchedAt }
        : null;
    } catch {
      return null;
    }
  }

  private safeReadStorage(key: string): string | null {
    try {
      return this.storage.getItem(key);
    } catch {
      return null;
    }
  }

  private safeWriteStorage(key: string, value: string): void {
    try {
      this.storage.setItem(key, value);
    } catch {
      // Ignore storage quota or private-browsing errors.
    }
  }
}
