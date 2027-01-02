import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  type ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from "@angular/core";
import { NgIcon } from "@ng-icons/core";
import { HlmBadgeImports } from "@r5industries/spartan-ui/helm/badge";
import { HlmButtonImports } from "@r5industries/spartan-ui/helm/button";
import { HlmButtonGroupImports } from "@r5industries/spartan-ui/helm/button-group";
import { HlmNativeSelectImports } from "@r5industries/spartan-ui/helm/native-select";
import { BRAND_LINKS } from "@vaultlint/brand";
import type { VaultFormatId } from "@vaultlint/vault-formats";
import { VAULT_FORMATS } from "@vaultlint/vault-formats/metadata";

import type { ThemeMode } from "../../core/vault.models";

@Component({
  selector: "app-vault-header",
  imports: [
    NgIcon,
    ...HlmBadgeImports,
    ...HlmButtonImports,
    ...HlmButtonGroupImports,
    ...HlmNativeSelectImports,
  ],
  template: `
    <header
      #headerEl
      class="app-header"
      [class.app-header-hidden]="navigationHidden()"
      [attr.inert]="navigationHidden() ? '' : null"
    >
      @if (!hasVault()) {
        <div class="glass-nav landing-nav">
          <a
            class="landing-brand group focus-visible:ring-ring rounded-full pr-1.5 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
            href="#main-content"
            aria-label="vaultlint home"
          >
            <img
              class="landing-brand-mark shrink-0 transition-transform duration-150 group-hover:scale-[1.04]"
              src="favicon.svg"
              alt=""
            />
            <span>vault<span class="landing-brand-accent">lint</span></span>
          </a>
          <nav aria-label="Main navigation" class="landing-nav-links hidden md:flex">
            <a
              href="#feature-highlights"
              class="hover:bg-muted/60 focus-visible:ring-ring rounded-full px-2.5 py-1 transition-colors focus-visible:ring-2 focus-visible:outline-none"
            >
              Features
            </a>
            <a
              href="#how-it-works"
              class="hover:bg-muted/60 focus-visible:ring-ring rounded-full px-2.5 py-1 transition-colors focus-visible:ring-2 focus-visible:outline-none"
            >
              How it works
            </a>
            <a
              href="#privacy-note"
              class="hover:bg-muted/60 focus-visible:ring-ring rounded-full px-2.5 py-1 transition-colors focus-visible:ring-2 focus-visible:outline-none"
            >
              Privacy
            </a>
            <a
              [href]="docsUrl"
              target="_blank"
              rel="noopener"
              class="hover:bg-muted/60 focus-visible:ring-ring rounded-full px-2.5 py-1 transition-colors focus-visible:ring-2 focus-visible:outline-none"
            >
              Docs
            </a>
          </nav>
          <div class="landing-nav-end">
            <span
              class="landing-version border-border/70 bg-muted/40 hidden rounded-full border px-2 py-0.5 tabular-nums lg:inline-flex"
            >
              v{{ version() }}
            </span>
            <button
              hlmBtn
              type="button"
              variant="ghost"
              size="sm"
              class="rounded-full"
              aria-haspopup="dialog"
              (click)="startTour.emit()"
            >
              <span class="sr-only sm:not-sr-only">Quick tour</span>
              <span class="sm:hidden" aria-hidden="true">Tour</span>
            </button>
            <button
              hlmBtn
              type="button"
              variant="ghost"
              size="sm"
              class="touch-target rounded-full sm:hidden"
              aria-label="Open Vault AI Chat Assistant"
              title="Vault AI Chat Assistant"
              (click)="openAssistant.emit()"
            >
              <ng-icon name="matSmartToyRound" class="size-4" aria-hidden="true" />
            </button>
            <button
              hlmBtn
              type="button"
              variant="ghost"
              size="sm"
              class="rounded-full max-md:hidden"
              data-open-changelog
              (click)="openChangelog.emit()"
            >
              What’s new<span class="sr-only"> in v{{ version() }}</span>
            </button>
            <button
              hlmBtn
              type="button"
              variant="ghost"
              size="sm"
              class="theme-toggle-btn touch-target rounded-full"
              [attr.aria-label]="themeToggleLabel()"
              [attr.title]="themeToggleLabel()"
              (click)="onToggleTheme()"
            >
              <ng-icon
                name="matLightModeRound"
                class="theme-icon-light size-4"
                aria-hidden="true"
              />
              <ng-icon name="matDarkModeRound" class="theme-icon-dark size-4" aria-hidden="true" />
            </button>
            <span class="bg-border/70 hidden h-5 w-px sm:inline-block" aria-hidden="true"></span>
            <a
              hlmBtn
              variant="outline"
              size="sm"
              class="rounded-full shadow-xs"
              href="#upload-vault"
            >
              <span class="sr-only sm:not-sr-only">Import vault</span>
              <span class="sm:hidden" aria-hidden="true">Import</span>
            </a>
            <button
              hlmBtn
              type="button"
              variant="ghost"
              size="icon-sm"
              class="touch-target rounded-full md:hidden"
              popovertarget="landing-mobile-menu"
              aria-label="Open menu"
            >
              <ng-icon name="matMenuRound" class="size-4" aria-hidden="true" />
            </button>
            <div
              #landingMenu
              id="landing-mobile-menu"
              popover="auto"
              class="anchored-popover w-64 space-y-2.5 p-2.5 shadow-xl md:hidden"
            >
              <div class="space-y-1">
                <p
                  class="text-muted-foreground px-2.5 pt-0.5 text-xs font-semibold tracking-wider uppercase"
                >
                  Explore
                </p>
                <nav aria-label="Landing menu links" class="grid gap-0.5">
                  <a
                    hlmBtn
                    variant="ghost"
                    size="sm"
                    class="touch-target justify-start rounded-lg"
                    href="#feature-highlights"
                    (click)="closeLandingMenu()"
                  >
                    Features
                  </a>
                  <a
                    hlmBtn
                    variant="ghost"
                    size="sm"
                    class="touch-target justify-start rounded-lg"
                    href="#how-it-works"
                    (click)="closeLandingMenu()"
                  >
                    How it works
                  </a>
                  <a
                    hlmBtn
                    variant="ghost"
                    size="sm"
                    class="touch-target justify-start rounded-lg"
                    href="#privacy-note"
                    (click)="closeLandingMenu()"
                  >
                    Privacy
                  </a>
                  <a
                    hlmBtn
                    variant="ghost"
                    size="sm"
                    class="touch-target justify-start rounded-lg"
                    [href]="docsUrl"
                    target="_blank"
                    rel="noopener"
                    (click)="closeLandingMenu()"
                  >
                    Documentation
                  </a>
                </nav>
              </div>
              <div class="border-border border-t pt-2.5">
                <button
                  hlmBtn
                  type="button"
                  variant="outline"
                  size="sm"
                  class="touch-target w-full justify-start rounded-lg"
                  (click)="onMobileChangelogClick()"
                >
                  <ng-icon name="matCampaignRound" class="size-4" aria-hidden="true" />
                  What’s new
                </button>
              </div>
              <div class="border-border flex items-center justify-between border-t pt-2">
                <span class="text-muted-foreground text-xs font-medium">vaultlint</span>
                <span class="text-muted-foreground text-xs tabular-nums">v{{ version() }}</span>
              </div>
            </div>
          </div>
        </div>
      } @else {
        <div class="glass-nav glass-nav-app">
          <div class="flex min-w-0 items-center gap-2.5">
            <img class="landing-brand-mark size-7 shrink-0" src="favicon.svg" alt="" />
            <div class="flex min-w-0 items-center gap-2">
              <span class="text-base leading-tight font-extrabold tracking-[-0.04em] sm:text-lg">
                vault<span class="landing-brand-accent">lint</span>
              </span>
              @if (sourceFormatName()) {
                <span
                  hlmBadge
                  variant="secondary"
                  class="border-border/70 hidden max-w-36 truncate rounded-full border px-2 py-0.5 text-xs font-medium sm:inline-flex"
                >
                  {{ sourceFormatName() }}
                </span>
              }
            </div>
          </div>

          <div class="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <hlm-button-group class="shadow-xs">
              <button
                hlmBtn
                variant="outline"
                size="sm"
                [disabled]="!canUndo()"
                (click)="undo.emit()"
                aria-keyshortcuts="Control+Z Meta+Z"
                title="Undo (Ctrl+Z)"
              >
                <ng-icon name="matUndoRound" class="size-4" aria-hidden="true" />
                <span class="sr-only sm:not-sr-only">Undo</span>
              </button>
              <button
                hlmBtn
                variant="outline"
                size="sm"
                [disabled]="!canRedo()"
                (click)="redo.emit()"
                aria-keyshortcuts="Control+Y Meta+Shift+Z"
                title="Redo (Ctrl+Y)"
              >
                <ng-icon name="matRedoRound" class="size-4" aria-hidden="true" />
                <span class="sr-only sm:not-sr-only">Redo</span>
              </button>
            </hlm-button-group>

            <span class="bg-border/70 hidden h-5 w-px md:inline-block" aria-hidden="true"></span>

            <div class="flex items-center gap-1.5">
              <hlm-native-select
                size="sm"
                class="hidden max-w-48 min-w-0 md:inline-block"
                selectClass="border-border/80 bg-background/80 rounded-lg text-xs font-medium shadow-xs transition-colors hover:bg-muted/40"
                [value]="exportFormat()"
                (valueChange)="onExportFormatSelected($event)"
                aria-label="Export format"
              >
                @for (fmt of formats; track fmt.id) {
                  <option hlmNativeSelectOption [value]="fmt.id">{{ fmt.name }}</option>
                }
              </hlm-native-select>

              <button
                #exportVaultButton
                hlmBtn
                variant="default"
                size="sm"
                class="font-semibold shadow-xs"
                data-export-vault
                (click)="exportVault.emit()"
              >
                <ng-icon name="matDownloadRound" class="size-4" aria-hidden="true" />
                <span class="sm:hidden" aria-hidden="true">Export</span>
                <span class="sr-only sm:not-sr-only">Export vault</span>
                <span
                  class="text-xs font-semibold max-[22.5rem]:hidden md:hidden"
                  aria-hidden="true"
                >
                  · {{ exportFormatShortLabel() }}
                </span>
              </button>
            </div>

            <button
              hlmBtn
              type="button"
              variant="ghost"
              size="sm"
              class="touch-target rounded-full sm:hidden"
              aria-label="Open Vault AI Chat Assistant"
              title="Vault AI Chat Assistant"
              (click)="openAssistant.emit()"
            >
              <ng-icon name="matSmartToyRound" class="size-4" aria-hidden="true" />
            </button>

            @if (pushLabel()) {
              <button
                hlmBtn
                variant="outline"
                size="sm"
                class="shadow-xs max-sm:hidden"
                [disabled]="vendorBusy()"
                (click)="pushToVendor.emit()"
              >
                {{ vendorBusy() ? "Pushing..." : pushLabel() }}
              </button>
            }

            <span class="bg-border/70 hidden h-5 w-px sm:inline-block" aria-hidden="true"></span>

            <button
              hlmBtn
              type="button"
              variant="ghost"
              size="sm"
              class="theme-toggle-btn rounded-full max-sm:hidden"
              [attr.aria-label]="themeToggleLabel()"
              [attr.title]="themeToggleLabel()"
              (click)="onToggleTheme()"
            >
              <ng-icon
                name="matLightModeRound"
                class="theme-icon-light size-4"
                aria-hidden="true"
              />
              <ng-icon name="matDarkModeRound" class="theme-icon-dark size-4" aria-hidden="true" />
            </button>

            <button
              hlmBtn
              type="button"
              variant="outline"
              size="sm"
              class="touch-target relative shadow-xs"
              popovertarget="workspace-more-popover"
              aria-label="More workspace options"
            >
              <ng-icon name="matMoreHorizRound" class="size-4" aria-hidden="true" />
              <span class="sr-only sm:not-sr-only">More</span>
              @if (hasNewChangelog()) {
                <span
                  class="bg-primary ring-background absolute -top-0.5 -right-0.5 size-2.5 rounded-full ring-2"
                  aria-hidden="true"
                ></span>
              }
            </button>

            <div
              #morePopover
              id="workspace-more-popover"
              popover="auto"
              class="anchored-popover w-76 p-3 shadow-xl"
            >
              <div class="grid gap-3">
                @if (pushLabel()) {
                  <button
                    hlmBtn
                    variant="outline"
                    size="sm"
                    class="touch-target w-full justify-start rounded-lg sm:hidden"
                    [disabled]="vendorBusy()"
                    (click)="onPushToVendorClick()"
                  >
                    {{ vendorBusy() ? "Pushing..." : pushLabel() }}
                  </button>
                }

                <div class="grid gap-2">
                  <p class="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
                    Preferences
                  </p>
                  <label class="grid gap-1 text-xs font-medium md:hidden">
                    Export format
                    <hlm-native-select
                      size="sm"
                      class="w-full"
                      selectClass="rounded-lg text-xs"
                      [value]="exportFormat()"
                      (valueChange)="onExportFormatSelected($event)"
                      aria-label="Target export format"
                    >
                      @for (fmt of formats; track fmt.id) {
                        <option hlmNativeSelectOption [value]="fmt.id">{{ fmt.name }}</option>
                      }
                    </hlm-native-select>
                  </label>

                  <label class="grid gap-1 text-xs font-medium">
                    Color theme
                    <hlm-native-select
                      size="sm"
                      class="w-full"
                      selectClass="rounded-lg text-xs"
                      [value]="theme()"
                      (valueChange)="onThemeSelected($event)"
                      aria-label="Color theme"
                    >
                      <option hlmNativeSelectOption value="auto">System</option>
                      <option hlmNativeSelectOption value="light">Light</option>
                      <option hlmNativeSelectOption value="dark">Dark</option>
                    </hlm-native-select>
                  </label>
                </div>

                <div class="border-border grid gap-1 border-t pt-2.5">
                  <p
                    class="text-muted-foreground px-1 pb-0.5 text-xs font-semibold tracking-wider uppercase"
                  >
                    Actions
                  </p>
                  <button
                    hlmBtn
                    type="button"
                    variant="ghost"
                    size="sm"
                    class="touch-target justify-start rounded-lg"
                    (click)="onCompareFormatsClick()"
                  >
                    <ng-icon name="matCompareArrowsRound" class="size-4" aria-hidden="true" />
                    Compare export formats
                  </button>
                  <button
                    hlmBtn
                    type="button"
                    variant="ghost"
                    size="sm"
                    class="touch-target justify-start rounded-lg"
                    (click)="onExportReportClick()"
                  >
                    <ng-icon name="matDownloadRound" class="size-4" aria-hidden="true" />
                    Export audit report
                  </button>
                  <button
                    hlmBtn
                    type="button"
                    variant="ghost"
                    size="sm"
                    class="touch-target justify-start rounded-lg"
                    aria-haspopup="dialog"
                    (click)="onStartTourClick()"
                  >
                    <ng-icon name="matHelpRound" class="size-4" aria-hidden="true" />
                    Quick tour
                  </button>
                  <button
                    hlmBtn
                    type="button"
                    variant="ghost"
                    size="sm"
                    class="touch-target justify-between rounded-lg"
                    data-open-changelog
                    (click)="onOpenChangelogClick()"
                  >
                    <span class="inline-flex items-center gap-1.5">
                      <ng-icon name="matCampaignRound" class="size-4" aria-hidden="true" />
                      What’s new<span class="sr-only"> in v{{ version() }}</span>
                    </span>
                    @if (hasNewChangelog()) {
                      <span hlmBadge variant="default" class="rounded-full px-1.5 py-0 text-xs">
                        New<span class="sr-only"> changes available</span>
                      </span>
                    }
                  </button>
                </div>

                <div class="border-border grid grid-cols-2 gap-1.5 border-t pt-2.5">
                  <a
                    hlmBtn
                    variant="outline"
                    size="sm"
                    class="touch-target justify-center rounded-lg"
                    [href]="docsUrl"
                    target="_blank"
                    rel="noopener"
                    (click)="closeMorePopover()"
                  >
                    Docs
                  </a>
                  <a
                    hlmBtn
                    variant="outline"
                    size="sm"
                    class="touch-target justify-center rounded-lg"
                    [href]="bugReportUrl"
                    target="_blank"
                    rel="noopener noreferrer"
                    (click)="closeMorePopover()"
                  >
                    Report bug
                  </a>
                </div>

                <div
                  class="border-border/70 bg-muted/40 text-muted-foreground space-y-1 rounded-lg border px-2.5 py-2 text-xs"
                >
                  <div class="text-foreground flex items-center justify-between gap-2 font-medium">
                    <span class="truncate">Source: {{ sourceFormatName() }}</span>
                    <span class="text-muted-foreground shrink-0 tabular-nums">
                      v{{ version() }}
                    </span>
                  </div>
                  <p class="leading-relaxed text-pretty">
                    Vault data stays in browser memory. Network checks run only when you start them.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      }
    </header>
  `,
})
export class VaultHeaderComponent {
  protected readonly docsUrl = BRAND_LINKS.docs;
  protected readonly bugReportUrl = `${BRAND_LINKS.repository}/issues/new`;
  private readonly destroyRef = inject(DestroyRef);
  private readonly headerEl = viewChild<ElementRef<HTMLElement>>("headerEl");
  private readonly morePopover = viewChild<ElementRef<HTMLElement>>("morePopover");
  private readonly landingMenu = viewChild<ElementRef<HTMLElement>>("landingMenu");
  private readonly exportVaultButton =
    viewChild<ElementRef<HTMLButtonElement>>("exportVaultButton");
  protected readonly navigationHidden = signal(false);

  constructor() {
    afterNextRender(() => {
      let previousY = window.scrollY;
      let frame = 0;
      const handleScroll = () => {
        if (frame) return;
        frame = requestAnimationFrame(() => {
          frame = 0;
          const currentY = window.scrollY;
          const delta = currentY - previousY;
          const header = this.headerEl()?.nativeElement;
          const popoverOpen =
            this.isPopoverOpen(this.morePopover()?.nativeElement) ||
            this.isPopoverOpen(this.landingMenu()?.nativeElement);

          if (currentY <= 80 || delta < -5 || popoverOpen) {
            this.navigationHidden.set(false);
          } else if (delta > 5 && !header?.contains(document.activeElement)) {
            this.navigationHidden.set(true);
          }

          previousY = currentY;
        });
      };

      window.addEventListener("scroll", handleScroll, { passive: true });
      this.destroyRef.onDestroy(() => {
        window.removeEventListener("scroll", handleScroll);
        if (frame) cancelAnimationFrame(frame);
      });
    });
  }

  readonly canUndo = input.required<boolean>();
  readonly canRedo = input.required<boolean>();
  readonly hasVault = input.required<boolean>();
  readonly theme = input.required<ThemeMode>();
  readonly version = input<string>("1.0.0");
  readonly hasNewChangelog = input<boolean>(false);
  readonly sourceFormatName = input<string>("");
  readonly exportFormat = input<VaultFormatId>("bitwarden-json");
  readonly pushLabel = input<string>("");
  readonly vendorBusy = input<boolean>(false);

  protected readonly formats = VAULT_FORMATS;
  protected readonly exportFormatShortLabel = computed(() => {
    const fmt = this.formats.find((f) => f.id === this.exportFormat());
    if (!fmt) return this.exportFormat().toUpperCase();
    const ext = fmt.extensions[0];
    return ext ? ext.replace(/^\./, "").toUpperCase() : fmt.name;
  });

  readonly undo = output<void>();
  readonly redo = output<void>();
  readonly exportVault = output<void>();
  readonly exportFormatChange = output<VaultFormatId>();
  readonly exportReport = output<void>();
  readonly compareFormats = output<void>();
  readonly themeChange = output<ThemeMode>();
  readonly openChangelog = output<void>();
  readonly openAssistant = output<void>();
  readonly startTour = output<void>();
  readonly pushToVendor = output<void>();

  protected readonly themeToggleLabel = computed(() => {
    const mode = this.theme();
    const isDark =
      mode === "dark" ||
      (mode === "auto" &&
        typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-color-scheme: dark)").matches);
    return isDark ? "Switch to light theme" : "Switch to dark theme";
  });

  private isPopoverOpen(element: HTMLElement | undefined): boolean {
    if (!element) return false;
    try {
      return element.matches(":popover-open");
    } catch {
      return false;
    }
  }

  protected closeLandingMenu(): void {
    const menu = this.landingMenu()?.nativeElement as
      | (HTMLElement & { hidePopover?: () => void })
      | undefined;
    if (menu && typeof menu.hidePopover === "function" && this.isPopoverOpen(menu)) {
      menu.hidePopover();
    }
  }

  protected closeMorePopover(): void {
    const menu = this.morePopover()?.nativeElement as
      | (HTMLElement & { hidePopover?: () => void })
      | undefined;
    if (menu && typeof menu.hidePopover === "function" && this.isPopoverOpen(menu)) {
      menu.hidePopover();
    }
  }

  protected onMobileChangelogClick(): void {
    this.closeLandingMenu();
    this.openChangelog.emit();
  }

  protected onToggleTheme(): void {
    const systemDark =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches;
    const current = this.theme();
    const currentlyDark = current === "dark" || (current === "auto" && systemDark);
    const target: "light" | "dark" = currentlyDark ? "light" : "dark";
    const systemScheme: "light" | "dark" = systemDark ? "dark" : "light";
    this.themeChange.emit(target === systemScheme ? "auto" : target);
  }

  protected onThemeSelected(value: string | null | undefined): void {
    const mode: ThemeMode = value === "light" || value === "dark" ? value : "auto";
    this.themeChange.emit(mode);
  }

  protected onExportFormatSelected(value: string | null | undefined): void {
    if (value) {
      this.exportFormatChange.emit(value as VaultFormatId);
    }
  }

  protected onExportReportClick(): void {
    this.closeMorePopover();
    this.exportReport.emit();
  }

  protected onCompareFormatsClick(): void {
    this.closeMorePopover();
    this.compareFormats.emit();
  }

  protected onStartTourClick(): void {
    this.closeMorePopover();
    this.startTour.emit();
  }

  protected onOpenChangelogClick(): void {
    this.closeMorePopover();
    this.openChangelog.emit();
  }

  protected onPushToVendorClick(): void {
    this.closeMorePopover();
    this.pushToVendor.emit();
  }

  focusExport(): void {
    this.navigationHidden.set(false);
    const header = this.headerEl()?.nativeElement;
    header?.classList.remove("app-header-hidden");
    header?.removeAttribute("inert");

    const tryFocus = (attemptsLeft: number) => {
      const target = this.exportVaultButton()?.nativeElement;
      if (!target || typeof document === "undefined") return;
      target.focus();
      if (document.activeElement !== target && attemptsLeft > 0) {
        requestAnimationFrame(() => tryFocus(attemptsLeft - 1));
      }
    };
    requestAnimationFrame(() => tryFocus(15));
  }
}
