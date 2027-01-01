import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import * as React from "react"

import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "inline-flex items-center justify-center rounded-full border py-[3px] pr-2 pl-[7px] text-xs leading-4 font-medium w-fit whitespace-nowrap shrink-0 [&>svg]:size-3 gap-1 [&>svg]:pointer-events-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive transition-[color,box-shadow] overflow-hidden",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-primary text-primary-foreground [a&]:hover:bg-primary/90",
        secondary:
          "border-[#E2E8F0] bg-[#F1F5F9] text-[#475569] [a&]:hover:bg-[#E2E8F0]/70 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200",
        destructive:
          "border-transparent bg-destructive text-white [a&]:hover:bg-destructive/90 focus-visible:ring-destructive/20 dark:focus-visible:ring-destructive/40 dark:bg-destructive/60",
        outline:
          "text-foreground [a&]:hover:bg-accent [a&]:hover:text-accent-foreground",
        amber:
          "border-[#FDE68A] bg-[#FFFBEB] text-[#78350F] dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200",
        indigo:
          "border-[#C7D2FE] bg-[#EEF2FF] text-[#1E1B4B] dark:border-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-200",
        emerald:
          "border-[#A7F3D0] bg-[#ECFDF5] text-[#064E3B] dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-200",
        rose:
          "border-[#FECDD3] bg-[#FFF1F2] text-[#881337] dark:border-rose-700 dark:bg-rose-950/60 dark:text-rose-200",
        slate:
          "border-[#E2E8F0] bg-[#F1F5F9] text-[#475569] dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant,
  asChild = false,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "span"

  return (
    <Comp
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  )
}

export { Badge, badgeVariants }
