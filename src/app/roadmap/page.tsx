import type { Metadata } from "next";
import { BlobBackground } from "@/components/fx/blob-background";
import { RoadmapView } from "@/components/roadmap/roadmap-view";

export const metadata: Metadata = {
  title: "Developer Roadmap",
  description: "Track your software engineering skill progression, XP, and learning journey.",
};

/**
 * Server component shell (exports metadata, per project convention). The
 * interactive module lives in the client component <RoadmapView />.
 */
export default function RoadmapPage() {
  return (
    <main className="relative min-h-screen overflow-hidden">
      <BlobBackground />
      <RoadmapView />
    </main>
  );
}
