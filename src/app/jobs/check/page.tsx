import type { Metadata } from "next";
import { BlobBackground } from "@/components/fx/blob-background";
import { CheckJob } from "@/components/jobs/check-job";

export const metadata: Metadata = {
  title: "Check a job",
  description: "Score a job post against the career bank and get a tailored note and resume, without adding it to the list",
};

export default async function CheckJobPage({ searchParams }: { searchParams: Promise<{ url?: string }> }) {
  const { url } = await searchParams;
  return (
    <div className="relative min-h-screen overflow-hidden bg-[var(--surface-page)]">
      <BlobBackground colors={["#b9cdf2", "#c8e6dc", "#e6d9f5"]} />
      <CheckJob initialUrl={url ?? ""} />
    </div>
  );
}
