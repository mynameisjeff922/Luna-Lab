import { Skeleton, SkeletonCard } from "@/components/ui/skeleton";

/**
 * Shown the moment a dashboard link is tapped, while the page reads every
 * transaction on the server. Without it the old page just sat there until
 * the new one was ready, which on a phone looked like the tap hadn't landed.
 * Lives inside the dashboard layout, so the sidebar stays put.
 */
export default function DashboardLoading() {
  return (
    <div className="mx-auto max-w-[1440px] px-5 py-4 sm:px-7" role="status" aria-label="Loading">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-6 w-44" />
          <Skeleton className="h-4 w-64" />
        </div>
        <Skeleton className="h-10 w-48 rounded-xl" />
      </header>

      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <SkeletonCard key={i}>
              <Skeleton className="h-4 w-24" />
              <Skeleton className="mt-3 h-7 w-32" />
              <Skeleton className="mt-3 h-3 w-20" />
            </SkeletonCard>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[2fr_1fr]">
          <SkeletonCard>
            <Skeleton className="h-4 w-36" />
            <Skeleton className="mt-4 h-64 w-full" />
          </SkeletonCard>
          <SkeletonCard>
            <Skeleton className="h-4 w-28" />
            <div className="mt-4 space-y-3">
              {[0, 1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-8 w-full" />
              ))}
            </div>
          </SkeletonCard>
        </div>
      </div>
      <span className="sr-only">Loading…</span>
    </div>
  );
}
