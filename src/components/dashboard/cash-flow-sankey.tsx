"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCompactCurrency, formatCurrency } from "@/lib/format";
import { condenseCategories, type CategorySpending, type SubCategoryAmount } from "@/lib/finance";
import { CATEGORY_PALETTES } from "@/lib/insights-colors";
import { cn } from "@/lib/utils";

/** Categories beyond this many per side fold into "Other". */
const MAX_INCOME_NODES = 4;
const MAX_EXPENSE_NODES = 7;
/**
 * Sub categories per category in the detailed view. Smaller ones fold into
 * one "Other" node per category, and anything under MIN_SUB_SHARE of the flow
 * always folds, so a long tail can't stretch the chart a metre tall.
 */
const MAX_SUBS = 4;
const MIN_SUB_SHARE = 0.015;

const NODE_WIDTH = 12;
const NODE_GAP = 8;
/** Proportional height of the middle column; small nodes still get a label-sized slot. */
const FLOW_HEIGHT = 240;
/** Label slot: categories carry two lines (name, amount), sub categories one. */
const SLOT = { category: 30, sub: 18 } as const;

const SAVED_COLOR = "#0ca30c"; // --status-good
const DEFICIT_COLOR = "#eda100"; // --series-3
const HUB_COLOR = "#1e3a6b";

interface FlowNode {
  id: string;
  name: string;
  amount: number;
  color: string;
  level: "category" | "sub";
  side: "in" | "out";
  /** A sub category's category id. */
  parent?: string;
  /** Sub category nodes drawn beyond this category (detailed view only). */
  children: FlowNode[];
  /** Breakdown for the tooltip. */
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
  /** Label on the node's outer side, or towards the hub (inner columns with sub categories beyond them). */
  labelOut: boolean;
}

interface PlacedLink {
  /** The node further from the hub — what the ribbon belongs to. */
  owner: string;
  color: string;
  path: string;
}

/** A category's sub categories as nodes: the biggest few, the rest folded into "Other". */
function subNodes(category: FlowNode, subs: SubCategoryAmount[], flowTotal: number): FlowNode[] {
  const kept = subs.filter((s, i) => i < MAX_SUBS && (i === 0 || s.amount >= flowTotal * MIN_SUB_SHARE));
  const rest = subs.slice(kept.length);
  const restAmount = rest.reduce((sum, s) => sum + s.amount, 0);
  const node = (name: string, amount: number, note?: string): FlowNode => ({
    id: `${category.id}/${name}`,
    name,
    amount,
    color: category.color,
    level: "sub",
    side: category.side,
    parent: category.id,
    children: [],
    subs: [],
    note,
  });
  return [
    ...kept.map((s) => node(s.name, s.amount)),
    ...(restAmount > 0
      ? [node(rest.length === 1 ? rest[0].name : "Other", restAmount, rest.length > 1 ? `${rest.length} smaller ${category.name} sub categories` : undefined)]
      : []),
  ].map((n) => ({ ...n, note: n.note ?? `in ${category.name}` }));
}

/** Lay a column out top to bottom, padding thin nodes up to a readable label slot. */
function placeColumn(nodes: FlowNode[], x: number, scale: number, top: number, labelOut: boolean): PlacedNode[] {
  let y = top;
  return nodes.map((node) => {
    const h = Math.max(node.amount * scale, 2);
    const slot = Math.max(h, SLOT[node.level]);
    const placed = {
      ...node,
      x,
      y: y + (slot - h) / 2,
      h,
      labelY: y + slot / 2,
      labelOut: labelOut || node.children.length === 0,
    };
    y += slot + NODE_GAP;
    return placed;
  });
}

function columnHeight(nodes: FlowNode[], scale: number): number {
  return nodes.reduce((sum, n, i) => sum + Math.max(n.amount * scale, 2, SLOT[n.level]) + (i > 0 ? NODE_GAP : 0), 0);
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
  // Sub categories by default. A phone always gets the category view: five
  // columns of labels don't fit, and a category's tooltip still lists its sub categories.
  const [detailChoice, setDetailChoice] = useState(true);
  const narrow = width > 0 && width < 520;
  const detailed = detailChoice && !narrow;

  const totalIncome = income.reduce((sum, c) => sum + c.amount, 0);
  const totalExpense = expenses.reduce((sum, c) => sum + c.amount, 0);
  const net = totalIncome - totalExpense;
  const hubTotal = Math.max(totalIncome, totalExpense);

  const layout = useMemo(() => {
    if (width === 0 || hubTotal === 0) return null;

    const categoryNodes = (data: CategorySpending[], max: number, side: "in" | "out", palette: readonly string[]) =>
      condenseCategories(data, max).map((c, i) => {
        const node: FlowNode = {
          id: `${side}:${c.category}`,
          name: c.category,
          amount: c.amount,
          color: palette[i % palette.length],
          level: "category",
          side,
          children: [],
          subs: c.subs,
        };
        if (detailed) node.children = subNodes(node, c.subs, hubTotal);
        return node;
      });

    const left = categoryNodes(income, MAX_INCOME_NODES, "in", CATEGORY_PALETTES.blue);
    // Spending more than came in means the gap was drawn from what you already had.
    if (net < 0) {
      left.push({
        id: "in:__savings",
        name: "From savings",
        amount: -net,
        color: DEFICIT_COLOR,
        level: "category",
        side: "in",
        children: [],
        subs: [],
        note: "Spending above income for this period",
      });
    }
    const right = categoryNodes(expenses, MAX_EXPENSE_NODES, "out", CATEGORY_PALETTES.red);
    if (net > 0) {
      right.push({
        id: "out:__saved",
        name: "Saved",
        amount: net,
        color: SAVED_COLOR,
        level: "category",
        side: "out",
        children: [],
        subs: [],
        note: "Income left after expenses",
      });
    }
    const leftSubs = left.flatMap((n) => n.children);
    const rightSubs = right.flatMap((n) => n.children);

    // Labels sit outside the outermost nodes, so the flows get whatever the labels don't.
    const labelWidth = narrow ? 84 : detailed ? 136 : 132;
    const xFirst = labelWidth;
    const xLast = width - labelWidth - NODE_WIDTH;
    const xHub = (xFirst + xLast) / 2;
    // Detailed: sub categories at the edges, categories halfway to the hub.
    const xLeftCat = detailed ? (xFirst + xHub) / 2 : xFirst;
    const xRightCat = detailed ? (xHub + xLast) / 2 : xLast;
    const scale = FLOW_HEIGHT / hubTotal;
    const top = 6;

    const columns = [leftSubs, left, right, rightSubs];
    const height = Math.max(FLOW_HEIGHT, ...columns.map((c) => columnHeight(c, scale))) + top * 2;
    // Centre each column on the hub so the ribbons fan out evenly.
    const place = (nodes: FlowNode[], x: number, labelOut: boolean) =>
      placeColumn(nodes, x, scale, (height - columnHeight(nodes, scale)) / 2, labelOut);
    const leftPlaced = place(left, xLeftCat, !detailed);
    const rightPlaced = place(right, xRightCat, !detailed);
    const leftSubsPlaced = place(leftSubs, xFirst, true);
    const rightSubsPlaced = place(rightSubs, xLast, true);
    const hubH = hubTotal * scale;
    const hubY = (height - hubH) / 2;

    const links: PlacedLink[] = [];
    const byId = new Map([...leftSubsPlaced, ...rightSubsPlaced].map((n) => [n.id, n]));
    let inOffset = hubY;
    for (const node of leftPlaced) {
      links.push({ owner: node.id, color: node.color, path: ribbon(node.x + NODE_WIDTH, node.y, xHub, inOffset, node.h) });
      inOffset += node.h;
      // Sub categories feed into their category, stacked top to bottom.
      let into = node.y;
      for (const child of node.children) {
        const sub = byId.get(child.id)!;
        links.push({ owner: sub.id, color: node.color, path: ribbon(sub.x + NODE_WIDTH, sub.y, node.x, into, sub.h) });
        into += sub.h;
      }
    }
    let outOffset = hubY;
    for (const node of rightPlaced) {
      links.push({ owner: node.id, color: node.color, path: ribbon(xHub + NODE_WIDTH, outOffset, node.x, node.y, node.h) });
      outOffset += node.h;
      let from = node.y;
      for (const child of node.children) {
        const sub = byId.get(child.id)!;
        links.push({ owner: sub.id, color: node.color, path: ribbon(node.x + NODE_WIDTH, from, sub.x, sub.y, sub.h) });
        from += sub.h;
      }
    }

    const nodes = [...leftSubsPlaced, ...leftPlaced, ...rightPlaced, ...rightSubsPlaced];
    return { nodes, links, height, hubY, hubH, xHub };
  }, [width, hubTotal, income, expenses, net, detailed, narrow]);

  const activeNode = (layout && active && layout.nodes.find((n) => n.id === active)) || null;
  // Hovering a category lights up its sub categories; hovering a sub category, its category.
  const lit = new Set<string>();
  if (activeNode) {
    lit.add(activeNode.id);
    if (activeNode.parent) lit.add(activeNode.parent);
    for (const child of activeNode.children) lit.add(child.id);
  }

  const shown = activeNode?.subs.slice(0, 6) ?? [];
  const toggle = (id: string) => setActive(active === id ? null : id);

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
        <div className="mb-2 flex flex-wrap items-center justify-between gap-x-5 gap-y-2">
          <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-[var(--text-secondary)]">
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
          {!narrow && (
          <div className="flex items-center gap-0.5 rounded-lg bg-[var(--gridline)] p-0.5">
            {[
              { value: false, label: "Categories" },
              { value: true, label: "Sub categories" },
            ].map((opt) => (
              <button
                key={opt.label}
                onClick={() => {
                  setDetailChoice(opt.value);
                  setActive(null);
                }}
                aria-pressed={detailed === opt.value}
                className={cn(
                  "rounded-md px-2.5 py-1 text-xs font-semibold transition-colors",
                  detailed === opt.value
                    ? "bg-[var(--surface-card)] text-[var(--text-primary)] shadow-sm"
                    : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]",
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
          )}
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
              {layout.links.map((link) => (
                <path
                  key={link.owner}
                  d={link.path}
                  fill={link.color}
                  fillOpacity={active === null ? 0.28 : lit.has(link.owner) ? 0.55 : 0.08}
                  className="cursor-pointer transition-[fill-opacity] duration-150"
                  onMouseEnter={() => setActive(link.owner)}
                  onClick={() => toggle(link.owner)}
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

              {layout.nodes.map((node) => {
                // "Out" means away from the hub: further left on the income side, further right on spending.
                const toLeft = (node.side === "in") === node.labelOut;
                const labelX = toLeft ? node.x - 6 : node.x + NODE_WIDTH + 6;
                const anchor = toLeft ? "end" : "start";
                const dim = active !== null && !lit.has(node.id);
                // Labels that sit over the ribbons get a white halo so they stay legible.
                const halo = node.labelOut ? {} : { stroke: "white", strokeWidth: 3, paintOrder: "stroke" as const };
                const nameMax = narrow ? 11 : node.level === "sub" ? 14 : detailed ? 14 : 18;
                return (
                  <g
                    key={node.id}
                    className="cursor-pointer"
                    opacity={dim ? 0.4 : 1}
                    onMouseEnter={() => setActive(node.id)}
                    onClick={() => toggle(node.id)}
                  >
                    <rect x={node.x} y={node.y} width={NODE_WIDTH} height={node.h} rx={3} fill={node.color} />
                    {node.level === "sub" ? (
                      <text
                        x={labelX}
                        y={node.labelY + 3.5}
                        textAnchor={anchor}
                        className="fill-[var(--text-primary)] text-[10.5px]"
                      >
                        {truncate(node.name, nameMax)}
                        <tspan className="chart-data-label fill-[var(--text-secondary)] tabular-nums">
                          {" "}
                          {formatCompactCurrency(node.amount)}
                        </tspan>
                      </text>
                    ) : (
                      <>
                        <text
                          x={labelX}
                          y={node.labelY - 2}
                          textAnchor={anchor}
                          className="fill-[var(--text-primary)] text-[11px] font-medium"
                          {...halo}
                        >
                          {truncate(node.name, nameMax)}
                        </text>
                        <text
                          x={labelX}
                          y={node.labelY + 11}
                          textAnchor={anchor}
                          className="chart-data-label fill-[var(--text-secondary)] text-[10px] tabular-nums"
                          {...halo}
                        >
                          {formatCompactCurrency(node.amount)}
                          {!narrow && ` · ${Math.round((node.amount / hubTotal) * 100)}%`}
                        </text>
                      </>
                    )}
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
