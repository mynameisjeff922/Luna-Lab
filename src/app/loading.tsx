import { Skeleton, SkeletonCard } from "@/components/ui/skeleton";

/**
 * Shown while a top-level page (Tasks, Ideas, Itinerary) reads its data on
 * the server. The dashboard pages have their own, inside the sidebar layout.
 */
export default function Loading() {
  return (
    <div className="min-h-screen bg-[var(--surface-page)]" role="status" aria-label="Loading">
      <div className="mx-auto flex max-w-[1180px] flex-col gap-4 px-4 py-7 sm:px-6">
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-7 w-48" />
        <SkeletonCard className="mt-2">
          <div className="space-y-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-9 w-full" />
            ))}
          </div>
        </SkeletonCard>
      </div>
      <span className="sr-only">Loading…</span>
    </div>
  );
}
