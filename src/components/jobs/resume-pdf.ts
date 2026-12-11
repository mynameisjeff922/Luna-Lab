"use client";

import type { TailoredResume } from "@/lib/job-tailor";

/**
 * The suggested resume as a PDF, built in the browser with jsPDF (loaded only
 * when the button is pressed, like the invoice generator's).
 *
 * Real text, one column and the standard headings — what the career bank's
 * rules ask of a resume so an ATS can read it. US Letter, Helvetica. jsPDF's
 * built-in fonts only carry Latin-1 plus a few typographic marks, so anything
 * else is swapped for a plain equivalent first (`pdfText`).
 */

const PAGE_W = 612;
const PAGE_H = 792;
const MARGIN_X = 46;
const MARGIN_TOP = 44;
const MARGIN_BOTTOM = 44;
/** Body size before fitting; `downloadResumePdf` steps it down to fit one page. */
const DEFAULT_BODY = 9.6;
const LINE = 1.32;
const INK: [number, number, number] = [20, 24, 33];
const MUTED: [number, number, number] = [90, 98, 112];

/** Characters Helvetica in jsPDF can't draw, mapped to ones it can. */
function pdfText(s: string): string {
  return s
    .replace(/→/g, "->")
    .replace(/[≤]/g, "<=")
    .replace(/[≥]/g, ">=")
    .replace(/[×]/g, "x")
    .replace(/[‑‐]/g, "-")
    .replace(/[^\x00-\xff–—‘’“”•…€]/g, "");
}

export function resumeFileName(resume: TailoredResume, company: string | null, title: string): string {
  const slug = (s: string) =>
    s
      .replace(/[^A-Za-z0-9]+/g, " ")
      .trim()
      .split(/\s+/)
      .slice(0, 5)
      .join("-");
  const who = slug(resume.name) || "Resume";
  const what = slug(company || title);
  return `Resume_${who}${what ? `_${what}` : ""}.pdf`;
}

type JsPdfModule = typeof import("jspdf");

/** Draw the resume at a body size; the caller checks how many pages it took. */
function render({ jsPDF }: JsPdfModule, resume: TailoredResume, BODY: number) {
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const width = PAGE_W - MARGIN_X * 2;
  let y = MARGIN_TOP;

  const room = (needed: number) => {
    if (y + needed <= PAGE_H - MARGIN_BOTTOM) return;
    doc.addPage();
    y = MARGIN_TOP;
  };

  const text = (
    value: string,
    { size = BODY, bold = false, color = INK, align = "left", indent = 0, after = 0 }: {
      size?: number;
      bold?: boolean;
      color?: [number, number, number];
      align?: "left" | "center";
      indent?: number;
      after?: number;
    } = {},
  ) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(size);
    doc.setTextColor(...color);
    const lines: string[] = doc.splitTextToSize(pdfText(value), width - indent);
    const step = size * LINE;
    for (const line of lines) {
      room(step);
      doc.text(line, align === "center" ? PAGE_W / 2 : MARGIN_X + indent, y + size * 0.8, { align });
      y += step;
    }
    y += after;
  };

  const heading = (label: string) => {
    room(30);
    y += 7;
    text(label.toUpperCase(), { size: 10.5, bold: true });
    doc.setDrawColor(...MUTED);
    doc.setLineWidth(0.6);
    doc.line(MARGIN_X, y + 1, PAGE_W - MARGIN_X, y + 1);
    y += 5;
  };

  /** A bold left line with a muted date on the right, on one baseline. */
  const titleLine = (left: string, right: string) => {
    room(BODY * LINE * 2);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(BODY);
    const rightText = pdfText(right);
    const rightW = rightText ? doc.getTextWidth(rightText) + 10 : 0;
    doc.setFont("helvetica", "bold");
    const lines: string[] = doc.splitTextToSize(pdfText(left), width - rightW);
    doc.setTextColor(...INK);
    doc.text(lines[0], MARGIN_X, y + BODY * 0.8);
    if (rightText) {
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...MUTED);
      doc.text(rightText, PAGE_W - MARGIN_X, y + BODY * 0.8, { align: "right" });
    }
    y += BODY * LINE;
    if (lines.length > 1) text(lines.slice(1).join(" "), { bold: true });
  };

  const bullet = (value: string) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(BODY);
    const lines: string[] = doc.splitTextToSize(pdfText(value), width - 12);
    const step = BODY * LINE;
    lines.forEach((line, i) => {
      room(step);
      doc.setTextColor(...INK);
      if (i === 0) doc.text("•", MARGIN_X + 2, y + BODY * 0.8);
      doc.text(line, MARGIN_X + 12, y + BODY * 0.8);
      y += step;
    });
    y += 1.5;
  };

  // Header
  text(resume.name.toUpperCase(), { size: 17, bold: true, align: "center", after: 1 });
  if (resume.headline) text(resume.headline, { size: 11, align: "center", color: MUTED, after: 1 });
  text(resume.contact.join("  |  "), { size: 8.6, align: "center", color: MUTED, after: 4 });
  if (resume.summary) text(resume.summary, { after: 2 });

  // A hand-built resume can leave any section empty; its heading goes too.
  if (resume.skills.length) heading("Skills");
  for (const g of resume.skills) {
    // "Group: items" with the group in bold, wrapping as one paragraph.
    doc.setFont("helvetica", "bold");
    doc.setFontSize(BODY);
    const label = `${pdfText(g.group)}: `;
    const labelW = doc.getTextWidth(label);
    doc.setFont("helvetica", "normal");
    const lines: string[] = doc.splitTextToSize(pdfText(g.items.join(", ")), width - labelW);
    room(BODY * LINE);
    doc.setTextColor(...INK);
    doc.setFont("helvetica", "bold");
    doc.text(label, MARGIN_X, y + BODY * 0.8);
    doc.setFont("helvetica", "normal");
    doc.text(lines[0], MARGIN_X + labelW, y + BODY * 0.8);
    y += BODY * LINE;
    if (lines.length > 1) text(lines.slice(1).join(" "), { indent: labelW });
    y += 1;
  }

  if (resume.projects.length) {
    heading("Projects");
    for (const p of resume.projects) {
      titleLine(p.name, p.when);
      p.bullets.forEach(bullet);
      y += 3;
    }
  }

  if (resume.roles.length) heading("Work Experience");
  for (const r of resume.roles) {
    titleLine(`${r.title} — ${r.company}`, r.when);
    if (r.location) text(r.location, { size: 8.8, color: MUTED });
    r.bullets.forEach(bullet);
    y += 3;
  }

  if (resume.education.length) heading("Education");
  resume.education.forEach(bullet);

  return doc;
}

/**
 * Ways to make the resume shorter, gentlest first: smaller type, then fewer
 * bullets on older roles and projects, the least relevant going first (each
 * list is already in order of relevance). The on-screen suggestion stays
 * whole; only the PDF is fitted.
 */
const FIT_STEPS: { body: number; latest: number; older: number; projects: number; projectBullets: number; groups: number }[] = [
  { body: DEFAULT_BODY, latest: 6, older: 4, projects: 3, projectBullets: 2, groups: 5 },
  { body: 9.2, latest: 6, older: 4, projects: 3, projectBullets: 2, groups: 5 },
  { body: 8.8, latest: 6, older: 4, projects: 3, projectBullets: 2, groups: 5 },
  { body: 8.8, latest: 6, older: 3, projects: 2, projectBullets: 1, groups: 5 },
  { body: 8.8, latest: 5, older: 2, projects: 2, projectBullets: 1, groups: 5 },
  { body: 8.6, latest: 5, older: 2, projects: 2, projectBullets: 1, groups: 4 },
  { body: 8.6, latest: 5, older: 1, projects: 2, projectBullets: 1, groups: 4 },
  { body: 8.6, latest: 5, older: 1, projects: 1, projectBullets: 1, groups: 4 },
  { body: 8.6, latest: 4, older: 1, projects: 1, projectBullets: 1, groups: 4 },
];

function trimmed(resume: TailoredResume, step: (typeof FIT_STEPS)[number]): TailoredResume {
  return {
    ...resume,
    skills: resume.skills.slice(0, step.groups),
    roles: resume.roles.map((r, i) => ({ ...r, bullets: r.bullets.slice(0, i === 0 ? step.latest : step.older) })),
    projects: resume.projects.slice(0, step.projects).map((p) => ({ ...p, bullets: p.bullets.slice(0, step.projectBullets) })),
  };
}

/** Body sizes tried for a hand-built resume: type only, never a line dropped. */
const TYPE_STEPS = [DEFAULT_BODY, 9.2, 8.8, 8.6];

/**
 * The resume as a PDF document, fitted to one page where it can be. A
 * suggested resume (`trim`) also loses its least relevant lines to fit; a
 * hand-built one only gets smaller type, since every line in it was chosen,
 * and runs to a second page if it must.
 */
export async function resumePdf(resume: TailoredResume, { trim = true }: { trim?: boolean } = {}) {
  const lib = await import("jspdf");
  const steps = trim
    ? FIT_STEPS.map((step) => ({ body: step.body, resume: trimmed(resume, step) }))
    : TYPE_STEPS.map((body) => ({ body, resume }));
  // The last step is kept even if it still runs over: better two pages than none.
  let doc = render(lib, steps[0].resume, steps[0].body);
  for (let i = 1; i < steps.length && doc.getNumberOfPages() > 1; i++) doc = render(lib, steps[i].resume, steps[i].body);
  return doc;
}

/** One page, US Letter, as the career bank's rules ask. */
export async function downloadResumePdf(resume: TailoredResume, fileName: string, options?: { trim?: boolean }) {
  (await resumePdf(resume, options)).save(fileName);
}
