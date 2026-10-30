import * as THREE from "three";
import { G, SIGNBOARD, lotSign, type LotModel } from "@/lib/world";
import type { LevelInfo } from "@/lib/lost-and-found";
import { drawLot } from "@/components/world/kit/buildings";
import { B, grp, merge, put, root, cylinderGeo, type Group } from "@/components/world/kit/core";
import type { SignEntry } from "@/components/world/kit/signs";

// ── A level's stage: what stays put, and what can be tapped ─────────────────
// Everything is drawn with Money Town's building kit. The scenery bakes into
// one merged mesh, like a lot; each lost thing, coin and container gets a mesh
// of its own, because each one is picked and moves on its own.

/** How a moving part ends up: turned about its pivot, shifted, and sized per axis. */
export interface Opening {
  rx?: number;
  ry?: number;
  rz?: number;
  dy?: number;
  sx?: number;
  sy?: number;
  sz?: number;
}

/** Something that can be picked up. Its geometry is centred on `centre`, so it pops about itself. */
export interface Piece {
  geometry: THREE.BufferGeometry;
  centre: THREE.Vector3;
  /** Shut away in this container until it's opened. */
  inside?: number;
}

export interface MovingPart {
  geometry: THREE.BufferGeometry;
  pivot: THREE.Vector3;
  open: Opening;
}

export interface Container {
  name: string;
  /** The part that stays, if there is one: a rowing boat lifts whole. */
  body: THREE.BufferGeometry | null;
  parts: MovingPart[];
}

export interface BuiltScene {
  halfW: number;
  halfD: number;
  radius: number;
  scenery: THREE.BufferGeometry;
  items: Piece[];
  coins: Piece[];
  containers: Container[];
  signs: SignEntry[];
}

const COIN_GOLD = "#f2c14e";

/** A gold coin lying flat, its centre at (x, y, z). */
function coinModel(g: Group, x: number, y: number, z: number) {
  put(g, cylinderGeo(0.09, 0.09, 0.03, 14), COIN_GOLD, x, y, z);
  put(g, cylinderGeo(0.05, 0.05, 0.036, 10), "#c9962e", x, y, z);
}

export class Stage {
  /** Everything that stays put, drawn from the ground (y = 0 is the grass). */
  readonly r = root();
  /** The same, standing on the paving: y = 0 here is G above the grass. */
  readonly g: Group;
  private readonly itemRoots = new Map<string, { group: Group; inside?: number }>();
  private readonly coinRoots: { group: Group; inside?: number }[] = [];
  private readonly boxes: { name: string; body: Group; parts: { group: Group; pivot: THREE.Vector3; open: Opening }[] }[] = [];
  private readonly signs: SignEntry[] = [];

  constructor(
    private readonly info: LevelInfo,
    readonly halfW: number,
    readonly halfD: number,
  ) {
    this.g = grp(this.r, 0, G, 0);
  }

  /** A group to draw one lost thing into, in world coordinates. */
  item(id: string, inside?: number): Group {
    if (!this.info.items.some((it) => it.id === id)) throw new Error(`${id} isn't on ${this.info.id}'s list`);
    const group = root();
    this.itemRoots.set(id, { group, inside });
    return group;
  }

  coin(x: number, y: number, z: number, inside?: number) {
    const group = root();
    coinModel(group, x, y, z);
    this.coinRoots.push({ group, inside });
  }

  /** A new container. Draw what stays in `body`, and what moves in the groups `part()` returns. */
  container(name: string) {
    const body = root();
    const box = { name, body, parts: [] as { group: Group; pivot: THREE.Vector3; open: Opening }[] };
    const index = this.boxes.push(box) - 1;
    return {
      index,
      body,
      /** A moving part: draw it round the origin of the group this returns, which sits at (x, y, z). */
      part: (x: number, y: number, z: number, open: Opening) => {
        const group = root();
        box.parts.push({ group, pivot: new THREE.Vector3(x, y, z), open });
        return group;
      },
    };
  }

  /** A whole Money Town lot, its name on its board. */
  lot(model: LotModel, name: string, x: number, z: number, y = 0) {
    drawLot(grp(this.r, x, y, z), model);
    const sign = lotSign(model, name);
    if (sign) this.signs.push({ kind: "board", sign: { ...sign, x: sign.x + x, y: sign.y + y + G, z: sign.z + z } });
    if (model.kind === "house") {
      const place = { x: x + SIGNBOARD.x, y: y + G + 0.92, z: z + SIGNBOARD.z + 0.05, w: 1.46, h: 0.7 };
      this.signs.push({ kind: "poster", place, name, balance: "Welcome", negative: false, border: model.roof });
    }
  }

  /** A name board on any wall: the frame here, the face and words from the sign mesh. Faces +z. */
  board(x: number, y: number, z: number, w: number, h: number, text: string, face: string, ink: string, border: string) {
    B(this.r, w + 0.12, h + 0.12, 0.08, border, x, y, z - 0.05, 0.03);
    this.signs.push({ kind: "board", sign: { x, y, z, w, h, text, face, ink, border } });
  }

  finish(): BuiltScene {
    const piece = ({ group, inside }: { group: Group; inside?: number }): Piece => {
      const geometry = merge(group.parts);
      const centre = geometry.boundingBox!.getCenter(new THREE.Vector3());
      geometry.translate(-centre.x, -centre.y, -centre.z);
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();
      return { geometry, centre, inside };
    };
    const items = this.info.items.map(({ id }) => {
      const it = this.itemRoots.get(id);
      if (!it) throw new Error(`${this.info.id} never placed ${id}`);
      return piece(it);
    });
    return {
      halfW: this.halfW,
      halfD: this.halfD,
      radius: Math.max(this.halfW, this.halfD),
      scenery: merge(this.r.parts),
      items,
      coins: this.coinRoots.map(piece),
      containers: this.boxes.map(({ name, body, parts }) => ({
        name,
        body: body.parts.length > 0 ? merge(body.parts) : null,
        parts: parts.map(({ group, pivot, open }) => ({ geometry: merge(group.parts), pivot, open })),
      })),
      signs: this.signs,
    };
  }
}

export function disposeScene(scene: BuiltScene) {
  scene.scenery.dispose();
  for (const piece of [...scene.items, ...scene.coins]) piece.geometry.dispose();
  for (const box of scene.containers) {
    box.body?.dispose();
    for (const part of box.parts) part.geometry.dispose();
  }
}
