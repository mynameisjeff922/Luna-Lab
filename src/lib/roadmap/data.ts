/**
 * Seed data for the Developer Roadmap.
 *
 * This is the starting state shipped in code. On first load it's written to
 * localStorage (key `developer-roadmap`); after that the stored copy wins, so
 * edits you make in the UI persist and this file is only the initial template.
 *
 * Seeded with Charlie Jeff's real progress:
 * - Frontend track (HTML/CSS → Next.js) completed while building this dashboard.
 * - Version Control is the current focus (Git & GitHub, in progress).
 * - Real shipped projects listed under `PROJECTS`.
 *
 * Phase 1 renders `profile`, `skills` and the timeline. `projects`, `achievements`
 * and `sprint` are seeded now so Phase 2 has real data to render immediately.
 */

import type { Achievement, Project, RoadmapState, Skill, Sprint } from "./types";

const skills: Skill[] = [
  // ── Frontend (the completed journey) ──────────────────────────────────────
  {
    id: "html-css",
    title: "HTML & CSS",
    description: "Semantic markup, the box model, flexbox & grid, responsive layouts.",
    category: "frontend",
    difficulty: "easy",
    status: "mastered",
    progress: 100,
    estimatedHours: 40,
    prerequisites: [],
    startedDate: "2025-01-06",
    completedDate: "2025-02-10",
    notes: "Comfortable hand-writing layouts. Tailwind now does the heavy lifting.",
    resources: [
      { id: "r-mdn-css", label: "MDN CSS reference", url: "https://developer.mozilla.org/en-US/docs/Web/CSS", type: "docs" },
    ],
    exampleProjects: ["finance-dashboard"],
    roadmapOrder: 1,
  },
  {
    id: "javascript",
    title: "JavaScript",
    description: "ES2015+ syntax, async/await, array methods, the DOM, modules.",
    category: "frontend",
    difficulty: "medium",
    status: "mastered",
    progress: 100,
    estimatedHours: 80,
    prerequisites: ["html-css"],
    startedDate: "2025-02-11",
    completedDate: "2025-04-01",
    notes: "Solid on closures and async. Still sharpening on generators.",
    resources: [
      { id: "r-js-info", label: "javascript.info", url: "https://javascript.info", type: "docs" },
    ],
    exampleProjects: ["wheel-of-topics"],
    roadmapOrder: 2,
  },
  {
    id: "typescript",
    title: "TypeScript",
    description: "Types, interfaces, unions, generics, and typing React props/state.",
    category: "frontend",
    difficulty: "medium",
    status: "mastered",
    progress: 100,
    estimatedHours: 60,
    prerequisites: ["javascript"],
    startedDate: "2025-04-02",
    completedDate: "2025-05-15",
    notes: "Used across the whole dashboard. Discriminated unions clicked here.",
    resources: [
      { id: "r-ts-hb", label: "TypeScript Handbook", url: "https://www.typescriptlang.org/docs/handbook/intro.html", type: "docs" },
    ],
    exampleProjects: ["finance-dashboard", "invoice-generator"],
    roadmapOrder: 3,
  },
  {
    id: "react",
    title: "React",
    description: "Components, hooks, state, effects, lifting state, composition.",
    category: "frontend",
    difficulty: "hard",
    status: "mastered",
    progress: 100,
    estimatedHours: 100,
    prerequisites: ["javascript", "typescript"],
    startedDate: "2025-05-16",
    completedDate: "2025-07-01",
    notes: "useEffect + localStorage pattern reused across every feature.",
    resources: [
      { id: "r-react", label: "react.dev learn", url: "https://react.dev/learn", type: "docs" },
    ],
    exampleProjects: ["finance-dashboard", "idea-board"],
    roadmapOrder: 4,
  },
  {
    id: "nextjs",
    title: "Next.js",
    description: "App Router, server vs. client components, routing, metadata, data fetching.",
    category: "frontend",
    difficulty: "hard",
    status: "project-complete",
    progress: 90,
    estimatedHours: 90,
    prerequisites: ["react"],
    startedDate: "2025-06-01",
    completedDate: "2025-07-10",
    notes: "This entire dashboard is App Router. Next: deeper on caching + RSC data.",
    resources: [
      { id: "r-next", label: "Next.js docs", url: "https://nextjs.org/docs", type: "docs" },
    ],
    exampleProjects: ["finance-dashboard", "land-tracker", "payroll-tracker"],
    roadmapOrder: 5,
  },

  // ── Version Control (current focus) ───────────────────────────────────────
  {
    id: "git-github",
    title: "Git & GitHub",
    description: "init, add/commit, remotes, push/pull, resolving conflicts, .gitignore.",
    category: "version-control",
    difficulty: "easy",
    status: "practicing",
    progress: 75,
    estimatedHours: 20,
    prerequisites: [],
    startedDate: "2026-07-14",
    completedDate: null,
    notes: "Comfortable with the full loop now — commits, remotes, branches, PRs, merges, revert.",
    resources: [
      { id: "r-git-docs", label: "Pro Git book", url: "https://git-scm.com/book/en/v2", type: "docs" },
      { id: "r-gh", label: "GitHub Skills", url: "https://skills.github.com", type: "course" },
    ],
    exampleProjects: [],
    roadmapOrder: 6,
  },
  {
    id: "branching",
    title: "Branching Strategy",
    description: "Feature branches, trunk-based dev, merge vs. rebase, naming conventions.",
    category: "version-control",
    difficulty: "easy",
    status: "practicing",
    progress: 70,
    estimatedHours: 12,
    prerequisites: ["git-github"],
    startedDate: "2026-07-XX", // TODO: set to when you actually started
    completedDate: null,
    notes: "Feature branches, naming, merging back to main.",
    resources: [],
    exampleProjects: [],
    roadmapOrder: 7,
  },
  {
    id: "pull-requests",
    title: "Pull Requests",
    description: "Opening PRs, code review etiquette, addressing feedback, squash merges.",
    category: "version-control",
    difficulty: "easy",
    status: "practicing",
    progress: 70,
    estimatedHours: 10,
    prerequisites: ["branching"],
    startedDate: "2026-07-XX", // TODO: set to when you actually started
    completedDate: null,
    notes: "Opened and merged real PRs, used Preview Deployments to check a branch before merging.",
    resources: [],
    exampleProjects: [],
    roadmapOrder: 8,
  },

  // ── Architecture ──────────────────────────────────────────────────────────
  {
    id: "sdlc",
    title: "SDLC",
    description: "Software development lifecycle: plan → build → test → release → maintain.",
    category: "architecture",
    difficulty: "medium",
    status: "learning",
    progress: 10,
    estimatedHours: 15,
    prerequisites: [],
    startedDate: "2026-07-29",
    completedDate: null,
    notes: "Started by rebuilding the Developer Roadmap module itself: plan → requirements → design → implement → test → deploy.",
    resources: [],
    exampleProjects: [],
    roadmapOrder: 9,
  },

  // ── Deployment ────────────────────────────────────────────────────────────
  {
    id: "deployment",
    title: "Deployment",
    description: "Building for production, environment variables, deploying to Vercel.",
    category: "deployment",
    difficulty: "medium",
    status: "practicing",
    progress: 45,
    estimatedHours: 20,
    prerequisites: ["nextjs"],
    startedDate: "2026-07-XX", // TODO
    completedDate: null,
    notes: "Deployed to Vercel with real env vars, used Preview Deployments to check branches before merging to main.",
    resources: [
      { id: "r-vercel", label: "Vercel docs", url: "https://vercel.com/docs", type: "docs" },
    ],
    exampleProjects: [],
    roadmapOrder: 10,
  },


  // ── AI-Assisted Development (off the main line, but real) ─────────────────
  {
    id: "ai-assisted-dev",
    title: "AI-Assisted Development",
    description: "Building with Claude Code — prompting, reviewing generated code, iterating.",
    category: "ai-assisted",
    difficulty: "medium",
    status: "practicing",
    progress: 70,
    estimatedHours: 30,
    prerequisites: [],
    startedDate: "2026-06-01",
    completedDate: null,
    notes: "This dashboard is built with Claude Code. Getting good at scoping tasks.",
    resources: [
      { id: "r-cc", label: "Claude Code docs", url: "https://docs.claude.com/en/docs/claude-code", type: "docs" },
    ],
    exampleProjects: ["finance-dashboard"],
    roadmapOrder: null,
  },

  // ── Soft Skills (off the main line) ───────────────────────────────────────
  {
    id: "tech-communication",
    title: "Technical Communication",
    description: "Writing clear commit messages, PR descriptions, and documentation.",
    category: "soft-skills",
    difficulty: "easy",
    status: "learning",
    progress: 30,
    estimatedHours: 15,
    prerequisites: [],
    startedDate: "2026-07-01",
    completedDate: null,
    notes: "",
    resources: [],
    exampleProjects: [],
    roadmapOrder: null,
  },
];

// Phase 2 data — seeded now so it's real when those sections ship.

const projects: Project[] = [
  {
    id: "finance-dashboard",
    title: "Finance Dashboard",
    description: "Personal finance analytics: net worth, income/expense trends, breakdown donuts.",
    status: "completed",
    skillsUsed: ["nextjs", "typescript", "react", "html-css"],
    url: null,
    completedDate: "2026-07-10",
  },
  {
    id: "land-tracker",
    title: "Land Payment Tracker",
    description: "Fixed 17-payment schedule tracker with progress + remaining balance.",
    status: "completed",
    skillsUsed: ["nextjs", "typescript", "react"],
    url: null,
    completedDate: "2026-07-12",
  },
  {
    id: "payroll-tracker",
    title: "PITC Payroll Tracker",
    description: "Invoice submission/payment tracker with estimated pay dates.",
    status: "completed",
    skillsUsed: ["nextjs", "typescript", "react"],
    url: null,
    completedDate: "2026-07-15",
  },
  {
    id: "invoice-generator",
    title: "Invoice Generator",
    description: "Semi-monthly service invoice, generated as a PDF with jsPDF.",
    status: "completed",
    skillsUsed: ["typescript", "react"],
    url: null,
    completedDate: "2026-07-08",
  },
  {
    id: "idea-board",
    title: "Idea Board",
    description: "Kanban board for features to build next, drag-and-drop between columns.",
    status: "completed",
    skillsUsed: ["react", "typescript"],
    url: null,
    completedDate: "2026-07-05",
  },
  {
    id: "wheel-of-topics",
    title: "Speaking Practice Wheel",
    description: "Spin-the-wheel speaking game with Web Audio sound, no asset files.",
    status: "completed",
    skillsUsed: ["javascript", "react", "typescript"],
    url: null,
    completedDate: "2026-06-20",
  },
];

const achievements: Achievement[] = [
  { id: "first-project", title: "Shipped It", description: "Complete your first project.", icon: "Rocket", unlocked: true, unlockedDate: "2026-06-20" },
  { id: "frontend-done", title: "Frontend Fluent", description: "Master the full frontend track.", icon: "Palette", unlocked: true, unlockedDate: "2026-07-10" },
  { id: "typescript-master", title: "Typed Up", description: "Master TypeScript.", icon: "Braces", unlocked: true, unlockedDate: "2025-05-15" },
  { id: "five-projects", title: "Prolific", description: "Complete 5 projects.", icon: "Trophy", unlocked: true, unlockedDate: "2026-07-12" },
  { id: "first-commit", title: "First Commit", description: "Make your first Git commit.", icon: "GitCommitHorizontal", unlocked: false, unlockedDate: null },
  { id: "first-pr", title: "First Pull Request", description: "Open your first pull request.", icon: "GitPullRequest", unlocked: false, unlockedDate: null },
  { id: "first-deploy", title: "Live in Production", description: "Deploy a project to production.", icon: "Globe", unlocked: false, unlockedDate: null },
  { id: "month-streak", title: "Consistent", description: "Learn for 30 days straight.", icon: "Flame", unlocked: false, unlockedDate: null },
];

const sprint: Sprint = {
  id: "sprint-git",
  title: "Sprint 1 — Version Control",
  focus: "Get comfortable with Git & GitHub end to end.",
  tasks: [
    { id: "t1", label: "Learn core Git commands (add, commit, log)", done: true },
    { id: "t2", label: "Create a GitHub account & repo", done: false },
    { id: "t3", label: "Understand branches", done: false },
    { id: "t4", label: "Push this project to GitHub", done: false },
    { id: "t5", label: "Deploy to Vercel", done: false },
  ],
};

export const SEED_ROADMAP: RoadmapState = {
  profile: {
    name: "Charlie Jeff",
    currentFocus: "sdlc",
    streakDays: 0,
  },
  skills,
  projects,
  achievements,
  sprint,
};

/** Rotating motivational quotes for the hero. Kept here so they're easy to edit. */
export const MOTIVATIONAL_QUOTES: { text: string; author: string }[] = [
  { text: "The expert in anything was once a beginner.", author: "Helen Hayes" },
  { text: "First, solve the problem. Then, write the code.", author: "John Johnson" },
  { text: "Programs must be written for people to read.", author: "Harold Abelson" },
  { text: "It always seems impossible until it's done.", author: "Nelson Mandela" },
  { text: "The only way to learn a new programming language is by writing programs in it.", author: "Dennis Ritchie" },
  { text: "Small daily improvements are the key to staggering long-term results.", author: "Unknown" },
];
