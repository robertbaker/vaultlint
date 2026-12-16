import { Component, output, signal } from "@angular/core";
import { NgIcon } from "@ng-icons/core";
import { HlmBadgeImports } from "@spartan-ng/helm/badge";
import { buttonVariants, HlmButtonImports } from "@spartan-ng/helm/button";
import { HlmCardImports } from "@spartan-ng/helm/card";

import { parseErrorMessage } from "../../core/parse-error";

@Component({
  selector: "app-aegis-import-panel",
  imports: [NgIcon, ...HlmBadgeImports, ...HlmButtonImports, ...HlmCardImports],
  template: `
    <section
      hlmCard
      size="sm"
      [class]="
        dragOver()
          ? 'border-primary bg-primary/5 ring-primary/30 ring-2 transition-colors'
          : 'transition-colors'
      "
      (dragover)="onDragOver($event)"
      (dragleave)="dragOver.set(false)"
      (drop)="onDrop($event)"
    >
      <div hlmCardHeader>
        <h3 hlmCardTitle>Import Passkeys and FIDO Credentials</h3>
        <p hlmCardDescription>
          Drop or select an unencrypted JSON export containing Aegis or compatible FIDO2 passkey
          entries. Entries match by item ID or a unique username; ambiguous usernames are skipped.
        </p>
      </div>
      <div hlmCardContent class="space-y-3">
        <p class="text-muted-foreground text-xs">
          Processed locally in your browser. Nothing is uploaded.
        </p>
        <div
          [class.border-primary]="dragOver()"
          class="border-border bg-muted/20 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed p-3.5"
        >
          <div class="flex flex-wrap items-center gap-1.5 text-xs">
            <span class="text-muted-foreground">
              {{ dragOver() ? "Release to import" : "Recognized arrays:" }}
            </span>
            <span hlmBadge variant="secondary" size="sm">fidoKeys</span>
            <span hlmBadge variant="secondary" size="sm">fido2Credentials</span>
            <span hlmBadge variant="secondary" size="sm">credentials</span>
            <span hlmBadge variant="secondary" size="sm">keys</span>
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

        @if (statusMessage()) {
          <p
            class="text-foreground bg-muted/40 flex items-start gap-2 rounded-md border p-2.5 text-sm"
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
      </div>
    </section>
  `,
})
export class AegisImportPanelComponent {
  protected readonly fileButtonClasses = buttonVariants({
    variant: "outline",
    size: "sm",
    class: "cursor-pointer focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2",
  });
  readonly aegisLoaded = output<unknown>();
  readonly parseError = output<string>();
  protected readonly statusMessage = signal("");
  protected readonly dragOver = signal(false);

  setStatus(message: string): void {
    this.statusMessage.set(message);
  }

  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragOver.set(true);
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
    try {
      const parsed: unknown = JSON.parse(await file.text());
      this.aegisLoaded.emit(parsed);
    } catch (err) {
      this.parseError.emit(parseErrorMessage(err));
    }
  }
}
