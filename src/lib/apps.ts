import type { LucideIcon } from "lucide-react";
import { Disc3, LayoutDashboard, Lightbulb, ReceiptText, Route } from "lucide-react";

export interface AppCard {
  title: string;
  description: string;
  href: string;
  icon: LucideIcon;
  /** Credit-card style gradient background for the card. */
  gradient: string;
}

/** Apps shown on the home hub. Add a new entry here to add a card. */
export const APPS: AppCard[] = [
  {
    title: "Financial Dashboard",
    description: "Financial analytics — balances, trends, invoices, and payment tracking.",
    href: "/dashboard",
    icon: LayoutDashboard,
    gradient: "linear-gradient(135deg, #1e56c8 0%, #123a8f 45%, #0b1a4a 100%)",
  },
  {
    title: "Speaking Practice Wheel",
    description: "Spin for a random topic, then talk about it for one minute.",
    href: "/games/wheel-of-topics",
    icon: Disc3,
    gradient: "linear-gradient(135deg, #7c4dff 0%, #6a2fd0 50%, #4a148c 100%)",
  },
  {
    title: "Idea Board",
    description: "A kanban board for features and ideas you want to build next.",
    href: "/ideas",
    icon: Lightbulb,
    gradient: "linear-gradient(135deg, #0d9488 0%, #0f766e 50%, #134e4a 100%)",
  },
  {
    title: "Invoice Generator",
    description: "Semi-monthly service invoice, pre-filled and ready to download as PDF.",
    href: "/invoice",
    icon: ReceiptText,
    gradient: "linear-gradient(135deg, #e8a33d 0%, #c97b1f 50%, #8a4d0f 100%)",
  },
  {
    title: "Developer Roadmap",
    description: "Skill progression tracker — XP, levels, and your software engineering journey.",
    href: "/roadmap",
    icon: Route,
    gradient: "linear-gradient(135deg, #4f46e5 0%, #3730a3 50%, #1e1b4b 100%)",
  },
];
