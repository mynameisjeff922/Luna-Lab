import type { Metadata } from "next";
import { BlobBackground } from "@/components/fx/blob-background";
import { TaskBoard } from "@/components/tasks/task-board";
import { readTaskBoard } from "@/lib/tasks-server";
import { logError } from "@/lib/log";

export const metadata: Metadata = {
  title: "Daily Tasks",
  description: "Recurring daily, weekly and monthly tasks with consistency tracking",
};

// Reads Supabase on every request, so the page arrives with its data instead
// of fetching it after it loads.
export const dynamic = "force-dynamic";

export default async function TasksPage() {
  // A failed read still renders the page; the component then loads from the
  // API itself and shows the error there if that fails too.
  const { data, error } = await readTaskBoard();
  if (error) logError("page /tasks", error);

  return (
    <div className="relative min-h-screen overflow-hidden bg-[var(--surface-page)]">
      <BlobBackground colors={["#8ab7f2", "#8ce0d2", "#f2c48a"]} />
      <TaskBoard initial={data} />
    </div>
  );
}
