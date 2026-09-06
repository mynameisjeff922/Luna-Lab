import type { Metadata } from "next";
import { BlobBackground } from "@/components/fx/blob-background";
import { ItineraryBoard } from "@/components/itinerary/itinerary-board";

export const metadata: Metadata = {
  title: "Itinerary",
  description: "Plan trips day by day, with locations that open in Google Maps",
};

export default function ItineraryPage() {
  return (
    <div className="relative min-h-screen overflow-hidden bg-[var(--surface-page)]">
      {/* Sakura pink, ai-iro indigo and young-bamboo green — a Japan palette,
          and no warm orange. */}
      <BlobBackground colors={["#f4ccd8", "#b9c8e8", "#cfe1d3"]} />
      <ItineraryBoard />
    </div>
  );
}
