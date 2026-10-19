import type { Metadata } from "next";
import Link from "next/link";
import { Compass } from "lucide-react";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "Page not found" };

/** Any URL that matches no page, in the app's own style instead of Next's bare 404. */
export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--surface-page)] px-4 py-10">
      <Card className="w-full max-w-md p-6 hover:shadow-[var(--shadow-card)]">
        <div className="flex items-start gap-3">
          <Compass className="mt-0.5 h-5 w-5 shrink-0 text-[var(--text-muted)]" aria-hidden />
          <div className="min-w-0">
            <h1 className="text-base font-semibold text-[var(--text-primary)]">Page not found</h1>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              There’s nothing at this address. It may have moved, or the link has a typo.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link
                href="/"
                className="inline-flex items-center rounded-lg bg-[var(--sidebar-bg)] px-3 py-1.5 text-sm font-medium text-white hover:opacity-90"
              >
                Back to home
              </Link>
              <Link
                href="/dashboard"
                className="inline-flex items-center rounded-lg border border-[var(--border-hairline-strong)] px-3 py-1.5 text-sm font-medium text-[var(--text-primary)] hover:bg-black/5"
              >
                Dashboard
              </Link>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
