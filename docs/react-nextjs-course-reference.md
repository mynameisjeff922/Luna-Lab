# React & Next.js Course — Reference

A condensed version of the Tech Academy **"Section 1. React / Section 2. React and Next.js"** training document (≈40 hours), including what is taught inside every linked tutorial. Use it as a checklist when starting or reviewing a project, instead of re-reading the whole course.

> **Version note (checked 2026-10):** the *Learn Next.js* course now targets **Next.js 16**, where `middleware.ts` is renamed **`proxy.ts`**. Projects on Next.js 15 (like the Personal Dashboard) still use `middleware.ts`; everything else below applies to both.

**Contents**
1. [Course outline](#1-course-outline)
2. [Concepts from the document itself](#2-concepts-from-the-document-itself)
3. [React Foundations (10 chapters)](#3-react-foundations--10-chapters)
4. [Learn Next.js, App Router (15 chapters)](#4-learn-nextjs-app-router--15-chapters)
5. [Pages Router (46 chapters)](#5-pages-router--46-chapters)
6. [TypeScript](#6-typescript)
7. [New-project checklist](#7-new-project-checklist)
8. [How the Personal Dashboard applies it](#8-how-the-personal-dashboard-applies-it)

---

## 1. Course outline

| # | Step | Link | Type |
|---|---|---|---|
| 1A | JavaScript Tutorial for Beginners ("Learn in 15 Minutes", Crash Course 2026) | https://www.youtube.com/watch?v=TioxU0wdMQg | Video |
| 1A | **Assignment:** build a basic HTML page and add JavaScript that makes it dynamic | — | Exercise |
| 1B | React (reading) + "What Is React?" | https://storage.googleapis.com/mini-courses/What%20Is%20React.mp4 | Video |
| 1B | Next.js (reading) + "What is Next.js?" | https://storage.googleapis.com/mini-courses/What%20is%20Next.js.mp4 | Video |
| 1B | Difference between a library and a framework | — | Reading |
| 1C | **React Foundations** (10 chapters) + essay | https://nextjs.org/learn/react-foundations | Tutorial |
| 2A | **Learn Next.js** (App Router, 15 chapters) + essay | https://nextjs.org/learn | Tutorial |
| 2A | **Pages Router** (46 chapters) + essay | https://nextjs.org/learn/pages-router | Tutorial |
| 2B | What is TypeScript? (Microsoft Web Wednesday, Aaron Powell) | https://learn.microsoft.com/en-us/shows/web-wednesday/what-is-typescript | Video |
| 2B | TypeScript website | https://www.typescriptlang.org/ | Reading |
| 2B | TypeScript tutorial in VS Code | https://code.visualstudio.com/docs/typescript/typescript-tutorial | Tutorial |

**Each essay answers the same two questions:** (1) What did you learn from the course? (2) How can you use it as a member of ROMTech's development team?

> The three videos hosted as YouTube/MP4 can't be read as text. Their topics are covered by the reading text in §2 and by the tutorials. The JavaScript video is a 15-minute beginner crash course: variables, data types, operators, conditionals, loops, functions, arrays/objects, and DOM basics.

---

## 2. Concepts from the document itself

### React
- An open-source **JavaScript library for building user interfaces** out of reusable **components**: self-contained pieces combining structure, styling and behavior.
- You **describe what the UI should look like for each state**, and React efficiently updates only the parts that change when data, input or state change (declarative UI).
- Created at Facebook by **Jordan Walke**, open-sourced in **2013**, now developed in the open by Meta and the community.
- Used by Amazon Shopping, Instagram, Microsoft Teams and Airbnb.

### Next.js
- An open-source **React framework for full-stack web apps**: React for the UI, plus the application structure needed for production.
- Framework features it adds:

| Feature | Meaning |
|---|---|
| File-based routing | Pages created from files and folders |
| Server-side rendering (SSR) | Pages built on the server per request |
| Static site generation (SSG) | Pages prebuilt ahead of time |
| Server Components | React components that run on the server |
| API routes | Backend endpoints that send and receive data |
| Image optimization | Automatic resizing, format conversion and lazy loading |
| Font optimization | Fonts loaded efficiently, with no layout shift |
| Metadata handling | Page titles, descriptions and social previews |
| Caching | Storing data or pages so they load faster |
| Deployment support | Tools for publishing online (Vercel) |

- Decides **where each part renders**: server, client, build time, or a mix. Good for fast loads, SEO, dynamic pages and backend logic, without hand-configuring tools.
- Created by **Vercel in 2016**; led by Vercel's core team with thousands of open-source contributors.
- Used by Nike, Claude, Spotify and OpenAI.

### Library vs framework
- **Library:** pre-made code your program **calls** when it needs a feature. Adding it changes nothing until your code calls it. *Your code is in charge.*
- **Framework:** a larger **structure your program is built inside**, with rules, patterns and built-in systems (routing, request handling, file layout). It **calls your code** at the right time (inversion of control). *The framework is in charge.*
- Hence: **React is a library** (you call it to build UI), **Next.js is a framework** (it organizes, renders and runs the whole app).

---

## 3. React Foundations — 10 chapters
https://nextjs.org/learn/react-foundations

| Ch | Title | What it teaches |
|---|---|---|
| 1 | About React and Next.js | The building blocks of a web app (UI, routing, data fetching, rendering, integrations, infrastructure, performance, scalability, developer experience). React = UI library; Next.js = framework that adds routing, data fetching, rendering and caching. Both can be adopted incrementally. |
| 2 | Rendering User Interfaces | The browser builds the **DOM** (a tree of nodes) from HTML. JavaScript and DOM methods can listen to events and select, add, update and delete elements. |
| 3 | Updating UI with JavaScript | Imperative DOM code (`getElementById`, `createElement`, `createTextNode`, `appendChild`). HTML is the initial content; the DOM is the live, updated content. **Imperative** ("how", step by step) vs **declarative** ("what", e.g. ordering a pizza vs cooking it). React is declarative. |
| 4 | Getting Started with React | `react` + `react-dom` (loaded from a CDN via an **import map**, `type="module"`). `createRoot(domNode).render(<h1/>)`. **JSX** isn't valid JavaScript, so **Babel** compiles it (`react/jsx-runtime`). |
| 5 | Building UI with Components | The three core concepts: **components, props, state**. Components are functions returning JSX, **Capitalized**, used like tags (`<Header />`), nested into **component trees**. |
| 6 | Displaying Data with Props | Props pass data **one way, parent → child**, as an object. Destructuring (`function Header({ title })`). `{}` puts JavaScript expressions in JSX (dot notation, template literals, ternaries for defaults). Render lists with `array.map()`, and give each item a unique **`key`** (prefer an id). |
| 7 | Adding Interactivity with State | Event handlers (`onClick`, `onChange`, `onSubmit`) passed by reference. **Hooks**: `const [likes, setLikes] = useState(0)`; calling the setter re-renders. State lives in the component that owns it; pass it down as props, and keep update logic in the owner. |
| 8 | From React to Next.js | Recaps components, props and state. React alone needs a lot of setup to scale, and newer features (Server/Client Components) need a framework, which is where Next.js comes in. |
| 9 | Installing Next.js | `npm install react@latest react-dom@latest next@latest` (Node 20.9+), `package.json` + lockfile, move code to **`app/page.js`** with `export default`, add the `"dev": "next dev"` script. Next auto-creates the **root layout** (`app/layout.js` with `<html>`, `<body>` and `metadata`). `useState` errors in a Server Component, which leads into ch. 10. |
| 10 | Server and Client Components | Server vs client **environments** and the **network boundary**. The server and client **module graphs**. The **RSC payload** (rendered server output plus placeholders for client components). Server Components are the default; opt in with **`'use client'`**. Move interactive bits (a Like button with `useState`) into a client component and import it into a server page. Fast Refresh. |

---

## 4. Learn Next.js (App Router) — 15 chapters
https://nextjs.org/learn/dashboard-app. Builds the **Acme financial dashboard** (invoices and customers) with Postgres, deployed to Vercel.

| Ch | Title | What it teaches |
|---|---|---|
| 1 | Getting Started | `npx create-next-app@latest … --example <starter> --use-pnpm`, `pnpm i`, `pnpm dev`. Folders: `/app` (routes and logic), `/app/lib` (utilities and data functions), `/app/ui` (components), `/public` (static assets). Placeholder data that later seeds the database. **TypeScript types for database rows** (`definitions.ts`), with union types like `status: 'pending' \| 'paid'`; Prisma or Drizzle can generate these in real projects. |
| 2 | CSS Styling | A global stylesheet imported in the root layout. **Tailwind** utility classes. **CSS Modules** (`*.module.css`, locally scoped class names). **`clsx`** for conditional class names. Also available: Sass and CSS-in-JS. |
| 3 | Optimizing Fonts and Images | **`next/font/google`** (fonts downloaded at build time and self-hosted, which avoids **CLS**, cumulative layout shift). Apply a font on `<body>` with `antialiased`, plus a secondary font with weights. **`next/image` `<Image>`**: lazy loading, responsive sizes, WebP/AVIF, and `width`/`height` to prevent layout shift. Desktop vs mobile images with `hidden md:block`. |
| 4 | Creating Layouts and Pages | **File-system routing** (folder = URL segment; `page.tsx` makes it public, so colocated files stay private). **`layout.tsx`** wraps child pages via `children`. **Partial rendering**: only the page swaps and the layout keeps its state. The **root layout** must contain `<html>` and `<body>`. |
| 5 | Navigating Between Pages | **`<Link>`** for client-side navigation with no full reload. Automatic **code-splitting per route**. **Prefetching** of links in the viewport (in production). **`usePathname()`** (needs `'use client'`) plus `clsx` to highlight the active link. |
| 6 | Setting Up Your Database | Push to GitHub and deploy to **Vercel**, which redeploys on push to main and gives each PR a preview URL. Create **Postgres** (Neon or Supabase) from the Storage tab. Env vars go in `.env`, which is listed in **`.gitignore`**. **Seed** via a `/seed` route, then delete it. A test query with a SQL `JOIN`. |
| 7 | Fetching Data | Use an API layer (Route Handlers) for third parties or client fetching; otherwise **query the database directly from async Server Components**. SQL via postgres.js (injection-safe). Fetch only what you need (`COUNT(*)`). **Request waterfalls** (sequential `await`) vs **parallel fetching with `Promise.all`**, which is still limited by the slowest request. |
| 8 | Static and Dynamic Rendering | **Static**: rendered at build or revalidation and served from a CDN (fast, cheap, SEO). Suits shared content. **Dynamic**: rendered per request (real-time, per-user data, cookies and search params). Suits dashboards. A dynamic page is **only as fast as its slowest fetch**. Revalidation. |
| 9 | Streaming | Send the route in chunks as they become ready. **`loading.tsx`** (page-level, built on Suspense) with **skeletons**. **Route groups** `(overview)` organise files without changing the URL. **`<Suspense fallback>`** per component, with each component fetching its own data. Group components in a wrapper to avoid "popping". Choose where boundaries go based on UX and data priority. |
| 10 | Adding Search and Pagination | **URL search params as state** (bookmarkable, shareable, server-rendered). `useSearchParams`, `usePathname`, `useRouter().replace`. **Debounce** with `use-debounce` (300ms). Reset `page=1` on a new search. Inputs use `defaultValue` (uncontrolled), because the URL holds the state. The server page reads `searchParams` (a Promise) and computes total pages. Pagination builds links with `URLSearchParams`. |
| 11 | Mutating Data | **Server Actions** (`'use server'`, no manual API endpoint, progressive enhancement). `<form action={…}>` receives **`FormData`**. **Zod** parsing (`z.coerce.number()`, `z.enum`, `.omit`). Store money as **cents**. **`revalidatePath()`** then **`redirect()`**. **Dynamic segments `[id]`** (`params` is a Promise). **`action.bind(null, id)`** to pass ids safely. Full create, update and delete. |
| 12 | Handling Errors | `try/catch` in Server Actions, returning a friendly message. **Call `redirect()` outside the try/catch**, because it works by throwing. **`error.tsx`** is a client-component boundary with `error` (incl. `digest`) and `reset()`. **`notFound()`** plus **`not-found.tsx`** for missing records; `notFound` takes precedence over `error.tsx`. |
| 13 | Improving Accessibility | **`eslint-plugin-jsx-a11y`** (part of `next/core-web-vitals`) catches things like missing `alt`. **Server-side validation** with `safeParse()` returning `error.flatten().fieldErrors`. **`useActionState`** connects action state to the form. ARIA: `aria-describedby` → an error container with `id` and **`aria-live="polite"`** so screen readers announce errors. |
| 14 | Adding Authentication | Authentication (who you are) vs authorization (what you can do). **NextAuth.js / Auth.js v5** (`next-auth@beta`), with `AUTH_SECRET` from `openssl rand -base64 32`. `auth.config.ts` holds `pages.signIn` and the `authorized` callback that guards `/dashboard`. **`proxy.ts`** (formerly `middleware.ts`) with a `matcher`, so protected routes don't render until checked. `auth.ts` holds the Credentials provider: zod-validated input, user lookup, **`bcrypt.compare`** (passwords stored hashed). An `authenticate` Server Action maps `AuthError` to messages. The login form uses `useActionState`, a `callbackUrl` and a hidden `redirectTo`. Sign out with a form calling `signOut({ redirectTo: '/' })`. |
| 15 | Adding Metadata | Why metadata matters (SEO, link sharing). **Config-based**: a `metadata` object or `generateMetadata()` in a layout or page. **File-based**: `favicon.ico`, `icon.*`, `opengraph-image.*`, `robots.txt`, `sitemap.xml`. **`title.template`** (`'%s \| Acme Dashboard'`) plus `default`, and `metadataBase`. |
| — | Next Steps | Where to go next in the docs. |

---

## 5. Pages Router — 46 chapters
https://nextjs.org/learn/pages-router. Builds a **markdown blog**. This is the *older* routing system: good for reading legacy code, but use the App Router (§4) for new work. The chapter count includes section intro pages and optional "Set up" (starter-code) pages.

| Chapters | Section | What it teaches |
|---|---|---|
| Intro | Why a framework | Bundling (webpack), compiling (Babel), code splitting, pre-rendering, data stores. Next.js gives page-based routing, per-page SSG/SSR, automatic code splitting, client-side routing with prefetching, built-in CSS/Sass, Fast Refresh and API routes. |
| 1–3 | Create a Next.js App | `npx create-next-app nextjs-blog --use-npm --example <learn-starter>` (Node 18+; on Windows use Git Bash/WSL). `npm run dev`, the welcome page, and editing a page with Fast Refresh. |
| 4–9 | Navigate Between Pages | **Pages = files in `pages/`** (`pages/posts/first-post.js` → `/posts/first-post`). **`<Link href>`** from `next/link` for client-side navigation, so there is no reload and state survives (shown with the "yellow background" test). Automatic code splitting and **prefetching** in production. Use a plain `<a>` for external sites. |
| 10–19 | Assets, Metadata, and CSS | Static files in **`public/`**. **`next/image`** (resizing, lazy loading). **`<Head>`** from `next/head` for title/meta. **`next/script`** for third-party JavaScript (`strategy`, `onLoad`). **CSS Modules**. A **Layout component** wrapping pages. **Global styles** via `pages/_app.js` (the only place global CSS can be imported). Polishing the layout. Styling tips: `clsx`, a custom `postcss.config.js`, Tailwind setup, and Sass (`.module.scss`). |
| 20–27 | Pre-rendering and Data Fetching | **Pre-rendering** (HTML generated ahead of time, then hydrated by JavaScript). The two forms: **Static Generation** (build time) and **Server-side Rendering** (per request), chosen per page. SSG with and without data. Blog data from markdown files (`gray-matter`). **`getStaticProps`** (server-only, runs at build time, only in pages). **`getServerSideProps(context)`** for request-time data. **Client-side fetching** for private, frequently changing pages, with the **SWR** hook (caching, revalidation, refetch on focus). |
| 28–36 | Dynamic Routes | **`pages/posts/[id].js`**. **`getStaticPaths`** returns `paths` and `fallback`, and `getStaticProps({ params })` fetches each post. Rendering markdown with `remark` / `remark-html` (`dangerouslySetInnerHTML`). Polishing the post and index pages (formatting dates with `date-fns`). Details: `getStaticPaths` can fetch from any source. `fallback: false` gives a 404, `true` serves a fallback then generates the page, `'blocking'` renders on the server then caches. **Catch-all** routes `[...id].js` (params as an array). The **`useRouter`** hook (`next/router`). A custom **`pages/404.js`**. |
| 37–40 | API Routes | **`pages/api/*.js`** exports `handler(req, res)` and runs server-side only. **Don't fetch your own API routes from `getStaticProps`/`getStaticPaths`**; call shared server code directly. Good for form POSTs (that code never ships to the browser). Preview Mode for draft CMS content. Dynamic API routes. |
| 41–46 | Deploying Your Next.js App | Push to GitHub. **Deploy to Vercel** (import the repo; push-to-deploy). What Vercel gives Next.js: automatic SSG/CDN, serverless SSR/API, **preview deployments per branch/PR**, and production on the default branch. Other hosting: any Node server (`npm run build` then `npm run start`). |

**Pages Router → App Router equivalents** (for translating old code):

| Pages Router | App Router |
|---|---|
| `pages/x.js` | `app/x/page.tsx` |
| `pages/_app.js` + Layout component | `app/layout.tsx` |
| `next/head` `<Head>` | `metadata` / `generateMetadata` |
| `getStaticProps` | async Server Component (cached fetch) |
| `getServerSideProps` | async Server Component that reads dynamic data, cookies or `searchParams` |
| `getStaticPaths` | `generateStaticParams` |
| `pages/api/x.js` `handler(req, res)` | `app/api/x/route.ts` exporting `GET`/`POST`… |
| `next/router` `useRouter` | `next/navigation` `useRouter` / `usePathname` / `useSearchParams` |
| `pages/404.js` | `app/not-found.tsx` |

---

## 6. TypeScript

### What is TypeScript? — Microsoft Web Wednesday (Aaron Powell)
- TypeScript is a **superset of JavaScript** designed to make writing JavaScript easier: all JavaScript is valid TypeScript, plus optional type syntax.
- What makes it different from JavaScript, and its key advantages: types catch mistakes before the code runs, and editors give better completions and refactoring.

### typescriptlang.org — main points
- **"JavaScript with syntax for types"**: a strongly typed language built on JavaScript, with better tooling at any scale.
- **Catch errors early in the editor** through tight editor integration.
- **Compiles to plain JavaScript** that runs anywhere JavaScript runs (browsers, Node.js, Deno, Bun). **Types are erased at build time.**
- **Type inference** gives strong tooling without extra code.
- **Adopt gradually**: add `// @ts-check` plus JSDoc to `.js` files, then convert piece by piece.
- **Describe your data** with `interface` and union types:
  ```ts
  interface Account { id: number; displayName: string; version: 1 }
  type Result = "pass" | "fail";
  ```
- Used by Angular, Vue, Jest, Redux and Deno. Resources: the Handbook, the Playground, and Download.

### TypeScript tutorial in VS Code
- VS Code doesn't bundle the compiler: `npm install -g typescript`, then `tsc --version`.
- Compile and run: `tsc helloworld.ts`, then `node helloworld.js` (the output drops the types; with an ES5 target, `let` becomes `var`).
- **IntelliSense**: syntax highlighting, completions, parameter help, hover info.
- **`tsconfig.json`**: `target` (e.g. `ES5`), `module` (e.g. `CommonJS`), **`outDir`** (keeps output separate, e.g. `out`), **`sourceMap: true`** (`.js.map` files for debugging). Without `files`, every `.ts` file in the folder tree is included.
- **Errors**: red squiggles and the Problems panel. **Quick Fixes** via the light bulb (e.g. unreachable code), and `editor.codeActionWidget.includeNearbyQuickFixes`.
- **Debugging**: F5 with the Node.js debugger, breakpoints in the `.ts` file, and the Run and Debug view (variables, call stack). If the debugger can't find the corresponding JavaScript, enable source maps and rebuild.
- In a Next.js project you don't run `tsc` to build (Next compiles TypeScript itself). Use `tsc --noEmit` only as a **type check**.

---

## 7. New-project checklist

**Setup**
- [ ] `create-next-app` with TypeScript, Tailwind, ESLint and the App Router; `@/` import alias
- [ ] `strict: true` in `tsconfig.json`; type check with `tsc --noEmit`
- [ ] Secrets in `.env*`, listed in `.gitignore`, documented in `.env.example`
- [ ] GitHub repo, then Vercel (preview URL per PR, production on `main`)

**Structure**
- [ ] File-system routes: `page.tsx` per route, a shared `layout.tsx`, route groups `(name)` for organising
- [ ] Server Components by default; `'use client'` only on interactive leaves
- [ ] Types for every database row; union types for fixed vocabularies

**UI and performance**
- [ ] `next/font` (no CLS), `next/image` with `width`/`height` and `alt`
- [ ] `<Link>` for internal navigation; `usePathname` for the active nav item
- [ ] `clsx` for conditional classes
- [ ] `loading.tsx` skeletons; `<Suspense>` around slow components
- [ ] Fetch in parallel (`Promise.all`); push each fetch down into the component that needs it

**Data**
- [ ] Query the database from Server Components; Route Handlers only for third parties or client callers
- [ ] Choose static vs dynamic rendering deliberately; use revalidation for static data
- [ ] Mutations via Server Actions or Route Handlers, then `revalidatePath` / `redirect`
- [ ] Validate every input on the server with **zod** (`safeParse`, `z.coerce` for form strings)
- [ ] Store money as integers (cents) or `numeric`, never floats

**State in the URL**
- [ ] Search, filters, pagination and selected period live in **search params**; debounce typing; reset `page` on a new search

**Errors**
- [ ] `error.tsx` (with `reset`), `global-error.tsx`, `not-found.tsx` + `notFound()`
- [ ] `redirect()` outside `try/catch`; return friendly messages from actions

**Accessibility**
- [ ] `jsx-a11y` lint rules clean (`next/core-web-vitals`)
- [ ] Every input has a label (a `<label>` or `aria-label`; a placeholder isn't one)
- [ ] Icon-only buttons have `aria-label`
- [ ] Field errors linked with `aria-describedby`, plus an `aria-live="polite"` region

**Auth (if needed)**
- [ ] Auth.js/NextAuth or a session cookie; route protection in `proxy.ts` (Next 16) / `middleware.ts` (Next 15)
- [ ] Hash passwords (bcrypt); `AUTH_SECRET` from `openssl rand -base64 32`

**Metadata**
- [ ] Root `metadata` with `title.template` (`'%s | App'`) + `default`; a title on every page
- [ ] `favicon`, `opengraph-image`; `robots.txt` / `sitemap.xml` for public sites

---

## 8. How the Personal Dashboard applies it

Applied in October 2026. See `AGENTS.md` → *Key patterns* for details.

| Course item | Where it lives in this repo |
|---|---|
| `loading.tsx` skeletons (ch. 9) | `src/app/loading.tsx`, `src/app/dashboard/loading.tsx`, `src/components/ui/skeleton.tsx` |
| `error.tsx` / `not-found.tsx` (ch. 12) | `src/app/error.tsx`, `src/app/dashboard/error.tsx`, `src/app/global-error.tsx`, `src/app/not-found.tsx` |
| Title template (ch. 15) | `src/app/layout.tsx` (`'%s \| Finance'`) |
| Search params as state (ch. 10) | `?month=` on Dashboard/Insights; Transactions `?q=&type=&category=&asset=&sort=&dir=` |
| Fetch in Server Components (ch. 7) | `src/lib/*-server.ts` readers passed to components as `initial` |
| Server-side zod validation (ch. 11, 13) | `src/lib/validate.ts`, used by every `src/app/api/*` write route |
| Accessible names (ch. 13) | `aria-label` on every icon button and form field |
| Route protection (ch. 14) | `src/middleware.ts` + `src/lib/session.ts` (one shared password rather than NextAuth: a single-user app) |
| Mutations | Route Handlers rather than Server Actions, because the password gate in `middleware.ts` only covers `/api/*`; a Server Action would need its own session check |
