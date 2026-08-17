import type { Metadata } from "next";
import { BlobBackground } from "@/components/fx/blob-background";
import { TaskBoard } from "@/components/tasks/task-board";

export const metadata: Metadata = {
  title: "Daily Tasks",
  description: "Recurring daily, weekly and monthly tasks with consistency tracking",
};

export default function TasksPage() {
  return (
    <div className="relative min-h-screen overflow-hidden bg-[var(--surface-page)]">
      <BlobBackground colors={["#8ab7f2", "#8ce0d2", "#f2c48a"]} />
      <TaskBoard />
    </div>
  );
}
