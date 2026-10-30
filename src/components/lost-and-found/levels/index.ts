import type { LevelInfo } from "@/lib/lost-and-found";
import { harbour } from "./harbour";
import { lanternFair } from "./lantern-fair";
import { marketDay } from "./market-day";
import type { BuiltScene } from "./stage";

const BUILDERS: Record<LevelInfo["id"], (info: LevelInfo) => BuiltScene> = {
  "market-day": marketDay,
  harbour,
  "lantern-fair": lanternFair,
};

export function buildLevel(info: LevelInfo) {
  return BUILDERS[info.id](info);
}
