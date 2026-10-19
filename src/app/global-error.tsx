"use client";

import "./globals.css";
import { ErrorPanel } from "@/components/ui/error-panel";

/**
 * Last resort, for an error in the root layout itself. It replaces the layout,
 * so it brings its own <html>/<body> and stylesheet.
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[var(--surface-page)] antialiased">
        <ErrorPanel error={error} reset={reset} operation="root layout" />
      </body>
    </html>
  );
}
