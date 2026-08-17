import type { Metadata } from "next";
import { Suspense } from "react";
import { BlobBackground } from "@/components/fx/blob-background";
import { TopicWheel } from "@/components/wheel/topic-wheel";

export const metadata: Metadata = {
  title: "Wheel of Topics",
  description: "Spin for a random topic and speak about it for one minute",
};

export default function WheelOfTopicsPage() {
  return (
    <div className="relative min-h-screen overflow-hidden bg-[var(--surface-page)]">
      <BlobBackground />
      {/* TopicWheel reads ?from= via useSearchParams, which needs a Suspense
          boundary or the production build fails on this route. */}
      <Suspense>
        <TopicWheel />
      </Suspense>
    </div>
  );
}
