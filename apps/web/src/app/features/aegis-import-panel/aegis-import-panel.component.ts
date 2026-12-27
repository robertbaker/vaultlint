import { Component, output, signal } from "@angular/core";
import { NgIcon, provideIcons } from "@ng-icons/core";
import {
  matCheckCircleRound,
  matKeyRound,
  matLockRound,
} from "@ng-icons/material-symbols/round";
import { HlmBadgeImports } from "@spartan-ng/helm/badge";
import { buttonVariants, HlmButtonImports } from "@spartan-ng/helm/button";
import { HlmCardImports } from "@spartan-ng/helm/card";

import { parseErrorMessage } from "../../core/parse-error";

@Component({
  selector: "app-aegis-import-panel",
  providers: [provideIcons({ matCheckCircleRound, matKeyRound, matLockRound })],
  imports: [NgIcon, ...HlmBadgeImports, ...HlmButtonImports, ...HlmCardImports],
  styles: `
    .vl-panel-card {
      border-radius: 0.75rem;
      border-color: color-mix(in oklab, var(--border) 88%, transparent);
      box-shadow: 0 1px 2px 0 color-mix(in oklab, var(--foreground) 4%, transparent);
    }
    .vl-icon-badge {
      display: inline-grid;
      place-items: center;
      width: 2rem;
      height: 2rem;
      border-radius: 0.5rem;
      background: color-mix(in oklab, var(--primary) 12%, transparent);
      color: var(--primary-text);
      border: 1px solid color-mix(in oklab, var(--primary) 22%, transparent);
      flex-shrink: 0;
    }
    .vl-dropzone {
      border-radius: 0.75rem;
      border: 1.5px dashed color-mix(in oklab, var(--border) 95%, transparent);
      background: color-mix(in oklab, var(--muted) 26%, transparent);
      transition:
        border-color 150ms ease,
        background-color 150ms ease;
    }
    .vl-dropzone:hover {
      border-color: color-mix(in oklab, var(--primary) 45%, var(--border));
      background: color-mix(in oklab, var(--primary) 4%, var(--card));
    }
    .vl-dropzone[data-drag="true"] {
      border-color: var(--primary);
      background: color-mix(in oklab, var(--primary) 8%, var(--card));
    }
    .vl-drop-icon {
      display: inline-grid;
      place-items: center;
      width: 2.75rem;
      height: 2.75rem;
      border-radius: 9999px;
      background: color-mix(in oklab, var(--primary) 11%, transparent);
      color: var(--primary-text);
      border: 1px solid color-mix(in oklab, var(--primary) 22%, transparent);
    }
    .vl-step-card {
      border-radius: 0.625rem;
      border: 1px solid color-mix(in oklab, var(--border) 78%, transparent);
      background: color-mix(in oklab, var(--muted) 22%, transparent);
    }
    .vl-privacy-strip {
      border-radius: 0.625rem;
      border: 1px solid color-mix(in oklab, var(--primary) 22%, var(--border));
      background: color-mix(in oklab, var(--primary) 5%, var(--card));
    }
  `,
  template: `
    <section
      hlmCard
      size="sm"
      [class]="
        dragOver()
          ? 'vl-panel-card border-primary bg-primary/5 ring-primary/30 ring-2 transition-colors'
          : 'vl-panel-card transition-colors'
      "
      (dragover)="onDragOver($event)"
      (dragleave)="onDragLeave($event)"
      (drop)="onDrop($event)"
    >
      <div hlmCardHeader class="border-border/60 border-b pb-3.5">
        <div class="flex items-start gap-3">
          <span class="vl-icon-badge" aria-hidden="true">
            <ng-icon name="matKeyRound" class="size-4.5" />
          </span>
          <div class="min-w-0">
            <h3 hlmCardTitle class="text-balance">Import Passkeys and FIDO Credentials</h3>
            <p hlmCardDescription class="mt-0.5 text-pretty">
              Drop or select an unencrypted JSON export containing Aegis or compatible FIDO2 passkey
              entries. Entries match by item ID or a unique username; ambiguous usernames are
              skipped.
            </p>
          </div>
        </div>
      </div>
      <div hlmCardContent class="@container space-y-4 pt-4">
        <ol class="grid gap-2.5 text-xs @md:grid-cols-3" aria-label="How FIDO import works">
          @for (step of steps; track step.title) {
            <li class="vl-step-card flex gap-2.5 p-3">
              <span
                class="bg-primary/12 text-primary-readable flex size-5.5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold tabular-nums"
                aria-hidden="true"
                >{{ $index + 1 }}</span
              >
              <span class="min-w-0">
                <strong class="block font-medium">{{ step.title }}</strong>
                <span class="text-muted-foreground mt-0.5 block text-pretty">{{
                  step.detail
                }}</span>
              </span>
            </li>
          }
        </ol>

        <div
          [attr.data-drag]="dragOver()"
          [attr.aria-busy]="importing()"
          class="vl-dropzone flex flex-col items-center gap-3 px-4 py-6 text-center @lg:flex-row @lg:justify-between @lg:px-5 @lg:text-left"
        >
          <div class="flex flex-col items-center gap-3 @lg:flex-row">
            <span class="vl-drop-icon shrink-0" aria-hidden="true">
              <ng-icon name="matKeyRound" class="size-5" />
            </span>
            <div class="space-y-1.5">
              <p class="text-sm font-medium text-balance">
                {{
                  dragOver()
                    ? "Release to import"
                    : "Drop an unencrypted Aegis or FIDO2 JSON export"
                }}
              </p>
              <div
                class="flex flex-wrap items-center justify-center gap-1.5 text-xs @lg:justify-start"
              >
                <span class="text-muted-foreground">Recognized arrays:</span>
                <span hlmBadge variant="secondary" size="sm" class="font-mono">fidoKeys</span>
                <span hlmBadge variant="secondary" size="sm" class="font-mono"
                  >fido2Credentials</span
                >
                <span hlmBadge variant="secondary" size="sm" class="font-mono">credentials</span>
                <span hlmBadge variant="secondary" size="sm" class="font-mono">keys</span>
              </div>
            </div>
          </div>
          <label [class]="fileButtonClasses">
            <ng-icon name="matKeyRound" class="size-4" aria-hidden="true" />
            Select FIDO JSON Export
            <input
              type="file"
              accept=".json,application/json"
              class="sr-only"
              (change)="onFileSelected($event)"
            />
          </label>
        </div>

        @if (importing()) {
          <p
            class="text-muted-foreground border-border/70 bg-muted/20 rounded-lg border px-3.5 py-2.5 text-xs"
            role="status"
            aria-live="polite"
          >
            Importing FIDO export…
          </p>
        }

        @if (errorMessage()) {
          <p
            class="border-destructive/40 bg-destructive/5 text-destructive-readable rounded-lg border p-3 text-sm"
            role="alert"
          >
            {{ errorMessage() }}
          </p>
        }

        @if (statusMessage()) {
          <p
            class="border-border/80 bg-muted/30 text-foreground flex items-start gap-2.5 rounded-lg border p-3 text-sm"
            role="status"
            aria-live="polite"
          >
            <ng-icon
              name="matCheckCircleRound"
              class="text-primary mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            <span>{{ statusMessage() }}</span>
          </p>
        }

        <p class="vl-privacy-strip text-muted-foreground flex items-center gap-2 px-3 py-2 text-xs">
          <ng-icon name="matLockRound" class="text-primary size-3.5 shrink-0" aria-hidden="true" />
          <span>Processed locally in your browser. Nothing is uploaded.</span>
        </p>
      </div>
    </section>
  `,
})
export class AegisImportPanelComponent {
  protected readonly fileButtonClasses = buttonVariants({
    variant: "outline",
    size: "sm",
    class:
      "bg-background min-h-10 shrink-0 cursor-pointer focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2",
  });
  readonly aegisLoaded = output<unknown>();
  readonly parseError = output<string>();
  protected readonly steps = [
    { title: "Choose a file", detail: "An unencrypted Aegis or FIDO2 JSON export." },
    { title: "Match locally", detail: "By item ID or a unique username." },
    { title: "Review and undo", detail: "Changes appear in Activity and support Undo." },
  ];
  protected readonly statusMessage = signal("");
  protected readonly errorMessage = signal("");
  protected readonly importing = signal(false);
  protected readonly dragOver = signal(false);

  setStatus(message: string): void {
    this.statusMessage.set(message);
  }

  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragOver.set(true);
  }

  protected onDragLeave(event: DragEvent): void {
    const current = event.currentTarget as HTMLElement | null;
    const related = event.relatedTarget as Node | null;
    if (!current || !related || !current.contains(related)) {
      this.dragOver.set(false);
    }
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
    if (!file) return;
    await this.readFile(file);
    input.value = "";
  }

  private async readFile(file: File): Promise<void> {
    this.importing.set(true);
    this.errorMessage.set("");
    try {
      const parsed: unknown = JSON.parse(await file.text());
      this.aegisLoaded.emit(parsed);
    } catch (err) {
      const msg = parseErrorMessage(err);
      this.errorMessage.set(msg);
      this.parseError.emit(msg);
    } finally {
      this.importing.set(false);
    }
  }
}
