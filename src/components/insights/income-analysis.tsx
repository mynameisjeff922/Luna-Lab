import { Lightbulb, Sparkles } from "lucide-react";
import type { CategorySpending, CategoryStability, Insight, MonthlyFlowPoint } from "@/lib/finance";
import { BreakdownDonut } from "@/components/dashboard/breakdown-donut";
import { CATEGORY_PALETTES } from "@/lib/insights-colors";
import { TrendChartCard } from "./trend-chart-card";
import { StabilityList } from "./stability-list";
import { GrowthCard } from "./growth-card";
import { InsightListCard } from "./insight-list-card";
import type { Range } from "./range-toggle";

interface IncomeAnalysisProps {
  series: Record<Range, MonthlyFlowPoint[]>;
  incomeCategories: CategorySpending[];
  stability: CategoryStability[];
  growth: {
    changePct: number | null;
    prevMonthLabel: string;
    consecutiveMonths: number;
    data: { label: string; value: number }[];
  };
  insights: Insight[];
  opportunities: Insight[];
}

export function IncomeAnalysis({
  series,
  incomeCategories,
  stability,
  growth,
  insights,
  opportunities,
}: IncomeAnalysisProps) {
  // Colors follow the same order the donut legend already uses, so a source is
  // the same color in both the donut and the stability meter.
  const colorFor = (category: string) => {
    const i = incomeCategories.findIndex((c) => c.category === category);
    return CATEGORY_PALETTES.blue[(i === -1 ? 0 : i) % CATEGORY_PALETTES.blue.length];
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <TrendChartCard title="Income Trend" metric="income" color="var(--series-1)" series={series} />
        <BreakdownDonut title="Income by Source" data={incomeCategories} palette="blue" />
        <StabilityList title="Income Stability" items={stability} colorFor={colorFor} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <GrowthCard
          title="Income Growth"
          changePct={growth.changePct}
          prevMonthLabel={growth.prevMonthLabel}
          consecutiveMonths={growth.consecutiveMonths}
          color="var(--series-1)"
          data={growth.data}
        />
        <InsightListCard
          title="Top Income Insights"
          icon={Sparkles}
          items={insights}
          emptyLabel="Not enough history yet to surface insights."
        />
        <InsightListCard
          title="Income Opportunities"
          icon={Lightbulb}
          items={opportunities}
          emptyLabel="Not enough history yet to suggest opportunities."
        />
      </div>
    </div>
  );
}
