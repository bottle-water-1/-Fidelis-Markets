import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ToastProvider } from "@/components/ui/toast";
import { ThemeProvider } from "@/components/ui/theme-provider";
import { TranslationBootstrap } from "@/components/i18n/translation-bootstrap";
import { getLocale } from "@/lib/i18n-server";
import { themeBootstrapScript } from "@/lib/theme";
import { TawkChat } from "@/components/support/tawk-chat";

export const metadata: Metadata = {
  title: {
    default: "Fidelis Markets - Trading and investment workspace",
    template: "%s - Fidelis Markets",
  },
  description:
    "A trading and investment workspace with ledger-backed balances, fixed-term plans and code-verified withdrawals reviewed by staff.",
  applicationName: "Fidelis Markets",
  keywords: ["trading", "investing", "crypto", "forex", "stocks", "commodities"],
};

export const viewport: Viewport = {
  themeColor: "#04060c",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();

  return (
    <html lang={locale} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootstrapScript }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Source+Sans+3:wght@400;500;600;700&family=Source+Serif+4:opsz,wght@8..60,500;8..60,600;8..60,700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-ink text-fg antialiased">
        <ThemeProvider>
          <TranslationBootstrap locale={locale} />
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-lg focus:bg-brand focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
          >
            Skip to main content
          </a>
          <ToastProvider>
            <div id="main-content" tabIndex={-1} className="outline-none">
              {children}
            </div>
          </ToastProvider>
          <TawkChat />
        </ThemeProvider>
      </body>
    </html>
  );
}
