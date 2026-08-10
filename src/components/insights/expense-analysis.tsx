import { Sparkles } from "lucide-react";
import type { CategoryChange, CategorySpending, Insight, MonthlyFlowPoint, NatureSplit, SavingsOpportunity } from "@/lib/finance";
import { TrendChartCard } from "./trend-chart-card";
import { CategoryRankBars } from "./category-rank-bars";
import { ExpenseChangesList } from "./expense-changes-list";
import { EssentialDiscretionarySplit } from "./essential-discretionary-split";
import { InsightListCard } from "./insight-list-card";
import { SavingsOpportunitiesCard } from "./savings-opportunities-card";
import type { Range } from "./range-toggle";

interface ExpenseAnalysisProps {
  series: Record<Range, MonthlyFlowPoint[]>;
  spendingCategories: CategorySpending[];
  changes: CategoryChange[];
  split: NatureSplit;
  insights: Insight[];
  opportunities: SavingsOpportunity[];
}

export function ExpenseAnalysis({ series, spendingCategories, changes, split, insights, opportunities }: ExpenseAnalysisProps) {
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <TrendChartCard title="Expense Trend" metric="expense" color="var(--series-6)" series={series} />
        <CategoryRankBars title="Spending by Category" data={spendingCategories} />
        <ExpenseChangesList changes={changes} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <EssentialDiscretionarySplit split={split} />
        <InsightListCard
          title="Expense Insights"
          icon={Sparkles}
          items={insights}
          emptyLabel="Not enough history yet to surface insights."
        />
        <SavingsOpportunitiesCard opportunities={opportunities} />
      </div>
    </div>
  );
}
