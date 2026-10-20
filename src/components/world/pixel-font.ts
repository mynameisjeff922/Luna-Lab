import { Pixelify_Sans } from "next/font/google";

/**
 * Money Town's retro-RPG lettering: a pixel face for the HUD and for the
 * names painted into the 3D scene. Only the Money Town page imports it, so
 * no other page downloads it.
 */
export const pixelFont = Pixelify_Sans({
  subsets: ["latin"],
  variable: "--font-pixel",
  display: "swap",
});
