import type { Metadata } from "next";
import { BlobBackground } from "@/components/fx/blob-background";
import { ItineraryBoard } from "@/components/itinerary/itinerary-board";
import { readItinerary } from "@/lib/itinerary-server";
import { logError } from "@/lib/log";

export const metadata: Metadata = {
  title: "Itinerary",
  description: "Plan trips day by day, with locations that open in Google Maps",
};

// Reads Supabase on every request, so the page arrives with its data instead
// of fetching it after it loads.
export const dynamic = "force-dynamic";

export default async function ItineraryPage() {
  // A failed read still renders the page; the component then loads from the
  // API itself and shows the error there if that fails too.
  const { data, error } = await readItinerary();
  if (error) logError("page /itinerary", error);

  return (
    <div className="relative min-h-screen overflow-hidden bg-[var(--surface-page)]">
      {/* Sakura pink, ai-iro indigo and young-bamboo green — a Japan palette,
          and no warm orange. */}
      <BlobBackground colors={["#f4ccd8", "#b9c8e8", "#cfe1d3"]} />
      <ItineraryBoard initial={data} />
    </div>
  );
}
