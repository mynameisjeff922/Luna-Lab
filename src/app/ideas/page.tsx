import type { Metadata } from "next";
import { BlobBackground } from "@/components/fx/blob-background";
import { IdeaBoard } from "@/components/ideas/idea-board";

export const metadata: Metadata = {
  title: "Idea Board",
  description: "A kanban board for features and ideas to build next",
};

export default function IdeasPage() {
  return (
    <div className="relative min-h-screen overflow-hidden bg-[var(--surface-page)]">
      <BlobBackground colors={["#8ce0d2", "#8ab7f2", "#c4b5f0"]} />
      <IdeaBoard />
    </div>
  );
}
