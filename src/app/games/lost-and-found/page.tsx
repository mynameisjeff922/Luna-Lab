import type { Metadata } from "next";
import { LostAndFound } from "@/components/lost-and-found/lost-and-found";

export const metadata: Metadata = {
  title: "Lost & Found",
  description: "A hidden-object game in Money Town's 3D style",
};

export default function LostAndFoundPage() {
  return (
    <div className="min-h-screen bg-[var(--surface-page)]">
      <LostAndFound />
    </div>
  );
}
