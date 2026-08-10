import { HelpCircle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { CategoryStability } from "@/lib/finance";

const METER_SEGMENTS = 8;

function Meter({ score, color }: { score: number | null; color: string }) {
  const filled = score === null ? 0 : Math.round((score / 100) * METER_SEGMENTS);
  return (
    <div className="flex items-center gap-0.5">
      {Array.from({ length: METER_SEGMENTS }).map((_, i) => (
        <span
          key={i}
          className="h-2 w-3 rounded-[2px]"
          style={{ background: i < filled ? color : "var(--gridline)" }}
        />
      ))}
    </div>
  );
}

/**
 * Reliability meter per category — reused for Income and (later) Expense
 * stability. Colors are passed in by the caller so they match whatever donut
 * legend the category also appears in.
 */
export function StabilityList({
  title,
  items,
  colorFor,
}: {
  title: string;
  items: CategoryStability[];
  colorFor: (category: string) => string;
}) {
  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <span
          title="Based on month-to-month consistency (coefficient of variation) over the last 6 months. Fewer than 3 active months reports 'Not enough history' instead of guessing."
          className="text-[var(--text-muted)]"
        >
          <HelpCircle size={15} />
        </span>
      </CardHeader>
      <CardContent className="pt-2">
        {items.length === 0 ? (
          <div className="flex h-40 items-center justify-center text-sm text-[var(--text-muted)]">
            Nothing recorded yet.
          </div>
        ) : (
          <ul className="flex flex-col gap-3">
            {items.map((item) => (
              <li key={item.category} className="flex items-center justify-between gap-3 text-sm">
                <span className="min-w-0 truncate font-medium text-[var(--text-primary)]">{item.category}</span>
                <Meter score={item.score} color={colorFor(item.category)} />
                <span className="w-32 shrink-0 text-right text-xs text-[var(--text-secondary)]">{item.label}</span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
