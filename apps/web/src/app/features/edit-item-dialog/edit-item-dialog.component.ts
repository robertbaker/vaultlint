import {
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
import { ModalDialogComponent } from "@r5industries/spartan-ui/blocks/modal-dialog";
import { HlmBadgeImports } from "@r5industries/spartan-ui/helm/badge";
import { HlmButtonImports } from "@r5industries/spartan-ui/helm/button";
import { HlmCardImports } from "@r5industries/spartan-ui/helm/card";
import { HlmInputImports } from "@r5industries/spartan-ui/helm/input";
import { HlmKbdImports } from "@r5industries/spartan-ui/helm/kbd";
import { HlmLabelImports } from "@r5industries/spartan-ui/helm/label";
import { HlmNativeSelectImports } from "@r5industries/spartan-ui/helm/native-select";
import { HlmTextareaImports } from "@r5industries/spartan-ui/helm/textarea";
import type { VaultFolder, VaultItem } from "@vaultlint/vault-schema";

import type { ExplorerRow } from "../../core/vault.models";

export interface EditItemResult {
  index: number;
  /** The item as it was when the dialog opened (null when creating), used to re-locate it on save. */
  original: VaultItem | null;
  name: string;
  folderId: string | null;
  username: string;
  password: string;
  urisText: string;
  notes: string;
}

@Component({
  selector: "app-edit-item-dialog",
  imports: [
    ModalDialogComponent,
    NgIcon,
    ...HlmBadgeImports,
    ...HlmButtonImports,
    ...HlmCardImports,
    ...HlmInputImports,
    ...HlmKbdImports,
    ...HlmLabelImports,
    ...HlmNativeSelectImports,
    ...HlmTextareaImports,
  ],
  styles: `
    .vl-sec {
      color: var(--muted-foreground);
      font-size: 0.6875rem;
      font-weight: 600;
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }
    .vl-dlg-shell {
      border-color: color-mix(in oklab, var(--border) 90%, transparent);
      box-shadow: 0 20px 50px color-mix(in oklab, var(--foreground) 16%, transparent);
    }
    .vl-dlg-avatar {
      display: inline-grid;
      flex: none;
      place-items: center;
      width: 2.25rem;
      height: 2.25rem;
      border-radius: 0.75rem;
      border: 1px solid color-mix(in oklab, var(--primary) 24%, transparent);
      font-weight: 700;
      font-size: 0.9375rem;
      background: color-mix(in oklab, var(--primary) 12%, transparent);
      color: var(--primary-readable, var(--primary));
    }
    .vl-pw-cluster {
      display: flex;
      flex-wrap: wrap;
      align-items: stretch;
      overflow: hidden;
      border-radius: 0.625rem;
      border: 1px solid var(--input);
      background: var(--background);
      transition:
        border-color 140ms ease,
        box-shadow 140ms ease;
    }
    .vl-pw-cluster:focus-within {
      border-color: var(--ring);
      box-shadow: 0 0 0 3px color-mix(in oklab, var(--ring) 22%, transparent);
    }
    .vl-pw-actions {
      display: flex;
      flex: none;
      align-items: center;
      border-inline-start: 1px solid color-mix(in oklab, var(--border) 80%, transparent);
      background: color-mix(in oklab, var(--muted) 28%, transparent);
    }
    .vl-pw-actions button {
      height: 100%;
      border: 0;
      border-radius: 0;
      background: transparent;
      box-shadow: none;
    }
    .vl-pw-actions button + button {
      border-inline-start: 1px solid color-mix(in oklab, var(--border) 70%, transparent);
    }
    .vl-pw-actions button:hover {
      background: color-mix(in oklab, var(--muted) 65%, transparent);
    }
  `,
  template: `
    <app-modal-dialog
      #modal
      dialogClass="w-[min(34rem,calc(100dvw-1.5rem))] rounded-2xl border-0 bg-transparent p-0"
      ariaLabelledBy="edit-modal-title"
    >
      <form
        hlmCard
        size="sm"
        novalidate
        class="vl-dlg-shell flex max-h-[85dvh] w-full flex-col overflow-hidden rounded-2xl p-0"
        (submit)="onSave($event)"
      >
        <div
          hlmCardHeader
          class="bg-muted/25 border-border/70 flex shrink-0 flex-row items-center justify-between gap-3 border-b px-5 py-4"
        >
          <div class="flex min-w-0 items-center gap-3">
            <span class="vl-dlg-avatar" aria-hidden="true">{{
              (name().trim()[0] || "+").toUpperCase()
            }}</span>
            <div class="min-w-0 space-y-0.5">
              <h2 id="edit-modal-title" hlmCardTitle class="text-base leading-tight">
                {{ editingIndex() === -1 ? "Add Vault Item" : "Edit Vault Item" }}
              </h2>
              <p class="text-muted-foreground truncate text-xs">
                {{ name().trim() || "New login" }}
              </p>
            </div>
          </div>
          <button
            hlmBtn
            type="button"
            variant="ghost"
            size="icon-sm"
            class="touch-target shrink-0"
            aria-label="Close item dialog"
            (click)="modal.close()"
          >
            <ng-icon name="matCloseRound" class="size-4" aria-hidden="true" />
          </button>
        </div>
        <div hlmCardContent class="scroll-shadow-y flex-1 space-y-5 overflow-y-auto px-5 py-4">
          <section class="space-y-3" aria-labelledby="edit-sec-identity">
            <p id="edit-sec-identity" class="vl-sec">Identity</p>
            <div class="space-y-1.5">
              <div class="flex items-center gap-1">
                <label hlmLabel for="edit-name">Name</label>
                <span
                  class="text-destructive-readable text-xs leading-none font-medium"
                  aria-hidden="true"
                  >*</span
                >
              </div>
              <input
                #nameInput
                hlmInput
                id="edit-name"
                autofocus
                aria-required="true"
                enterkeyhint="next"
                class="validated-field"
                [forceInvalid]="showNameError()"
                [attr.aria-describedby]="showNameError() ? 'edit-name-error' : null"
                [value]="name()"
                (input)="name.set($any($event.target).value)"
                (blur)="nameTouched.set(true)"
              />
              @if (showNameError()) {
                <p id="edit-name-error" class="text-destructive-readable text-xs" role="alert">
                  Name is required.
                </p>
              }
            </div>
            <div class="space-y-1.5">
              <label hlmLabel for="edit-folder">Folder</label>
              <div class="flex flex-col gap-2 sm:flex-row">
                <hlm-native-select
                  class="min-w-0 flex-1"
                  selectId="edit-folder"
                  [value]="folderId() || ''"
                  (valueChange)="folderId.set($event || null)"
                >
                  <option hlmNativeSelectOption value="">No folder</option>
                  @for (f of folders(); track f.id) {
                    <option hlmNativeSelectOption [value]="f.id">{{ f.name }}</option>
                  }
                </hlm-native-select>
                <div class="flex gap-1.5">
                  <input
                    hlmInput
                    class="min-w-0 flex-1 sm:w-40 sm:flex-none"
                    placeholder="New folder..."
                    [value]="newFolderName()"
                    (input)="newFolderName.set($any($event.target).value)"
                    (keydown.enter)="onNewFolderEnter($event)"
                    aria-label="New folder name"
                  />
                  <button
                    hlmBtn
                    type="button"
                    variant="outline"
                    size="sm"
                    class="shrink-0"
                    [disabled]="!newFolderName().trim()"
                    (click)="onCreateFolder()"
                  >
                    Add
                  </button>
                </div>
              </div>
            </div>
          </section>

          <section
            class="border-border/70 space-y-3 border-t pt-4"
            aria-labelledby="edit-sec-credentials"
          >
            <p id="edit-sec-credentials" class="vl-sec">Credentials</p>
            <div class="space-y-1.5">
              <label hlmLabel for="edit-username">Username</label>
              <input
                hlmInput
                id="edit-username"
                autocomplete="off"
                autocapitalize="none"
                autocorrect="off"
                spellcheck="false"
                enterkeyhint="next"
                [value]="username()"
                (input)="username.set($any($event.target).value)"
              />
            </div>
            <div class="space-y-1.5">
              <label hlmLabel for="edit-password">Password</label>
              <div class="vl-pw-cluster">
                <input
                  hlmInput
                  id="edit-password"
                  class="min-w-40 flex-1 rounded-none border-0 bg-transparent font-mono shadow-none focus-visible:ring-0"
                  autocomplete="off"
                  spellcheck="false"
                  [type]="showPassword() ? 'text' : 'password'"
                  [attr.aria-describedby]="password() ? 'edit-password-strength' : null"
                  [value]="password()"
                  (input)="setPassword($any($event.target).value)"
                />
                <div class="vl-pw-actions">
                  <button
                    hlmBtn
                    type="button"
                    variant="ghost"
                    size="sm"
                    [attr.aria-pressed]="showPassword()"
                    aria-controls="edit-password"
                    (click)="showPassword.set(!showPassword())"
                  >
                    <ng-icon
                      [name]="showPassword() ? 'matVisibilityOffRound' : 'matVisibilityRound'"
                      class="size-4"
                      aria-hidden="true"
                    />
                    {{ showPassword() ? "Hide" : "Show" }}
                  </button>
                  @if (password()) {
                    <button hlmBtn type="button" variant="ghost" size="sm" (click)="copyPassword()">
                      <ng-icon
                        [name]="copiedPassword() ? 'matCheckRound' : 'matContentCopyRound'"
                        [class]="copiedPassword() ? 'text-success-readable size-4' : 'size-4'"
                        aria-hidden="true"
                      />
                      {{ copiedPassword() ? "Copied" : "Copy" }}
                    </button>
                  }
                  <button
                    hlmBtn
                    type="button"
                    variant="ghost"
                    size="sm"
                    (click)="requestGeneratePassword.emit()"
                  >
                    <ng-icon name="matRefreshRound" class="size-4" aria-hidden="true" />
                    Generate
                  </button>
                </div>
              </div>
              @if (copyFailed()) {
                <p class="text-destructive-readable text-xs" role="alert">
                  Could not copy the password. Select Show to copy it manually.
                </p>
              }
              @if (password()) {
                <div
                  id="edit-password-strength"
                  class="border-border/70 bg-muted/20 space-y-1.5 rounded-xl border px-3 py-2 text-xs"
                  role="status"
                  aria-live="polite"
                >
                  <div class="grid grid-cols-3 gap-1.5" aria-hidden="true">
                    <div
                      class="h-1.5 rounded-full transition-colors"
                      [class]="
                        passwordStrength().score >= 1
                          ? passwordStrength().strong
                            ? 'bg-success'
                            : 'bg-warning'
                          : 'bg-border'
                      "
                    ></div>
                    <div
                      class="h-1.5 rounded-full transition-colors"
                      [class]="
                        passwordStrength().score >= 2
                          ? passwordStrength().strong
                            ? 'bg-success'
                            : 'bg-warning'
                          : 'bg-border'
                      "
                    ></div>
                    <div
                      class="h-1.5 rounded-full transition-colors"
                      [class]="passwordStrength().strong ? 'bg-success' : 'bg-border'"
                    ></div>
                  </div>
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span
                      hlmBadge
                      [variant]="passwordStrength().strong ? 'success' : 'warning'"
                      size="sm"
                    >
                      {{ passwordStrength().strong ? "Strong" : "Weak" }}
                    </span>
                    @if (!passwordStrength().strong) {
                      <span class="text-muted-foreground">
                        Missing: {{ passwordStrength().missing.join(", ") }}
                      </span>
                    }
                  </div>
                </div>
              }
            </div>
          </section>

          <section
            class="border-border/70 space-y-3 border-t pt-4"
            aria-labelledby="edit-sec-websites"
          >
            <p id="edit-sec-websites" class="vl-sec">Websites &amp; Notes</p>
            <div class="space-y-1.5">
              <div class="flex items-center justify-between gap-2">
                <label hlmLabel for="edit-uris">URIs (one per line)</label>
                @if (uriCount() > 0) {
                  <span hlmBadge variant="secondary" size="sm" class="tabular-nums">
                    {{ uriCount() }}
                  </span>
                }
              </div>
              <textarea
                hlmTextarea
                id="edit-uris"
                rows="3"
                class="auto-grow-textarea font-mono text-xs"
                autocapitalize="none"
                autocorrect="off"
                spellcheck="false"
                [attr.aria-describedby]="
                  uriWarnings().length > 0 ? 'edit-uris-warning edit-uris-hint' : 'edit-uris-hint'
                "
                [value]="uris()"
                (input)="uris.set($any($event.target).value)"
              ></textarea>
              @if (uriWarnings().length > 0) {
                <p id="edit-uris-warning" class="text-warning-readable text-xs" role="status">
                  {{
                    uriWarnings().length === 1 ? "1 line has" : uriWarnings().length + " lines have"
                  }}
                  no scheme (e.g. <code>{{ uriWarnings()[0] }}</code>). Add <code>https://</code> so
                  it matches reliably.
                </p>
              }
              <p id="edit-uris-hint" class="text-muted-foreground text-xs leading-relaxed">
                Include <code>https://</code> (or <code>androidapp://</code> /
                <code>iosapp://</code> for mobile apps).
              </p>
            </div>
            <div class="space-y-1.5">
              <label hlmLabel for="edit-notes">Notes</label>
              <textarea
                hlmTextarea
                id="edit-notes"
                rows="2"
                class="auto-grow-textarea"
                [value]="notes()"
                (input)="notes.set($any($event.target).value)"
              ></textarea>
            </div>
          </section>
        </div>
        <div
          hlmCardFooter
          class="bg-muted/25 border-border/70 shrink-0 justify-end gap-2 border-t px-5 py-3.5"
        >
          <span class="text-muted-foreground mr-auto hidden text-xs sm:inline">
            <kbd hlmKbd>Esc</kbd> to cancel
          </span>
          <button hlmBtn type="button" variant="outline" (click)="modal.close()">Cancel</button>
          <button hlmBtn type="submit" variant="default">
            {{ editingIndex() === -1 ? "Add Item" : "Save Changes" }}
          </button>
        </div>
      </form>
    </app-modal-dialog>
  `,
})
export class EditItemDialogComponent {
  readonly folders = input<VaultFolder[]>([]);
  readonly saved = output<EditItemResult>();
  readonly requestGeneratePassword = output<void>();
  readonly createFolder = output<string>();

  private readonly modal = viewChild.required<ModalDialogComponent>("modal");
  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>("nameInput");
  private readonly destroyRef = inject(DestroyRef);
  protected readonly editingIndex = signal(-1);
  protected readonly showPassword = signal(false);
  protected readonly copiedPassword = signal(false);
  protected readonly copyFailed = signal(false);
  protected readonly nameTouched = signal(false);
  private copiedTimer: ReturnType<typeof setTimeout> | undefined;
  private originalItem: VaultItem | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => clearTimeout(this.copiedTimer));
  }

  protected readonly name = signal("");
  protected readonly showNameError = computed(() => this.nameTouched() && !this.name().trim());
  protected readonly folderId = signal<string | null>(null);
  protected readonly newFolderName = signal("");
  protected readonly username = signal("");
  protected readonly password = signal("");
  protected readonly uris = signal("");
  protected readonly uriCount = computed(
    () =>
      this.uris()
        .split(/\r?\n/)
        .filter((u) => u.trim()).length,
  );
  protected readonly notes = signal("");
  /** Non-blocking hint: URI lines without a `scheme:` prefix. */
  protected readonly uriWarnings = computed(() =>
    this.uris()
      .split(/\r?\n/)
      .map((u) => u.trim())
      .filter((u) => u && !/^[a-z][a-z0-9+.-]*:/i.test(u)),
  );

  protected readonly passwordStrength = computed(() => {
    const pw = this.password();
    const missing: string[] = [];
    if (pw.length < 12) missing.push("12+ chars");
    if (!/\d/.test(pw)) missing.push("digit");
    if (!/[!@#$%^&*(),.?":{}|<>_\-+=[\]\\/;']/.test(pw)) missing.push("special char");
    return { strong: missing.length === 0, score: 3 - missing.length, missing };
  });

  openCreate(): void {
    this.nameTouched.set(false);
    this.newFolderName.set("");
    this.editingIndex.set(-1);
    this.originalItem = null;
    this.showPassword.set(false);
    this.copiedPassword.set(false);
    this.copyFailed.set(false);
    this.name.set("");
    this.folderId.set(null);
    this.username.set("");
    this.password.set("");
    this.uris.set("");
    this.notes.set("");
    this.modal().open();
    queueMicrotask(() => this.nameInput()?.nativeElement.focus());
  }

  open(row: ExplorerRow): void {
    this.nameTouched.set(false);
    this.newFolderName.set("");
    this.editingIndex.set(row.index);
    this.originalItem = structuredClone(row.item);
    this.showPassword.set(false);
    this.copiedPassword.set(false);
    this.copyFailed.set(false);
    this.name.set(row.item.name || "");
    this.folderId.set(row.item.folderId ?? null);
    this.username.set(row.username);
    this.password.set(row.password);
    this.uris.set(row.uris.join("\n"));
    this.notes.set(row.item.notes || "");
    this.modal().open();
    queueMicrotask(() => this.nameInput()?.nativeElement.focus());
  }

  setPassword(nextPassword: string): void {
    this.password.set(nextPassword);
    this.copiedPassword.set(false);
    this.copyFailed.set(false);
  }

  protected async copyPassword(): Promise<void> {
    const pw = this.password();
    if (!pw) return;
    this.copyFailed.set(false);
    if (typeof navigator === "undefined" || !navigator.clipboard) {
      this.copyFailed.set(true);
      return;
    }
    try {
      await navigator.clipboard.writeText(pw);
      this.copiedPassword.set(true);
      clearTimeout(this.copiedTimer);
      this.copiedTimer = setTimeout(() => this.copiedPassword.set(false), 1800);
    } catch {
      this.copiedPassword.set(false);
      this.copyFailed.set(true);
    }
  }

  selectFolder(id: string | null): void {
    this.folderId.set(id);
  }

  /** Enter in the new-folder field adds the folder instead of submitting (saving) the whole form. */
  protected onNewFolderEnter(event: Event): void {
    const kb = event as KeyboardEvent;
    event.preventDefault();
    if (kb.isComposing || kb.keyCode === 229) return;
    this.onCreateFolder();
  }

  protected onCreateFolder(): void {
    const name = this.newFolderName().trim();
    if (!name) return;
    this.createFolder.emit(name);
    this.newFolderName.set("");
  }

  protected onSave(event: Event): void {
    event.preventDefault();
    if (!this.name().trim()) {
      this.nameTouched.set(true);
      this.nameInput()?.nativeElement.focus();
      return;
    }
    this.saved.emit({
      index: this.editingIndex(),
      original: this.originalItem,
      name: this.name(),
      folderId: this.folderId(),
      username: this.username(),
      password: this.password(),
      urisText: this.uris(),
      notes: this.notes(),
    });
    this.modal().close();
  }
}
