import { Component, type ElementRef, input, output, viewChild } from "@angular/core";
import { NgIcon } from "@ng-icons/core";
import { HlmButtonImports } from "@r5industries/spartan-ui/helm/button";

import type { ToastItem } from "../../core/vault.models";

@Component({
  selector: "app-toast-region",
  imports: [NgIcon, ...HlmButtonImports],
  template: `
    <div
      #toastContainer
      role="region"
      aria-label="Notifications"
      aria-live="polite"
      class="pointer-events-none fixed right-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] left-3 z-50 flex flex-col items-end gap-2 md:right-4 md:bottom-4 md:left-auto md:items-end"
      (pointerenter)="setPointerInside(true)"
      (pointerleave)="setPointerInside(false)"
      (focusin)="setFocusInside(true)"
      (focusout)="onFocusOut($event)"
    >
      @for (t of toasts(); track t.id) {
        <div
          class="toast-entry border-border bg-card text-card-foreground border-s-primary pointer-events-auto flex max-w-full items-center gap-3 rounded-xl border border-s-4 px-4 py-3 text-sm shadow-lg sm:max-w-md"
          [attr.data-tone]="isError(t.message) ? 'error' : 'info'"
          [attr.role]="isError(t.message) ? 'alert' : null"
          [attr.aria-live]="isError(t.message) ? 'assertive' : null"
        >
          <ng-icon
            [name]="isError(t.message) ? 'matWarningRound' : 'matCheckCircleRound'"
            class="toast-icon size-5 shrink-0"
            aria-hidden="true"
          />
          <span class="min-w-0 leading-snug break-words">{{ t.message }}</span>
          <button
            hlmBtn
            variant="ghost"
            size="icon-xs"
            class="touch-target"
            (click)="dismiss.emit(t.id)"
            aria-label="Close notification"
          >
            <ng-icon name="matCloseRound" class="size-3.5" aria-hidden="true" />
          </button>
        </div>
      }
    </div>
  `,
})
export class ToastRegionComponent {
  readonly toasts = input.required<ToastItem[]>();
  readonly dismiss = output<number>();
  readonly pausedChange = output<boolean>();

  private readonly toastContainer = viewChild<ElementRef<HTMLElement>>("toastContainer");
  private pointerInside = false;
  private focusInside = false;

  protected isError(message: string): boolean {
    return /\b(fail(ed|ure)?|error|could not|unable|invalid|rejected|too large)\b/i.test(message);
  }

  protected setPointerInside(inside: boolean): void {
    const wasPaused = this.pointerInside || this.focusInside;
    this.pointerInside = inside;
    const isPaused = this.pointerInside || this.focusInside;
    if (wasPaused !== isPaused) this.pausedChange.emit(isPaused);
  }

  protected setFocusInside(inside: boolean): void {
    const wasPaused = this.pointerInside || this.focusInside;
    this.focusInside = inside;
    const isPaused = this.pointerInside || this.focusInside;
    if (wasPaused !== isPaused) this.pausedChange.emit(isPaused);
  }

  protected onFocusOut(event: FocusEvent): void {
    const container = this.toastContainer()?.nativeElement;
    const nextTarget = event.relatedTarget as Node | null;
    if (container && nextTarget && container.contains(nextTarget)) return;
    this.setFocusInside(false);
  }
}
