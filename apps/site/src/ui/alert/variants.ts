import { tv } from "tailwind-variants";

export const alert = tv({
  base: "text-foreground relative w-full rounded-lg border p-4",
  variants: {
    variant: {
      default: "bg-field-surface [&_[data-slot=alert-title]>svg]:text-foreground",
      primary: "border-primary bg-primary/7 [&_[data-slot=alert-title]>svg]:text-primary-text",
      secondary:
        "border-secondary bg-secondary/7 [&_[data-slot=alert-title]>svg]:text-secondary-foreground",
      info: "border-info bg-info/7 [&_[data-slot=alert-title]>svg]:text-info-text",
      success: "border-success bg-success/7 [&_[data-slot=alert-title]>svg]:text-success-text",
      warning: "border-warning bg-warning/7 [&_[data-slot=alert-title]>svg]:text-warning-text",
      error: "border-error bg-error/7 [&_[data-slot=alert-title]>svg]:text-error-text",
    },
  },
  defaultVariants: {
    variant: "default",
  },
});

export const alertDescription = tv({
  base: "leading-relaxed",
});

export const alertTitle = tv({
  base: "font-heading mb-2 flex items-center gap-2 text-lg leading-none font-medium tracking-tight",
});
