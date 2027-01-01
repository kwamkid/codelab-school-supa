import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-base font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
  {
    variants: {
      variant: {
        default:
          "bg-[var(--btn)] text-white hover:bg-[var(--btn-hover)] active:bg-[var(--btn-active)]",
        destructive:
          "bg-destructive text-white hover:bg-destructive/90 active:bg-destructive/80",
        // yes / money in / attended
        success:
          "bg-green-600 text-white hover:bg-green-700 active:bg-green-800",
        // framed, for the "no" and "yes" next to each other, or a quiet delete
        "outline-danger":
          "border border-red-200 bg-background text-red-600 hover:bg-red-50 active:bg-red-100 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/40",
        "outline-success":
          "border border-green-200 bg-background text-green-700 hover:bg-green-50 active:bg-green-100 dark:border-green-900 dark:text-green-400 dark:hover:bg-green-950/40",
        "ghost-danger":
          "text-red-500 hover:bg-red-50 hover:text-red-600 active:bg-red-100 dark:text-red-400 dark:hover:bg-red-950/40",
        outline:
          "border bg-background hover:bg-accent hover:text-accent-foreground active:bg-accent/80",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-secondary/80 active:bg-secondary/70",
        ghost:
          "hover:bg-accent hover:text-accent-foreground active:bg-accent/80",
        link: "text-primary underline-offset-4 hover:underline active:opacity-70",
        // icon only, no frame/background at any state (owner 8 Dec 2026: chat composer icons) — colour change only
        bare: "bg-transparent text-gray-500 active:opacity-70",
        // on a coloured band (chat room header in the platform colour): translucent white, white icon
        glass: "rounded-lg bg-white/20 text-white hover:bg-white/30 active:bg-white/35",
      },
      // ความสูงคงที่ ไม่ปล่อยให้ padding คำนวณเอง — ตัวหนังสือ 16px ในปุ่มสูง 40px
      // ดูโดนบีบ (เจ้าของทักเอง) ปุ่มปกติจึงเป็น 44px เท่ากับ input/select
      size: {
        default: "h-11 px-5 py-2",
        sm: "h-9 gap-1.5 px-3.5 text-sm",
        lg: "h-12 px-7 py-2",
        icon: "size-11 p-2",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
  /** Not implemented (no spinner/disable) — passed through to the DOM element like any other prop. */
  loading?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, type = "button", ...props }, ref) => {
    const Comp = asChild ? Slot : "button"
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        type={type}
        {...props}
      />
    )
  }
)
Button.displayName = "Button"

export { Button, buttonVariants }
