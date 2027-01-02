import {
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  output,
  signal,
  viewChild,
} from "@angular/core";
import { NgIcon, provideIcons } from "@ng-icons/core";
import {
  matCheckCircleRound,
  matCheckRound,
  matCloseRound,
  matContentCopyRound,
  matDeleteSweepRound,
  matDownloadRound,
  matSendRound,
  matSmartToyRound,
  matStopRound,
  matTuneRound,
  matWarningRound,
} from "@ng-icons/material-symbols/round";
import { HlmBadgeImports } from "@r5industries/spartan-ui/helm/badge";
import { HlmButtonImports } from "@r5industries/spartan-ui/helm/button";
import { HlmInputImports } from "@r5industries/spartan-ui/helm/input";
import { HlmLabelImports } from "@r5industries/spartan-ui/helm/label";
import { HlmNativeSelectImports } from "@r5industries/spartan-ui/helm/native-select";
import { HlmTextareaImports } from "@r5industries/spartan-ui/helm/textarea";
import {
  AI_PROVIDER_REGISTRY,
  assistantTableFileName,
  assistantTableToCsv,
  isNonLocalAiEndpoint,
  type AiProviderId,
  type AssistantTable,
} from "@vaultlint/ai";

import { downloadBlob } from "../../core/download";
import { VaultAssistantService } from "../../core/vault-assistant.service";
import { VaultStoreService } from "../../core/vault-store.service";

const STARTER_PROMPTS_WITH_VAULT = [
  "Summarize my vault health",
  "Find duplicate items",
  "Show weak passwords",
  "Open the Lint tab",
];

const STARTER_PROMPTS_NO_VAULT = [
  "Load the sample vault",
  "Generate a strong 24-character password",
  "Which vault formats are supported?",
  "Switch to dark mode",
];

@Component({
  selector: "app-assistant-panel",
  imports: [
    NgIcon,
    ...HlmBadgeImports,
    ...HlmButtonImports,
    ...HlmInputImports,
    ...HlmLabelImports,
    ...HlmNativeSelectImports,
    ...HlmTextareaImports,
  ],
  providers: [
    provideIcons({
      matCheckCircleRound,
      matCheckRound,
      matCloseRound,
      matContentCopyRound,
      matDeleteSweepRound,
      matDownloadRound,
      matSendRound,
      matSmartToyRound,
      matStopRound,
      matTuneRound,
      matWarningRound,
    }),
  ],
  host: {
    class:
      "bg-background text-foreground border-border flex flex-col overflow-hidden rounded-2xl border shadow-2xl shadow-black/25",
    role: "dialog",
    "aria-modal": "true",
    "aria-label": "Vault Assistant",
    "(keydown.escape)": "closed.emit()",
    "(keydown)": "onHostKeydown($event)",
  },
  templateUrl: "./assistant-panel.component.html",
})
export class AssistantPanelComponent {
  protected readonly assistant = inject(VaultAssistantService);
  private readonly store = inject(VaultStoreService);
  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly previouslyFocused =
    typeof document !== "undefined" ? (document.activeElement as HTMLElement | null) : null;

  readonly closed = output<void>();

  protected readonly showSettings = signal(false);
  protected readonly draft = signal("");
  protected readonly copiedEntryId = signal<string | null>(null);
  private readonly scroller = viewChild<ElementRef<HTMLElement>>("scroller");
  private readonly composer = viewChild<ElementRef<HTMLTextAreaElement>>("composer");

  protected readonly providers = Object.values(AI_PROVIDER_REGISTRY);
  protected readonly selectedProviderMeta = computed(
    () => AI_PROVIDER_REGISTRY[this.assistant.prefs().provider],
  );
  protected readonly isNonLocalEndpoint = computed(() =>
    isNonLocalAiEndpoint(this.assistant.prefs().provider, this.assistant.prefs().baseUrl),
  );
  protected readonly starterPrompts = computed(() =>
    this.store.vaultData() ? STARTER_PROMPTS_WITH_VAULT : STARTER_PROMPTS_NO_VAULT,
  );

  constructor() {
    queueMicrotask(() => {
      const target =
        this.composer()?.nativeElement ?? this.getFocusableElements()[0] ?? this.host.nativeElement;
      target?.focus?.();
    });

    this.destroyRef.onDestroy(() => {
      if (this.previouslyFocused?.isConnected) {
        this.previouslyFocused.focus();
      }
    });

    effect(() => {
      // Re-run whenever entries or thinking state updates to keep the latest message visible.
      this.assistant.entries();
      this.assistant.thinking();
      queueMicrotask(() => {
        const el = this.scroller()?.nativeElement;
        if (el) el.scrollTop = el.scrollHeight;
      });
    });
  }

  protected onHostKeydown(event: KeyboardEvent): void {
    if (event.key !== "Tab") return;
    const focusables = this.getFocusableElements();
    if (focusables.length === 0) return;
    const first = focusables[0]!;
    const last = focusables[focusables.length - 1]!;
    const active = document.activeElement as HTMLElement | null;

    if (event.shiftKey) {
      if (active === first || !this.host.nativeElement.contains(active)) {
        event.preventDefault();
        last.focus();
      }
    } else if (active === last || !this.host.nativeElement.contains(active)) {
      event.preventDefault();
      first.focus();
    }
  }

  private getFocusableElements(): HTMLElement[] {
    const selector =
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    return Array.from(this.host.nativeElement.querySelectorAll<HTMLElement>(selector)).filter(
      (el) => el.offsetParent !== null || el === document.activeElement,
    );
  }

  protected onProviderChange(value: string | null | undefined): void {
    if (!value) return;
    if (value !== this.assistant.prefs().provider) {
      this.assistant.apiKey.set("");
      this.assistant.updatePrefs({ provider: value as AiProviderId });
    }
  }

  protected onComposerKeydown(event: KeyboardEvent): void {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      this.submit();
    }
  }

  protected submit(overrideText?: string): void {
    const text = (overrideText ?? this.draft()).trim();
    if (!text || this.assistant.busy()) return;
    if (!overrideText) this.draft.set("");
    void this.assistant.send(text);
  }

  protected async copyMessage(entryId: string, text: string): Promise<void> {
    try {
      await globalThis.navigator?.clipboard?.writeText(text);
      this.copiedEntryId.set(entryId);
      setTimeout(() => {
        if (this.copiedEntryId() === entryId) this.copiedEntryId.set(null);
      }, 1500);
    } catch {
      // Clipboard API may be unavailable in restricted contexts.
    }
  }

  protected downloadTableCsv(table: AssistantTable): void {
    const csv = assistantTableToCsv(table);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    downloadBlob(
      blob,
      assistantTableFileName(table.title, { fallback: "vaultlint-table", extension: "csv" }),
    );
  }
}
