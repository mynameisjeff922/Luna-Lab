/**
 * Lost & Found — hidden-object levels in Money Town's 3D style.
 *
 * Plain data, no three.js: the list beside the scene, the clues and the rules
 * live here so the page can show them without loading the 3D. Each level's
 * geometry is built by its own file in `components/lost-and-found/levels/`,
 * which looks its items up here by id, so the list and the scene can't disagree.
 */

export interface LostItem {
  id: string;
  name: string;
  /** Who lost it and where to look, as a riddle rather than a map. */
  clue: string;
}

export interface LevelInfo {
  id: "market-day" | "harbour" | "lantern-fair";
  title: string;
  difficulty: "Hard" | "Very hard" | "Expert";
  blurb: string;
  /** Moonlight, lit windows and lanterns. */
  night: boolean;
  items: LostItem[];
  /** Bonus gold coins hidden in the scene: each one found earns a hint. */
  coins: number;
}

export const LEVELS: LevelInfo[] = [
  {
    id: "market-day",
    title: "Market Day",
    difficulty: "Hard",
    blurb:
      "Twelve people came to the lost property desk this morning. Everything they lost is somewhere in the square — behind things, under things, inside things, or hiding among things just like it.",
    night: false,
    coins: 3,
    items: [
      { id: "umbrella", name: "Red umbrella", clue: "Mr. Abe left it leaning where the café's customers never go." },
      { id: "watch", name: "Wristwatch", clue: "A magpie fancied it, and flew it to the highest ridge on the square." },
      { id: "mug", name: "Sky-blue mug", clue: "One cup on the café terrace isn't the café's. Its owner's mug is the colour of a clear sky." },
      { id: "glasses", name: "Reading glasses", clue: "Lola Nena took them off to splash her face, on the side of the fountain that looks away from you." },
      { id: "wallet", name: "Brown wallet", clue: "The fruit seller packed it away by mistake, under a lid, on a bed of straw." },
      { id: "ring", name: "Gold ring", clue: "Gold among gold, resting on a flower's face." },
      { id: "ball", name: "Toy ball", clue: "A red-and-white ball, thrown out with the rubbish by someone who didn't look." },
      { id: "key", name: "Brass key", clue: "Posted by mistake, along with the morning's letters." },
      { id: "notebook", name: "Green notebook", clue: "Left in the boot of a parked car — not the red one." },
      { id: "phone", name: "Phone", clue: "It slipped between the slats of a park bench, and fell to the grass beneath." },
      { id: "teddy", name: "Teddy with a blue bow", clue: "A toddler dropped it where the grass grows tall enough to hide in." },
      { id: "scarf", name: "Striped scarf", clue: "Washed by mistake and hung out with a stranger's laundry. Red and white, and much longer than it is wide." },
    ],
  },
  {
    id: "harbour",
    title: "Harbour Morning",
    difficulty: "Very hard",
    blurb:
      "The fishing fleet came in at dawn, and the tide left a lot behind. Twelve more reports on the desk — on the quay, on the boats, down on the beach, and under the pier when the water's low.",
    night: false,
    coins: 3,
    items: [
      { id: "compass", name: "Brass compass", clue: "The skipper locked it away for safety, on the deck of the boat with the blue hull." },
      { id: "cap", name: "Captain's cap", clue: "The wind took it. It came down on the very top of the quay crane." },
      { id: "spyglass", name: "Spyglass", clue: "The keeper set it down on the lighthouse gallery, on the side that looks away from the harbour." },
      { id: "boot", name: "Red wellington", clue: "Yellow boots dry on the rack behind the fish market. One of them isn't yellow." },
      { id: "tackle", name: "Tackle box", clue: "Whoever turned the old rowing boat over for the winter never checked underneath." },
      { id: "charm", name: "Silver fish charm", clue: "A fish that was never alive, lying on the ice with the ones that were." },
      { id: "bottle", name: "Message in a bottle", clue: "It bobbed in on the tide and stuck in the shade among the pier's legs." },
      { id: "necklace", name: "Shell necklace", clue: "Left on a hook in a beach hut — the one with the striped door." },
      { id: "anchor", name: "Anchor keyring", clue: "It dropped into a crab pot, and the pot went back on the stack." },
      { id: "duck", name: "Rubber duck", clue: "Out among the yellow floats, where no float has a beak." },
      { id: "ticket", name: "Ferry ticket", clue: "Someone pinned it to the board round the back of the ticket office, and forgot." },
      { id: "sunhat", name: "Straw sunhat", clue: "It rolled along the sand and stopped on top of the tallest sandcastle." },
    ],
  },
  {
    id: "lantern-fair",
    title: "Lantern Fair",
    difficulty: "Expert",
    blurb:
      "The fair stays open till midnight, and the dark hides everything. Twelve last reports before the desk closes — up on the big wheel, in the tents, and among the prizes on every stall.",
    night: true,
    coins: 3,
    items: [
      { id: "rabbit", name: "Stuffed rabbit", clue: "A child left it riding the big wheel, in the gondola painted green." },
      { id: "locket", name: "Silver locket", clue: "It caught on a carousel horse. Look for the only black one." },
      { id: "fan", name: "Blue paper fan", clue: "Tucked in among the red ones on the souvenir stall." },
      { id: "mask", name: "Fox mask", clue: "A row of masks on the back wall of the mask stall, and one with pointed ears." },
      { id: "stub", name: "Golden ticket", clue: "It fell through the slats of the bench beside the stage." },
      { id: "pocketwatch", name: "Pocket watch", clue: "The ticket seller locked it in the cash box on the counter." },
      { id: "lantern", name: "Blue lantern", clue: "Every lantern on the strings is red or gold, except one that someone hung high." },
      { id: "balloon", name: "Runaway balloon", clue: "It floated up and caught in the tallest tree at the fair." },
      { id: "bracelet", name: "Pearl bracelet", clue: "Dropped in the prize crate at the ring toss, under the lid." },
      { id: "shoe", name: "Little red shoe", clue: "Kicked off behind the big tent, where nobody walks." },
      { id: "apple", name: "Green toffee apple", clue: "On the sweet stall, one apple isn't like the rest." },
      { id: "drumstick", name: "Drumstick", clue: "The band's drummer left one inside the striped tent, by the big drum." },
    ],
  },
];

export function levelById(id: string | null | undefined): LevelInfo | null {
  return LEVELS.find((level) => level.id === id) ?? null;
}

// ── Rules ───────────────────────────────────────────────────────────────────

/** Seconds added to the clock for a tap on nothing. Stops tapping everything in sight. */
export const MISS_PENALTY = 10;
/** Seconds added to the final time per hint used. */
export const HINT_PENALTY = 30;
export const START_HINTS = 2;
/** How close (world units) a tap must land to a lost thing to count, for fingers on small things. */
export const TAP_ALLOWANCE = 0.22;

/** Final time (seconds, penalties included) → rank. */
export const RANKS: { rank: string; max: number }[] = [
  { rank: "S", max: 5 * 60 },
  { rank: "A", max: 8 * 60 },
  { rank: "B", max: 12 * 60 },
  { rank: "C", max: Infinity },
];

export function rankFor(seconds: number): string {
  return RANKS.find((r) => seconds <= r.max)!.rank;
}
