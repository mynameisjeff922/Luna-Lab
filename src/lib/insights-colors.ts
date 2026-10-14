/**
 * Category color palettes. Plain data, deliberately kept out of any "use
 * client" file so both server and client code can import it.
 */
export const CATEGORY_PALETTES = {
  blue: ["#2a78d6", "#5598e7", "#86b6ef", "#b7d3f6", "#184f95", "#cde2fb"],
  red: ["#e34948", "#ec8383", "#f5b8b8", "#b83636", "#f8d1d1", "#8f2727"],
} as const;
