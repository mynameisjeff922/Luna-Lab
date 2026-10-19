"use client";

import { ErrorPanel } from "@/components/ui/error-panel";

/** Inside the dashboard layout, so the sidebar stays usable when one page fails. */
export default function DashboardError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorPanel error={error} reset={reset} operation="dashboard page" />;
}
