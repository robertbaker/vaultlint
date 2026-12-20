import type { BooleanInput } from "@angular/cdk/coercion";
import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  forwardRef,
  inject,
  input,
  linkedSignal,
  output,
} from "@angular/core";
import { NG_VALUE_ACCESSOR, type ControlValueAccessor } from "@angular/forms";
import { NgIcon } from "@ng-icons/core";
import { matKeyboardArrowDownRound } from "@ng-icons/material-symbols/round";
import { BrnFieldControl, provideBrnLabelable } from "@spartan-ng/brain/field";
import { type ChangeFn, type TouchFn } from "@spartan-ng/brain/forms";
import { classes, hlm } from "@spartan-ng/helm/utils";
import { provideHlmIcons } from "@ui/components/icons";
import type { ClassValue } from "clsx";

export const HLM_NATIVE_SELECT_VALUE_ACCESSOR = {
  provide: NG_VALUE_ACCESSOR,
  useExisting: forwardRef(() => HlmNativeSelect),
  multi: true,
};

@Component({
  selector: "hlm-native-select",
  imports: [NgIcon],
  providers: [
    HLM_NATIVE_SELECT_VALUE_ACCESSOR,
    provideHlmIcons({ matKeyboardArrowDownRound }),
    provideBrnLabelable(HlmNativeSelect),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  hostDirectives: [BrnFieldControl],
  host: {
    "data-slot": "native-select-wrapper",
    "[attr.data-size]": "size()",
    // The label belongs on the focusable <select>, not on this wrapper element.
    "[attr.aria-label]": "null",
    "[attr.aria-labelledby]": "null",
  },
  template: `
    <select
      data-slot="native-select"
      [id]="selectId()"
      [name]="name()"
      [attr.autocomplete]="autocomplete()"
      [required]="required()"
      [attr.aria-required]="required() ? 'true' : null"
      [attr.aria-label]="ariaLabel()"
      [attr.aria-labelledby]="ariaLabelledby()"
      [class]="_computedSelectClass()"
      [attr.data-size]="size()"
      [attr.aria-invalid]="_ariaInvalid() ? 'true' : null"
      [attr.data-invalid]="_ariaInvalid() ? 'true' : null"
      [attr.data-dirty]="_dirty?.() ? 'true' : null"
      [attr.data-touched]="_touched?.() ? 'true' : null"
      [attr.data-matches-spartan-invalid]="_spartanInvalid() ? 'true' : null"
      [value]="value()"
      [disabled]="_disabled()"
      (change)="_valueChanged($event)"
      (blur)="_blur()"
    >
      <ng-content />
    </select>

    <ng-icon
      name="matKeyboardArrowDownRound"
      [class]="_computedSelectIconClass()"
      aria-hidden="true"
      data-slot="native-select-icon"
    />
  `,
})
export class HlmNativeSelect implements ControlValueAccessor {
  private readonly _fieldControl = inject(BrnFieldControl, { optional: true });

  private static _id = 0;

  public readonly selectId = input<string>(`hlm-native-select-${HlmNativeSelect._id++}`);

  public readonly ariaLabel = input<string | null>(null, { alias: "aria-label" });
  public readonly ariaLabelledby = input<string | null>(null, { alias: "aria-labelledby" });

  public readonly selectClass = input<ClassValue>("");

  protected readonly _computedSelectClass = computed(() =>
    hlm(
      "border-input placeholder:text-muted-foreground selection:bg-primary selection:text-primary-foreground dark:bg-input-fill/30 dark:hover:bg-input-fill/50 focus-visible:border-ring focus-visible:ring-ring/50 data-[matches-spartan-invalid=true]:ring-destructive/20 dark:data-[matches-spartan-invalid=true]:ring-destructive/40 data-[matches-spartan-invalid=true]:border-destructive dark:data-[matches-spartan-invalid=true]:border-destructive/50 user-invalid:border-destructive aria-[invalid=true]:border-destructive h-8 w-full min-w-0 appearance-none rounded-lg border bg-transparent py-1 ps-2.5 pe-8 text-sm transition-colors select-none focus-visible:ring-3 data-[matches-spartan-invalid=true]:ring-3 data-[size=sm]:h-7 data-[size=sm]:rounded-[min(var(--radius-md),10px)] data-[size=sm]:py-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-transparent disabled:pointer-events-none disabled:cursor-not-allowed [@media(pointer:coarse)]:min-h-11",
      this.selectClass(),
    ),
  );

  public readonly selectIconClass = input<ClassValue>("");

  protected readonly _computedSelectIconClass = computed(() =>
    hlm(
      "text-muted-foreground end-2.5 top-1/2 -translate-y-1/2 text-[length:--spacing(4)] pointer-events-none absolute select-none",
      this.selectIconClass(),
    ),
  );

  public readonly size = input<"sm" | "default">("default");

  public readonly name = input<string | null | undefined>(undefined);
  public readonly autocomplete = input<string | null | undefined>(undefined);
  public readonly required = input<boolean, BooleanInput>(false, { transform: booleanAttribute });

  public readonly disabled = input<boolean, BooleanInput>(false, { transform: booleanAttribute });

  protected readonly _disabled = linkedSignal(this.disabled);

  /** Whether to force the input into an invalid state. */
  public readonly forceInvalid = input<boolean, BooleanInput>(false, {
    transform: booleanAttribute,
  });

  /**
   * Manual override for aria-invalid. When not set, auto-detects from the parent autocomplete error
   * state.
   */
  public readonly ariaInvalidInput = input<boolean | undefined, BooleanInput>(undefined, {
    transform: (v: BooleanInput) => (v === "" || v === undefined ? undefined : booleanAttribute(v)),
    alias: "aria-invalid",
  });

  protected readonly _ariaInvalid = computed(() => this.ariaInvalidInput() ?? this._invalid?.());

  public readonly valueInput = input<string | undefined | null>("", { alias: "value" });
  public readonly value = linkedSignal(this.valueInput);

  public readonly valueChange = output<string | undefined | null>();

  protected _onChange?: ChangeFn<string | undefined | null>;
  protected _onTouched?: TouchFn;

  public readonly labelableId = this.selectId;

  protected readonly _invalid = this._fieldControl?.invalid;
  protected readonly _touched = this._fieldControl?.touched;
  protected readonly _dirty = this._fieldControl?.dirty;
  protected readonly _spartanInvalid = computed(
    () => this.forceInvalid() || this._fieldControl?.spartanInvalid(),
  );

  constructor() {
    classes(() => "group/native-select relative w-fit has-[select:disabled]:opacity-50");
  }

  protected _valueChanged(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.value.set(value);
    this.valueChange.emit(value);
    this._onChange?.(value);
    this._onTouched?.();
  }

  protected _blur(): void {
    this._onTouched?.();
  }

  /** CONTROL VALUE ACCESSOR */
  public writeValue(value: string | undefined | null): void {
    this.value.set(value);
  }

  public registerOnChange(fn: ChangeFn<string | undefined | null>): void {
    this._onChange = fn;
  }

  public registerOnTouched(fn: TouchFn): void {
    this._onTouched = fn;
  }

  public setDisabledState(isDisabled: boolean): void {
    this._disabled.set(isDisabled);
  }
}
