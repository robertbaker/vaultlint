import { Component, computed, inject, signal } from "@angular/core";
import { NgIcon, provideIcons } from "@ng-icons/core";
import { matCloseRound, matSmartToyRound } from "@ng-icons/material-symbols/round";
import type { AssistantFabDock } from "@vaultlint/ai";

import { VaultAssistantService } from "../../core/vault-assistant.service";
import { AssistantPanelComponent } from "./assistant-panel.component";

const FAB_INSET = 20;
const FAB_SIZE = 48;
const FAB_CLEARANCE = FAB_SIZE + FAB_INSET + 12;

@Component({
  selector: "app-assistant-launcher",
  imports: [NgIcon, AssistantPanelComponent],
  providers: [provideIcons({ matCloseRound, matSmartToyRound })],
  host: { class: "contents", "(window:keydown)": "onShortcut($event)" },
  template: `
    @if (assistant.open()) {
      <app-assistant-panel
        id="vl-assistant-panel"
        class="border-border/80 ring-border/40 bg-background/95 fixed z-40 h-[min(40rem,calc(100dvh-7rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px)))] w-[min(27rem,calc(100dvw-2rem))] shadow-2xl ring-1 shadow-black/20 backdrop-blur-xl max-sm:inset-x-2 max-sm:top-[max(0.5rem,env(safe-area-inset-top,0px))] max-sm:bottom-[calc(5rem+env(safe-area-inset-bottom,0px))] max-sm:h-auto max-sm:w-auto dark:shadow-black/50"
        [style.left.px]="panelPlacement().left"
        [style.right.px]="panelPlacement().right"
        [style.top.px]="panelPlacement().top"
        [style.bottom.px]="panelPlacement().bottom"
        (closed)="assistant.open.set(false)"
      />
    }
    @if (assistant.prefs().showFab) {
      <button
        type="button"
        class="bg-primary text-primary-foreground hover:bg-primary/90 ring-primary-foreground/15 shadow-primary/25 hover:shadow-primary/35 focus-visible:ring-ring/50 focus-visible:ring-offset-background fixed z-40 hidden size-12 cursor-pointer items-center justify-center rounded-full shadow-lg ring-1 transition-[transform,box-shadow,background-color] duration-150 hover:shadow-xl focus-visible:ring-3 focus-visible:ring-offset-2 focus-visible:outline-none active:scale-95 sm:flex"
        [style.left.px]="fabPlacement().left"
        [style.right.px]="fabPlacement().right"
        [style.top.px]="fabPlacement().top"
        [style.bottom.px]="fabPlacement().bottom"
        [attr.aria-expanded]="assistant.open()"
        aria-controls="vl-assistant-panel"
        aria-label="Toggle Vault AI Chat Assistant (Alt+A)"
        aria-keyshortcuts="Alt+A"
        title="Vault AI Chat Assistant (Alt+A)"
        (pointerdown)="onPointerDown($event)"
        (pointermove)="onPointerMove($event)"
        (pointerup)="onPointerUp($event)"
        (keydown)="onFabKeydown($event)"
        (click)="onFabClick()"
      >
        <ng-icon
          [name]="assistant.open() ? 'matCloseRound' : 'matSmartToyRound'"
          size="22"
          aria-hidden="true"
        />
      </button>
    }
  `,
})
export class AssistantLauncherComponent {
  protected readonly assistant = inject(VaultAssistantService);

  private dragStart: { x: number; y: number } | null = null;
  private dragged = signal(false);

  protected readonly fabPlacement = computed(() => {
    const dock = this.assistant.prefs().fabDock;
    if (!dock) return { left: null, right: FAB_INSET, top: null, bottom: FAB_INSET };
    const vw = globalThis.innerWidth || 1280;
    const vh = globalThis.innerHeight || 800;
    const maxW = Math.max(FAB_INSET, vw - FAB_SIZE - FAB_INSET);
    const maxH = Math.max(FAB_INSET, vh - FAB_SIZE - FAB_INSET);
    if (dock.edge === "left") {
      return {
        left: FAB_INSET,
        right: null,
        top: Math.round(FAB_INSET + (maxH - FAB_INSET) * dock.offset),
        bottom: null,
      };
    }
    if (dock.edge === "right") {
      return {
        left: null,
        right: FAB_INSET,
        top: Math.round(FAB_INSET + (maxH - FAB_INSET) * dock.offset),
        bottom: null,
      };
    }
    if (dock.edge === "top") {
      return {
        left: Math.round(FAB_INSET + (maxW - FAB_INSET) * dock.offset),
        right: null,
        top: FAB_INSET,
        bottom: null,
      };
    }
    return {
      left: Math.round(FAB_INSET + (maxW - FAB_INSET) * dock.offset),
      right: null,
      top: null,
      bottom: FAB_INSET,
    };
  });

  protected readonly panelPlacement = computed(() => {
    const dock = this.assistant.prefs().showFab ? this.assistant.prefs().fabDock : null;
    if (!dock) return { left: null, right: FAB_INSET, top: null, bottom: FAB_CLEARANCE };
    const vertical = dock.edge === "left" || dock.edge === "right";
    const leftSide = dock.edge === "left" || (!vertical && dock.offset < 0.5);
    const topSide = dock.edge === "top" || (vertical && dock.offset < 0.5);
    const sideGap = vertical ? FAB_CLEARANCE : FAB_INSET;
    const endGap = vertical ? FAB_INSET : FAB_CLEARANCE;
    return {
      left: leftSide ? sideGap : null,
      right: leftSide ? null : sideGap,
      top: topSide ? endGap : null,
      bottom: topSide ? null : endGap,
    };
  });

  protected onShortcut(event: KeyboardEvent): void {
    if (!event.altKey || event.ctrlKey || event.metaKey || event.code !== "KeyA") return;
    event.preventDefault();
    this.assistant.toggle();
  }

  protected onPointerDown(event: PointerEvent): void {
    if (event.button !== 0) return;
    this.dragStart = { x: event.clientX, y: event.clientY };
    this.dragged.set(false);
    (event.currentTarget as HTMLElement | null)?.setPointerCapture?.(event.pointerId);
  }

  protected onPointerMove(event: PointerEvent): void {
    if (!this.dragStart) return;
    const dx = event.clientX - this.dragStart.x;
    const dy = event.clientY - this.dragStart.y;
    if (Math.hypot(dx, dy) > 6) {
      this.dragged.set(true);
    }
  }

  protected onPointerUp(event: PointerEvent): void {
    if (!this.dragStart) return;
    const wasDragged = this.dragged();
    this.dragStart = null;
    if (!wasDragged) return;

    const vw = globalThis.innerWidth || 1280;
    const vh = globalThis.innerHeight || 800;
    const x = Math.min(Math.max(event.clientX, 0), vw);
    const y = Math.min(Math.max(event.clientY, 0), vh);
    const distances: Array<{ edge: AssistantFabDock["edge"]; d: number; offset: number }> = [
      { edge: "left", d: x, offset: y / vh },
      { edge: "right", d: vw - x, offset: y / vh },
      { edge: "top", d: y, offset: x / vw },
      { edge: "bottom", d: vh - y, offset: x / vw },
    ];
    distances.sort((a, b) => a.d - b.d);
    const nearest = distances[0]!;
    this.assistant.updatePrefs({
      fabDock: { edge: nearest.edge, offset: Math.min(1, Math.max(0, nearest.offset)) },
    });
  }

  protected onFabKeydown(event: KeyboardEvent): void {
    if (!event.altKey) return;
    const map: Record<string, AssistantFabDock> = {
      ArrowLeft: { edge: "left", offset: 0.92 },
      ArrowRight: { edge: "right", offset: 0.92 },
      ArrowUp: { edge: "top", offset: 0.92 },
      ArrowDown: { edge: "bottom", offset: 0.92 },
    };
    const next = map[event.key];
    if (!next) return;
    event.preventDefault();
    this.assistant.updatePrefs({ fabDock: next });
  }

  protected onFabClick(): void {
    if (this.dragged()) {
      this.dragged.set(false);
      return;
    }
    this.assistant.toggle();
  }
}
