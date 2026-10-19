import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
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
  // Every page names itself; the template adds the app name, so tabs read
  // "Transactions | Finance" rather than a row of identical "Finance" tabs.
  title: { default: "Finance", template: "%s | Finance" },
  description: "Personal finance dashboard",
};

/**
 * The app is a light-only design, and says so.
 *
 * Declaring nothing here is what made it look dark on a phone: Chrome on
 * Android and Samsung Internet algorithmically darken any page that hasn't
 * declared a colour scheme whenever the phone itself is in dark mode, turning
 * the white cards grey and the text into guesses. "only light" is the CSS
 * spec's explicit opt-out from that forced darkening — plain "light" is not
 * enough, because it only states a preference the browser may still override.
 *
 * themeColor paints the phone's status and address bar the same off-white as
 * the page, instead of a dark default that framed the whole app in black.
 * width/initialScale are Next's defaults, spelled out so exporting a viewport
 * can never quietly drop them.
 */
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  colorScheme: "only light",
  themeColor: "#f4f6fa",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full">{children}</body>
    </html>
  );
}
