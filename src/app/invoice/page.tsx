import type { Metadata } from "next";
import { BlobBackground } from "@/components/fx/blob-background";
import { InvoiceGenerator } from "@/components/invoice/invoice-generator";

export const metadata: Metadata = {
  title: "Invoice Generator",
  description: "Semi-monthly service invoice, pre-filled and downloadable as PDF",
};

export default function InvoicePage() {
  return (
    <div className="relative min-h-screen overflow-hidden bg-[var(--surface-page)]">
      <BlobBackground colors={["#a7d6b8", "#8ab7f2", "#f2c94c"]} />
      <InvoiceGenerator />
    </div>
  );
}
