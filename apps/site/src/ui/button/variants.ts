import { tv } from "tailwind-variants";

export const button = tv({
  base: [
    "inline-flex items-center justify-center gap-1.5 rounded-md font-medium whitespace-nowrap",
    "[&_svg]:pointer-events-none [&_svg]:shrink-0",
    "transition-all motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
    "disabled:pointer-events-none disabled:opacity-50",
    "data-disabled:pointer-events-none data-disabled:opacity-50",
    "aria-invalid:border-error aria-invalid:focus-visible:outline-error",
  ],
  variants: {
    variant: {
      default: "bg-foreground text-background hover:bg-foreground/90",
      primary: "bg-primary text-primary-foreground hover:bg-primary/90",
      secondary:
        "bg-secondary text-secondary-foreground hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)]",
      outline:
        "border-border dark:border-input bg-field-surface focus-visible:border-outline hover:bg-field-hover hover:text-foreground border shadow-xs",
      ghost: "hover:bg-muted hover:text-foreground",
      info: "bg-info text-info-foreground hover:bg-info/90",
      success: "bg-success text-success-foreground hover:bg-success/90",
      warning: "bg-warning text-warning-foreground hover:bg-warning/90",
      error: "bg-error text-error-foreground hover:bg-error/90",
    },
    size: {
      xs: "h-7 px-2.5 text-xs has-[>svg]:px-2 [&_svg:not([class*='size-'])]:size-3",
      sm: "h-9 px-4 text-sm has-[>svg]:px-3 [&_svg:not([class*='size-'])]:size-3.5",
      md: "h-11 px-5 text-base has-[>svg]:px-4 [&_svg:not([class*='size-'])]:size-4.5",
      lg: "h-12 px-8 text-lg has-[>svg]:px-6 [&_svg:not([class*='size-'])]:size-5",
      xl: "h-14 px-10 text-xl has-[>svg]:px-8 [&_svg:not([class*='size-'])]:size-6",
      "icon-xs": "size-7 [&_svg:not([class*='size-'])]:size-3",
      "icon-sm": "size-9 [&_svg:not([class*='size-'])]:size-3.5",
      icon: "size-11 [&_svg:not([class*='size-'])]:size-4.5",
      "icon-lg": "size-12 [&_svg:not([class*='size-'])]:size-5",
    },
    fullWidth: {
      true: "w-full",
    },
    block: {
      true: "flex w-full",
    },
    wide: {
      true: "px-12",
    },
    square: {
      true: "aspect-square justify-center !px-0",
    },
    noAnimation: {
      false: "active:scale-95",
      true: "",
    },
  },
  defaultVariants: {
    variant: "default",
    size: "md",
    noAnimation: true,
  },
});
