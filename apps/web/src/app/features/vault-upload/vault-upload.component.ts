import { Component, computed, input, output, signal } from "@angular/core";
import { NgIcon } from "@ng-icons/core";
import { buttonVariants, HlmButtonImports } from "@r5industries/spartan-ui/helm/button";
import { HlmCardImports } from "@r5industries/spartan-ui/helm/card";

import { parseErrorMessage } from "../../core/parse-error";
import type { VendorCliId, VendorCliProviderInfo } from "../../core/vault.models";

/** Vault exports are small; refuse anything big enough to freeze the tab while it is read. */
export const MAX_VAULT_FILE_BYTES = 200 * 1024 * 1024;

export interface VaultFilePayload {
  raw?: string | Uint8Array;
  parsed?: unknown;
  fileName: string;
}

@Component({
  selector: "app-vault-upload",
  imports: [NgIcon, ...HlmButtonImports, ...HlmCardImports],
  template: `
    @if (compact()) {
      <section
        hlmCard
        size="sm"
        [class]="
          dragOver()
            ? 'border-primary bg-primary/5 ring-primary/20 border-dashed shadow-sm ring-2 transition-all'
            : 'border-border/80 shadow-xs transition-all'
        "
        (dragover)="onDragOver($event)"
        (dragleave)="onDragLeave($event)"
        (drop)="onDrop($event)"
        aria-label="Session and vault file controls"
      >
        <div
          hlmCardContent
          class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 px-3 py-2.5 sm:px-4"
        >
          <div class="min-w-0 flex-1">
            <ng-content />
          </div>
          <div class="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <ng-content select="[slot=actions]" />
            <div
              class="sm:border-border/70 flex flex-wrap items-center gap-1.5 sm:border-l sm:pl-2.5"
            >
              <button
                hlmBtn
                variant="outline"
                size="xs"
                type="button"
                class="touch-target rounded-lg font-medium shadow-xs"
                (click)="reloadInput.click()"
              >
                <ng-icon name="matUploadFileRound" class="size-3.5" aria-hidden="true" />
                Load another vault
              </button>
              <input
                #reloadInput
                type="file"
                accept=".json,.csv,.xml,.1pux,.kdbx,.bramble,application/json,text/csv,application/xml,application/zip"
                class="sr-only"
                tabindex="-1"
                aria-hidden="true"
                (change)="onFileSelected($event)"
              />
              <button
                hlmBtn
                variant="outline"
                size="xs"
                type="button"
                class="touch-target rounded-lg font-medium shadow-xs"
                (click)="loadSample.emit()"
              >
                Reload sample
              </button>
              <button
                hlmBtn
                type="button"
                variant="outline"
                size="xs"
                class="touch-target hover:border-destructive/40 hover:bg-destructive/5 hover:text-destructive-readable rounded-lg font-medium shadow-xs"
                (click)="clearVault.emit()"
              >
                Clear
              </button>
            </div>
          </div>
        </div>
      </section>
    } @else {
      <section
        hlmCard
        size="sm"
        [class]="
          dragOver()
            ? 'landing-dropzone border-primary bg-primary/5 ring-primary/20 border-2 border-dashed ring-4 transition-all'
            : 'landing-dropzone border-2 border-dashed transition-all'
        "
        (dragover)="onDragOver($event)"
        (dragleave)="onDragLeave($event)"
        (drop)="onDrop($event)"
        aria-label="Load password manager vault"
      >
        <div
          hlmCardContent
          class="flex flex-col items-center gap-3.5 px-4 py-8 text-center sm:px-6 sm:py-10"
        >
          <div
            [class]="
              dragOver()
                ? 'landing-upload-icon-badge ring-primary/20 scale-105 ring-4 transition-transform duration-200'
                : 'landing-upload-icon-badge ring-primary/10 ring-4 transition-transform duration-200'
            "
            aria-hidden="true"
          >
            <ng-icon name="matUploadFileRound" class="landing-upload-icon" />
          </div>
          <div class="space-y-1.5">
            <h2 class="text-foreground text-base font-bold tracking-tight text-balance">
              Start with a vault export
            </h2>
            <p
              class="text-muted-foreground mx-auto max-w-prose text-sm leading-relaxed text-pretty"
            >
              Drop a file or choose one. It is read in this browser; optional AI and network checks
              only run when you start them.
            </p>
          </div>
          @if (dragOver()) {
            <p
              class="bg-primary/10 text-primary-readable ring-primary/25 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ring-1"
              role="status"
            >
              Release to load this file
            </p>
          }
          <div class="flex flex-wrap justify-center gap-2.5 pt-1">
            <label [class]="fileButtonClasses">
              Choose an export
              <input
                type="file"
                accept=".json,.csv,.xml,.1pux,.kdbx,.bramble,application/json,text/csv,application/xml,application/zip"
                aria-describedby="vault-upload-help"
                class="sr-only"
                (change)="onFileSelected($event)"
              />
            </label>
            <button
              hlmBtn
              type="button"
              variant="outline"
              class="bg-background/80 rounded-xl shadow-xs"
              (click)="loadSample.emit()"
            >
              Try the sample vault
            </button>
          </div>
          <p
            id="vault-upload-help"
            class="text-muted-foreground landing-upload-help text-xs text-pretty"
          >
            JSON, CSV, XML, and 1PUX supported. Encrypted exports are rejected; export CSV or XML
            from KeePass first.
          </p>
          <ul
            class="landing-trust-list flex flex-wrap items-center justify-center gap-2 pt-0.5"
            aria-label="Privacy guarantees"
          >
            <li
              class="border-border/70 bg-background/75 text-muted-foreground inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium shadow-xs"
            >
              <ng-icon
                name="matLockRound"
                class="text-primary-readable size-3.5"
                aria-hidden="true"
              />
              Stays in your browser
            </li>
            <li
              class="border-border/70 bg-background/75 text-muted-foreground inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium shadow-xs"
            >
              <ng-icon
                name="matShieldRound"
                class="text-primary-readable size-3.5"
                aria-hidden="true"
              />
              No account needed
            </li>
            <li
              class="border-border/70 bg-background/75 text-muted-foreground inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium shadow-xs"
            >
              <ng-icon
                name="matCheckCircleRound"
                class="text-primary-readable size-3.5"
                aria-hidden="true"
              />
              Original file untouched
            </li>
          </ul>
          @if (readableProviders().length > 0) {
            <details class="landing-cli-import animated-details">
              <summary
                class="hover:bg-muted/50 hover:text-foreground rounded-lg px-3 transition-colors"
              >
                <span>Import from a local CLI</span>
                <span class="landing-cli-count bg-muted rounded-full px-2 py-0.5 tabular-nums">
                  {{ readableProviders().length }} available
                </span>
              </summary>
              <div class="landing-cli-provider-list">
                @for (p of readableProviders(); track p.id) {
                  <button
                    hlmBtn
                    type="button"
                    variant="outline"
                    size="xs"
                    class="touch-target rounded-lg font-medium shadow-xs"
                    [disabled]="vendorBusy()"
                    [attr.aria-busy]="vendorBusy()"
                    (click)="loadVendorCli.emit(p.id)"
                  >
                    Import from {{ p.displayName }} ({{ p.binary }})
                  </button>
                }
              </div>
            </details>
          }
        </div>
      </section>
    }
  `,
})
export class VaultUploadComponent {
  protected readonly fileButtonClasses = buttonVariants({
    variant: "default",
    size: "lg",
    class:
      "landing-file-button cursor-pointer rounded-xl shadow-sm focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2",
  });

  readonly compact = input(false);
  readonly vendorProviders = input<VendorCliProviderInfo[]>([]);
  readonly vendorBusy = input(false);
  protected readonly readableProviders = computed(() =>
    this.vendorProviders().filter((p) => p.read),
  );

  readonly fileLoaded = output<VaultFilePayload>();
  readonly parseError = output<string>();
  readonly loadSample = output<void>();
  readonly clearVault = output<void>();
  readonly loadVendorCli = output<VendorCliId>();

  protected readonly dragOver = signal(false);
  private readRequestId = 0;

  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragOver.set(true);
  }

  protected onDragLeave(event: DragEvent): void {
    // Ignore leave events fired when moving between child elements of the drop zone.
    const next = event.relatedTarget as Node | null;
    if (next && (event.currentTarget as HTMLElement).contains(next)) return;
    this.dragOver.set(false);
  }

  protected async onDrop(event: DragEvent): Promise<void> {
    event.preventDefault();
    this.dragOver.set(false);
    const file = event.dataTransfer?.files?.[0];
    if (file) await this.readFile(file);
  }

  protected async onFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) await this.readFile(file);
    input.value = "";
  }

  private async readFile(file: File): Promise<void> {
    const requestId = ++this.readRequestId;
    if (file.size > MAX_VAULT_FILE_BYTES) {
      this.parseError.emit(
        `${file.name} is too large (${Math.round(file.size / 1024 / 1024)} MB). Vault exports are normally a few MB.`,
      );
      return;
    }
    try {
      // Always pass bytes: the parser detects ZIP/KDBX by magic number and decodes UTF-16 exports
      // (BOM) that `file.text()` would turn into unreadable UTF-8.
      const raw = new Uint8Array(await file.arrayBuffer());
      if (requestId !== this.readRequestId) return;
      this.fileLoaded.emit({ raw, fileName: file.name });
    } catch (err) {
      if (requestId !== this.readRequestId) return;
      this.parseError.emit(parseErrorMessage(err));
    }
  }
}
