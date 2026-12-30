import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans_Thai } from "next/font/google";
import "./motion.generated.css"; // @kwamkid/ui/motion.css (scripts/sync-motion-css.mjs) — before globals.css: the app maps the --m-* colours there
import "./globals.css";
import { AuthProvider } from "@/hooks/useSupabaseAuth";
import { Toaster } from "@/components/ui/sonner";
import { QueryProvider } from '@/providers/query-provider';
import { ThemeProvider } from '@/providers/theme-provider';
import { TooltipProvider } from '@/components/ui/tooltip';
import { ConfirmProvider } from '@/components/ui/confirm-dialog';
import '@/lib/suppress-warnings';


const ibmPlexSansThai = IBM_Plex_Sans_Thai({ 
  weight: ['100', '200', '300', '400', '500', '600', '700'],
  subsets: ["thai", "latin"],
  display: 'swap',
});

export const metadata: Metadata = {
  title: "CodeLab School Management System",
  description: "ระบบจัดการโรงเรียนสอนพิเศษ Coding & Robotics",
  // PWA (app/manifest.ts is linked automatically) — iOS needs these to install as a real app
  appleWebApp: { capable: true, title: "CodeLab", statusBarStyle: "default" },
  icons: { apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = { themeColor: "#ffffff", viewportFit: "cover" };

// ในส่วน body ให้ wrap children ด้วย QueryProvider
export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="th" suppressHydrationWarning>
      <body className={`${ibmPlexSansThai.className} m-app`}>
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          enableSystem={false}
          disableTransitionOnChange
        >
          <QueryProvider>
            <AuthProvider>
              <TooltipProvider delayDuration={200}>
                <Toaster />
                <ConfirmProvider>{children}</ConfirmProvider>
              </TooltipProvider>
            </AuthProvider>
          </QueryProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}