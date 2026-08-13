/**
 * Root layout: fonts, global styles, document metadata and theme bootstrap.
 *
 * Deliberately thin: all dashboard behaviour lives in page.tsx and the
 * components it renders.
 */

import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { DEFAULT_THEME, THEME_INIT_SCRIPT } from "@/lib/theme";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Portfolio Dashboard",
  description:
    "Live portfolio dashboard with prices from Yahoo Finance and fundamentals from Google Finance.",
};

// Typed explicitly rather than with Next's generated LayoutProps, which does
// not exist until the first build and so breaks typecheck on a fresh clone.
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      // Seeded so the server-rendered markup already carries a theme; the
      // script below corrects it to the user's stored choice before paint.
      data-theme={DEFAULT_THEME}
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        {/* Runs before first paint so a returning dark-mode user never sees a
            flash of the light theme. See lib/theme.ts. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
