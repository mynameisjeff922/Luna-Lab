import type { LucideIcon } from "lucide-react";
import { ArrowLeftRight, Banknote, Landmark, LayoutDashboard, LineChart, TreePalm } from "lucide-react";

export interface NavItem {
  label: string;
  href?: string;
  icon: LucideIcon;
  /** Placeholder tabs shown in the nav but not yet built. */
  disabled?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Financial Insights", href: "/dashboard/insights", icon: LineChart },
  { label: "Money Island", href: "/dashboard/world", icon: TreePalm },
  { label: "Land Payments", href: "/dashboard/land", icon: Landmark },
  { label: "PITC Payroll", href: "/dashboard/pitc-payroll", icon: Banknote },
  { label: "Transactions", href: "/dashboard/transactions", icon: ArrowLeftRight },
];
