import {
  Component,
  computed,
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
import { HlmBadgeImports } from "@spartan-ng/helm/badge";
import { HlmButtonImports } from "@spartan-ng/helm/button";
import { HlmInputImports } from "@spartan-ng/helm/input";
import { HlmLabelImports } from "@spartan-ng/helm/label";
import { HlmNativeSelectImports } from "@spartan-ng/helm/native-select";
import { HlmTextareaImports } from "@spartan-ng/helm/textarea";
import {
  AI_PROVIDER_REGISTRY,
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
    "aria-label": "Vault Assistant",
    "(keydown.escape)": "closed.emit()",
  },
  templateUrl: "./assistant-panel.component.html",
})
export class AssistantPanelComponent {
  protected readonly assistant = inject(VaultAssistantService);
  private readonly store = inject(VaultStoreService);

  readonly closed = output<void>();

  protected readonly showSettings = signal(false);
  protected readonly draft = signal("");
  protected readonly copiedEntryId = signal<string | null>(null);
  private readonly scroller = viewChild<ElementRef<HTMLElement>>("scroller");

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

  protected onProviderChange(value: string | null | undefined): void {
    if (value) this.assistant.updatePrefs({ provider: value as AiProviderId });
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
    const slug =
      table.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "vaultlint-table";
    downloadBlob(blob, `${slug}.csv`);
  }
}
