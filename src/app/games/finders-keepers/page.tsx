import type { Metadata } from "next";
import { FindersKeepers } from "@/components/finders-keepers/finders-keepers";

export const metadata: Metadata = {
  title: "Finders Keepers",
  description: "A hidden-object game in Money Town's voxel style",
};

export default function FindersKeepersPage() {
  return (
    <div className="min-h-screen bg-[var(--surface-page)]">
      <FindersKeepers />
    </div>
  );
}
