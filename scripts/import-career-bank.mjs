/**
 * Career bank → Supabase, for Job Hunt's fit scores and tailored CVs.
 *
 *   node scripts/import-career-bank.mjs           # dry run: parse and report
 *   node scripts/import-career-bank.mjs --write   # store it
 *
 * Reads Resume/career-bank/*.md on this computer, parses them with the app's
 * own parser (src/lib/career-bank.ts — Node runs the TypeScript directly), and
 * stores the result as the `career-bank` app setting. Run it again after
 * editing the bank; every fit score follows at once, since scores are worked
 * out when the page is read.
 *
 * The bank stays out of the repository (it's public): it lives in the files
 * and in the database, never in code.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseCareerBank } from "../src/lib/career-bank.ts";

for (const line of readFileSync(".env.local", "utf8").split("\n")) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m) process.env[m[1]] = m[2].trim();
}

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!SUPABASE_URL || !SERVICE_KEY) throw new Error("SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing from .env.local");

const dir = join("Resume", "career-bank");
const read = (name) => readFileSync(join(dir, name), "utf8");
const bank = parseCareerBank({
  index: read("index.md"),
  experience: read("experience.md"),
  projects: read("projects.md"),
  skills: read("skills.md"),
  profile: read("profile.md"),
});

const bullets = bank.entries.reduce((n, e) => n + e.variants.length, 0);
console.log(`Roles: ${bank.roles.map((r) => `${r.title} @ ${r.company}`).join("; ")}`);
console.log(`Entries: ${bank.entries.length} (${bullets} bullet variants), skills: ${bank.skills.length}, education: ${bank.education.length}`);
console.log(`Headlines: ${bank.profile.headlines.length}, summaries: ${bank.profile.summaries.length}`);
const noVariants = bank.entries.filter((e) => !e.variants.length).map((e) => e.id);
if (noVariants.length) console.log(`No variants (never used as bullets): ${noVariants.join(", ")}`);
if (!bank.profile.name || !bank.roles.length || !bank.skills.length) {
  throw new Error("The bank parsed nearly empty — check the files' format before writing.");
}

if (!process.argv.includes("--write")) {
  console.log("\nDry run. Add --write to store it.");
  process.exit(0);
}

const res = await fetch(`${SUPABASE_URL}/rest/v1/app_settings?on_conflict=key`, {
  method: "POST",
  headers: {
    apikey: SERVICE_KEY,
    Authorization: `Bearer ${SERVICE_KEY}`,
    "Content-Type": "application/json",
    Prefer: "resolution=merge-duplicates,return=minimal",
  },
  body: JSON.stringify({ key: "career-bank", value: bank, updated_at: new Date().toISOString() }),
});
if (!res.ok) throw new Error(`Supabase answered ${res.status}: ${await res.text()}`);
console.log("\nStored as the career-bank setting.");
