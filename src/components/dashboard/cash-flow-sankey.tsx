"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCompactCurrency, formatCurrency } from "@/lib/format";
import type { CategorySpending, SubCategoryAmount } from "@/lib/finance";
import { CATEGORY_PALETTES } from "@/lib/insights-colors";

/** Categories beyond this many per side fold into "Other". */
const MAX_INCOME_NODES = 4;
const MAX_EXPENSE_NODES = 7;

const NODE_WIDTH = 12;
const NODE_GAP = 10;
/** Proportional height of the middle column; small nodes still get a label-sized slot. */
const FLOW_HEIGHT = 240;
const MIN_SLOT = 30;

const SAVED_COLOR = "#0ca30c"; // --status-good
const DEFICIT_COLOR = "#eda100"; // --series-3
const HUB_COLOR = "#1e3a6b";

interface FlowNode {
  id: string;
  name: string;
  amount: number;
  color: string;
  subs: SubCategoryAmount[];
  /** What the node means, shown in its tooltip. */
  note?: string;
}

interface PlacedNode extends FlowNode {
  x: number;
  y: number;
  h: number;
  /** Centre of the label slot — differs from y + h/2 only when the slot was padded. */
  labelY: number;
}

interface PlacedLink {
  node: PlacedNode;
  path: string;
}

function condense(data: CategorySpending[], max: number): CategorySpending[] {
  if (data.length <= max) return data;
  const head = data.slice(0, max - 1);
  const tail = data.slice(max - 1);
  return [
    ...head,
    {
      category: "Other",
      amount: tail.reduce((sum, c) => sum + c.amount, 0),
      subs: tail.map((c) => ({ name: c.category, amount: c.amount })),
    },
  ];
}

/** Lay a column out top to bottom, padding thin nodes up to a readable label slot. */
function placeColumn(nodes: FlowNode[], x: number, scale: number, top: number): PlacedNode[] {
  let y = top;
  return nodes.map((node) => {
    const h = Math.max(node.amount * scale, 2);
    const slot = Math.max(h, MIN_SLOT);
    const placed = { ...node, x, y: y + (slot - h) / 2, h, labelY: y + slot / 2 };
    y += slot + NODE_GAP;
    return placed;
  });
}

function columnHeight(nodes: PlacedNode[]): number {
  if (nodes.length === 0) return 0;
  const last = nodes[nodes.length - 1];
  return Math.max(last.y + last.h, last.labelY + MIN_SLOT / 2) - nodes[0].y;
}

/** A filled ribbon from (x0, y0..y0+h) to (x1, y1..y1+h). */
function ribbon(x0: number, y0: number, x1: number, y1: number, h: number): string {
  const mx = (x0 + x1) / 2;
  return [
    `M${x0},${y0}`,
    `C${mx},${y0} ${mx},${y1} ${x1},${y1}`,
    `L${x1},${y1 + h}`,
    `C${mx},${y1 + h} ${mx},${y0 + h} ${x0},${y0 + h}`,
    "Z",
  ].join(" ");
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Measure now too: the observer's first callback waits for a paint, which a
    // background tab may not do for a while.
    setWidth(el.clientWidth);
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

interface CashFlowSankeyProps {
  income: CategorySpending[];
  expenses: CategorySpending[];
  /** The period shown, e.g. "Sep 2026" or "All time". */
  periodLabel: string;
  /** Period filter, rendered under the title. */
  controls?: ReactNode;
  /** "Income →" / "Expenses →" links in the header; omitted where they'd point at the current page. */
  detailsHrefs?: { income: string; expense: string };
}

export function CashFlowSankey({ income, expenses, periodLabel, controls, detailsHrefs }: CashFlowSankeyProps) {
  const [containerRef, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<string | null>(null);
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null);

  const totalIncome = income.reduce((sum, c) => sum + c.amount, 0);
  const totalExpense = expenses.reduce((sum, c) => sum + c.amount, 0);
  const net = totalIncome - totalExpense;
  const hubTotal = Math.max(totalIncome, totalExpense);

  const layout = useMemo(() => {
    if (width === 0 || hubTotal === 0) return null;

    const blue = CATEGORY_PALETTES.blue;
    const red = CATEGORY_PALETTES.red;
    const left: FlowNode[] = condense(income, MAX_INCOME_NODES).map((c, i) => ({
      id: `in:${c.category}`,
      name: c.category,
      amount: c.amount,
      color: blue[i % blue.length],
      subs: c.subs,
    }));
    // Spending more than came in means the gap was drawn from what you already had.
    if (net < 0) {
      left.push({
        id: "in:__savings",
        name: "From savings",
        amount: -net,
        color: DEFICIT_COLOR,
        subs: [],
        note: "Spending above income for this period",
      });
    }
    const right: FlowNode[] = condense(expenses, MAX_EXPENSE_NODES).map((c, i) => ({
      id: `out:${c.category}`,
      name: c.category,
      amount: c.amount,
      color: red[i % red.length],
      subs: c.subs,
    }));
    if (net > 0) {
      right.push({
        id: "out:__saved",
        name: "Saved",
        amount: net,
        color: SAVED_COLOR,
        subs: [],
        note: "Income left after expenses",
      });
    }

    // Labels sit outside the nodes, so the flows get whatever the labels don't.
    const narrow = width < 520;
    const labelWidth = narrow ? 84 : 132;
    const xLeft = labelWidth;
    const xRight = width - labelWidth - NODE_WIDTH;
    const xHub = (xLeft + xRight) / 2;
    const scale = FLOW_HEIGHT / hubTotal;
    const top = 6;

    const leftH = columnHeight(placeColumn(left, 0, scale, 0));
    const rightH = columnHeight(placeColumn(right, 0, scale, 0));
    const height = Math.max(leftH, rightH, FLOW_HEIGHT) + top * 2;
    // Centre each column on the hub so the ribbons fan out evenly.
    const leftPlaced = placeColumn(left, xLeft, scale, (height - leftH) / 2);
    const rightPlaced = placeColumn(right, xRight, scale, (height - rightH) / 2);
    const hubH = hubTotal * scale;
    const hubY = (height - hubH) / 2;

    const links: PlacedLink[] = [];
    let inOffset = hubY;
    for (const node of leftPlaced) {
      links.push({ node, path: ribbon(node.x + NODE_WIDTH, node.y, xHub, inOffset, node.h) });
      inOffset += node.h;
    }
    let outOffset = hubY;
    for (const node of rightPlaced) {
      links.push({ node, path: ribbon(xHub + NODE_WIDTH, outOffset, node.x, node.y, node.h) });
      outOffset += node.h;
    }

    return { leftPlaced, rightPlaced, links, height, hubY, hubH, xHub, narrow };
  }, [width, hubTotal, income, expenses, net]);

  const activeNode =
    layout && active ? [...layout.leftPlaced, ...layout.rightPlaced].find((n) => n.id === active) ?? null : null;

  const nameMax = layout?.narrow ? 11 : 18;
  const shown = activeNode?.subs.slice(0, 6) ?? [];

  return (
    <Card className="h-full">
      <CardHeader className="flex-wrap">
        <CardTitle>Cash flow · {periodLabel}</CardTitle>
        {detailsHrefs && (
        <div className="flex items-center gap-1">
          <Link
            href={detailsHrefs.income}
            className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-[var(--series-1)] transition-colors hover:bg-[var(--gridline)]"
          >
            Income <ArrowRight size={12} />
          </Link>
          <Link
            href={detailsHrefs.expense}
            className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-[var(--series-1)] transition-colors hover:bg-[var(--gridline)]"
          >
            Expenses <ArrowRight size={12} />
          </Link>
        </div>
        )}
      </CardHeader>
      <CardContent className="pt-2">
        {controls && <div className="mb-3">{controls}</div>}
        <div className="mb-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-[var(--text-secondary)]">
          <span>
            In <span className="amount font-semibold tabular-nums text-[var(--text-primary)]">{formatCurrency(totalIncome)}</span>
          </span>
          <span>
            Out <span className="amount font-semibold tabular-nums text-[var(--text-primary)]">{formatCurrency(totalExpense)}</span>
          </span>
          <span>
            {net >= 0 ? "Saved" : "Overspent"}{" "}
            <span
              className="amount font-semibold tabular-nums"
              style={{ color: net >= 0 ? "var(--status-good-text)" : "var(--status-critical)" }}
            >
              {formatCurrency(Math.abs(net))}
            </span>
            {totalIncome > 0 && net > 0 && (
              <span className="ml-1 text-[var(--text-muted)]">{Math.round((net / totalIncome) * 100)}%</span>
            )}
          </span>
        </div>

        <div
          ref={containerRef}
          className="relative w-full"
          onMouseLeave={() => {
            setActive(null);
            setPointer(null);
          }}
        >
          {hubTotal === 0 ? (
            <div className="flex h-[220px] items-center justify-center text-sm text-[var(--text-muted)]">
              Nothing recorded for this period.
            </div>
          ) : !layout ? (
            <div className="h-[260px]" />
          ) : (
            <svg
              width={width}
              height={layout.height}
              className="block overflow-visible"
              role="img"
              aria-label={`Cash flow for ${periodLabel}`}
              onMouseMove={(e) => {
                const box = e.currentTarget.getBoundingClientRect();
                setPointer({ x: e.clientX - box.left, y: e.clientY - box.top });
              }}
            >
              {layout.links.map(({ node, path }) => (
                <path
                  key={node.id}
                  d={path}
                  fill={node.color}
                  fillOpacity={active === null ? 0.28 : active === node.id ? 0.55 : 0.08}
                  className="cursor-pointer transition-[fill-opacity] duration-150"
                  onMouseEnter={() => setActive(node.id)}
                  onClick={() => setActive(active === node.id ? null : node.id)}
                />
              ))}

              <rect
                x={layout.xHub}
                y={layout.hubY}
                width={NODE_WIDTH}
                height={layout.hubH}
                rx={3}
                fill={HUB_COLOR}
              />

              {[...layout.leftPlaced, ...layout.rightPlaced].map((node) => {
                const isLeft = node.id.startsWith("in:");
                const labelX = isLeft ? node.x - 8 : node.x + NODE_WIDTH + 8;
                const dim = active !== null && active !== node.id;
                return (
                  <g
                    key={node.id}
                    className="cursor-pointer"
                    opacity={dim ? 0.45 : 1}
                    onMouseEnter={() => setActive(node.id)}
                    onClick={() => setActive(active === node.id ? null : node.id)}
                  >
                    <rect x={node.x} y={node.y} width={NODE_WIDTH} height={node.h} rx={3} fill={node.color} />
                    <text
                      x={labelX}
                      y={node.labelY - 2}
                      textAnchor={isLeft ? "end" : "start"}
                      className="fill-[var(--text-primary)] text-[11px] font-medium"
                    >
                      {truncate(node.name, nameMax)}
                    </text>
                    <text
                      x={labelX}
                      y={node.labelY + 11}
                      textAnchor={isLeft ? "end" : "start"}
                      className="chart-data-label fill-[var(--text-secondary)] text-[10px] tabular-nums"
                    >
                      {formatCompactCurrency(node.amount)}
                      {!layout.narrow && ` · ${Math.round((node.amount / hubTotal) * 100)}%`}
                    </text>
                  </g>
                );
              })}
            </svg>
          )}

          {activeNode && pointer && (
            <div
              className="pointer-events-none absolute z-30 min-w-[170px] rounded-lg border border-[var(--border-hairline-strong)] bg-[var(--surface-card)] px-3 py-2 shadow-[var(--shadow-card-hover)]"
              style={{
                left: Math.min(pointer.x + 12, Math.max(width - 190, 0)),
                top: pointer.y + 14,
              }}
            >
              <p className="text-xs text-[var(--text-muted)]">{activeNode.name}</p>
              <p className="mt-0.5 text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                <span className="amount">{formatCurrency(activeNode.amount)}</span>
                {totalIncome > 0 && (
                  <span className="ml-1.5 text-xs font-normal text-[var(--text-muted)]">
                    {Math.round((activeNode.amount / totalIncome) * 100)}% of income
                  </span>
                )}
              </p>
              {activeNode.note && <p className="mt-1 text-[11px] text-[var(--text-secondary)]">{activeNode.note}</p>}
              {shown.length > 0 && (
                <ul className="mt-1.5 flex flex-col gap-0.5 border-t border-[var(--border-hairline)] pt-1.5">
                  {shown.map((sub) => (
                    <li key={sub.name} className="flex items-center justify-between gap-4 text-xs">
                      <span className="truncate text-[var(--text-secondary)]">{sub.name}</span>
                      <span className="amount shrink-0 tabular-nums text-[var(--text-primary)]">
                        {formatCurrency(sub.amount)}
                      </span>
                    </li>
                  ))}
                  {activeNode.subs.length > shown.length && (
                    <li className="text-[10px] text-[var(--text-muted)]">
                      +{activeNode.subs.length - shown.length} more
                    </li>
                  )}
                </ul>
              )}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
