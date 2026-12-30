"use client"

import { useTheme } from "next-themes"
import { Toaster as Sonner, ToasterProps } from "sonner"
import { CircleCheck, Info, Loader2, TriangleAlert } from "lucide-react"

/**
 * The one toast look for the whole app (admin, LIFF, /team, form-test):
 * white card, coloured icon tile per type, app font. Styles = `.app-toast*` in globals.css.
 */
const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme()

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group app-toaster"
      position="bottom-right"
      // phone: above the bottom tab bar (--m-toast-bottom, globals.css)
      mobileOffset={{ bottom: "calc(var(--m-toast-bottom) + 1rem)" }}
      icons={{
        success: <CircleCheck />,
        error: <TriangleAlert />,
        warning: <TriangleAlert />,
        info: <Info />,
        loading: <Loader2 className="animate-spin" />,
      }}
      toastOptions={{
        duration: 4000,
        unstyled: true,
        classNames: {
          toast: "app-toast",
          title: "app-toast-title",
          description: "app-toast-desc",
          actionButton: "app-toast-action",
          cancelButton: "app-toast-cancel",
          closeButton: "app-toast-close",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
