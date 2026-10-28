import type { LucideIcon } from "lucide-react";
import { CheckSquare, LayoutDashboard, Lightbulb, Map, ReceiptText, Search } from "lucide-react";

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
    // Took Money Town's place on the hub; Money Town is still in the dashboard sidebar.
    title: "Finders Keepers",
    description: "A hidden-object game in Money Town's style — twelve lost things in a busy market square.",
    href: "/games/finders-keepers",
    icon: Search,
    // Money Town's card colours, since this card took its place: sky into lawn into hedge green.
    gradient: "linear-gradient(135deg, #5fb0e8 0%, #3f9a6a 50%, #1d4d3a 100%)",
  },
  {
    // Replaces the Speaking Practice Wheel card — the wheel lives on as a daily
    // task that links to its page, rather than as a separate hub entry.
    title: "Daily Tasks",
    description: "Daily, weekly and monthly habits — check them off and track your consistency.",
    href: "/tasks",
    icon: CheckSquare,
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
    title: "Itinerary",
    description: "Plan trips day by day — tap a place to open it in Google Maps.",
    href: "/itinerary",
    icon: Map,
    // Sakura into plum into sumi indigo. Distinct from the blue dashboard,
    // purple tasks and teal ideas cards it sits beside.
    gradient: "linear-gradient(135deg, #e79ab4 0%, #9c4f7d 50%, #2f2350 100%)",
  },
];
