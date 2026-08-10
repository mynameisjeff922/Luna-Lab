/**
 * Category color palettes. Plain data, deliberately kept out of any "use
 * client" file — Server Components (like income-analysis.tsx) need to import
 * this directly to color-match a category across a donut legend and other
 * visualizations, and importing a plain constant from a client module doesn't
 * reliably cross the RSC boundary the way importing a component does.
 */
export const CATEGORY_PALETTES = {
  blue: ["#2a78d6", "#5598e7", "#86b6ef", "#b7d3f6", "#184f95", "#cde2fb"],
  red: ["#e34948", "#ec8383", "#f5b8b8", "#b83636", "#f8d1d1", "#8f2727"],
} as const;
