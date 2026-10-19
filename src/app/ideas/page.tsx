import type { Metadata } from "next";
import { BlobBackground } from "@/components/fx/blob-background";
import { IdeaBoard } from "@/components/ideas/idea-board";
import { readIdeaBoard } from "@/lib/ideas-server";
import { logError } from "@/lib/log";

export const metadata: Metadata = {
  title: "Idea Board",
  description: "A kanban board for features and ideas to build next",
};

// Reads Supabase on every request, so the page arrives with its data instead
// of fetching it after it loads.
export const dynamic = "force-dynamic";

export default async function IdeasPage() {
  // A failed read still renders the page; the component then loads from the
  // API itself and shows the error there if that fails too.
  const { data, error } = await readIdeaBoard();
  if (error) logError("page /ideas", error);

  return (
    <div className="relative min-h-screen overflow-hidden bg-[var(--surface-page)]">
      <BlobBackground colors={["#8ce0d2", "#8ab7f2", "#c4b5f0"]} />
      <IdeaBoard initial={data} />
    </div>
  );
}
