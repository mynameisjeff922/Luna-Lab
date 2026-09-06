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
      <BlobBackground colors={["#f2c48a", "#8ce0d2", "#8ab7f2"]} />
      <ItineraryBoard />
    </div>
  );
}
