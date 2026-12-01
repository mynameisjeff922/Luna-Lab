/**
 * The skills and keywords Job Hunt looks for in a post, and the role family
 * ("niche") its title falls in.
 *
 * Pure: no imports, no "use client", so the server, the page and plain Node
 * (scripts) all use the same lists. Nothing here depends on the career bank —
 * a post's terms and niche are worked out once when it is collected and stored
 * on the row, and the fit score compares them with the career bank when the
 * page is read (src/lib/job-fit.ts).
 *
 * A term's `tags` are career-bank tags (Resume/career-bank/index.md, without
 * the #). A term with none can still be matched by a skill's name in
 * skills.md (Looker, n8n), and otherwise counts as a gap.
 */

export type TermKind = "tool" | "work" | "domain";

export interface Term {
  label: string;
  kind: TermKind;
  tags: string[];
  pattern: RegExp;
}

const tool = (label: string, tags: string[], pattern: RegExp): Term => ({ label, kind: "tool", tags, pattern });
const work = (label: string, tags: string[], pattern: RegExp): Term => ({ label, kind: "work", tags, pattern });
const domain = (label: string, tags: string[], pattern: RegExp): Term => ({ label, kind: "domain", tags, pattern });

/** Matched against lower-cased text. Order is the order chips appear in. */
export const TERMS: Term[] = [
  // BI and analytics
  tool("Power BI", ["power-bi"], /\bpower ?bi\b|\bpbi\b/),
  tool("DAX", ["dax"], /\bdax\b/),
  tool("Power Query", ["power-query"], /\bpower ?query\b/),
  tool("Data modeling", ["data-modeling"], /\bdata model(l)?ing\b|\bsemantic models?\b|\bstar schema\b|\bdimensional model/),
  tool("Tableau", ["tableau"], /\btableau\b/),
  tool("Looker", [], /\blooker\b|\bdata studio\b/),
  tool("Qlik", [], /\bqlik/),
  tool("SSRS", [], /\bssrs\b|\bpaginated reports?\b/),
  // SQL: the plain word counts as any of the user's SQL dialects.
  tool("SQL", ["sql", "tsql", "postgres"], /\bsql\b/),
  tool("SQL Server", ["tsql"], /\bt-?sql\b|\bsql server\b|\bmssql\b|\bssms\b|\bazure sql\b/),
  tool("PostgreSQL", ["postgres"], /\bpostgre(s|sql)\b|\bsupabase\b/),
  tool("MySQL", ["sql"], /\bmysql\b/),
  tool("BigQuery", ["sql"], /\bbigquery\b/),
  tool("Snowflake", [], /\bsnowflake\b/),
  tool("dbt", [], /\bdbt\b/),
  tool("ETL", [], /\betl\b|\belt\b|\bdata pipelines?\b/),
  tool("Data warehouse", [], /\bdata ?warehous|\bdata lake/),
  tool("Azure DevOps", ["azure-devops"], /\bazure devops\b/),
  tool("Azure", [], /\bazure\b(?! devops| sql)/),
  tool("AWS", [], /\baws\b|\bamazon web services\b/),
  tool("Python", ["python"], /\bpython\b|\bpandas\b/),
  tool("R", ["r"], /\br programming\b|\brstudio\b|\btidyverse\b|\bggplot/),
  tool("Machine learning", [], /\bmachine learning\b|\bdeep learning\b/),
  tool("Statistics", [], /\bstatistic(s|al)\b|\bregression\b|\ba\/b test/),
  // Spreadsheets and automation
  tool("Excel", ["excel"], /\b(ms |microsoft )?excel\b/),
  tool("VBA", ["vba"], /\bvba\b|\bmacros?\b/),
  tool("Google Sheets", ["google-sheets"], /\bgoogle sheets?\b|\bgsheets?\b/),
  tool("Apps Script", ["apps-script"], /\bapps? ?script\b|\bgoogle scripts?\b/),
  tool("Make.com", ["make"], /\bmake\.com\b|\bintegromat\b/),
  tool("Zapier", [], /\bzapier\b/),
  tool("n8n", [], /\bn8n\b/),
  tool("Power Automate", ["power-automate"], /\bpower automate\b/),
  tool("SharePoint", ["sharepoint"], /\bsharepoint\b/),
  tool("Airtable", [], /\bairtable\b/),
  // Business systems
  tool("NetSuite", ["netsuite"], /\bnetsuite\b/),
  tool("Salesforce", [], /\bsalesforce\b/),
  tool("HubSpot", [], /\bhubspot\b/),
  tool("GoHighLevel", [], /\bgo ?high ?level\b|\bghl\b/),
  tool("QuickBooks", [], /\bquickbooks\b|\bqbo\b/),
  tool("Xero", [], /\bxero\b/),
  tool("Shopify", [], /\bshopify\b/),
  tool("Notion", [], /\bnotion\b/),
  tool("ClickUp", [], /\bclickup\b/),
  tool("Asana", [], /\basana\b/),
  // Development
  tool("APIs", ["api"], /\bapis?\b|\brest ?api|\brestful\b|\bwebhooks?\b|\bpostman\b/),
  tool("Git", ["git"], /\bgit\b|\bgithub\b|\bgitlab\b|\bversion control\b/),
  tool("JavaScript", ["javascript"], /\bjavascript\b|\bnode\.?js\b/),
  tool("TypeScript", ["typescript"], /\btypescript\b/),
  tool("React", ["react"], /\breact(\.?js)?\b/),
  tool("Next.js", ["nextjs"], /\bnext\.?js\b/),
  tool("HTML/CSS", ["web"], /\bhtml5?\b|\bcss3?\b|\btailwind\b/),
  tool("WordPress", [], /\bwordpress\b/),
  tool("AI tools", ["ai", "prompting"], /\bchatgpt\b|\bclaude\b|\bopenai\b|\bllms?\b|\bgenerative ai\b|\bai tools?\b|\bprompt engineering\b/),
  tool("Graphic design", [], /\bgraphic design|\bcanva\b|\bphotoshop\b|\bfigma\b/),
  // Kinds of work
  work("Dashboards", ["dashboards"], /\bdashboards?\b|\bdata visuali[sz]ation\b/),
  work("Reporting", ["reporting"], /\breporting\b|\breports\b/),
  work("KPIs", ["reporting"], /\bkpis?\b/),
  work("Data cleaning", ["data-cleaning"], /\bdata cleans?ing\b|\bdata cleaning\b|\bclean(ing)? (the )?data\b/),
  work("Data quality", ["data-quality"], /\bdata (quality|integrity|accuracy|validation)\b|\breconcil/),
  work("Automation", ["automation"], /\bautomat(e|ed|ion|ions|ing)\b/),
  work("Forecasting", ["forecasting"], /\bforecast/),
  work("Documentation", ["documentation"], /\bdocumentation\b|\bsops?\b/),
  work("Stakeholder communication", ["stakeholder"], /\bstakeholders?\b/),
  work("Data entry", [], /\bdata entry\b/),
  work("Customer service", [], /\bcustomer (service|support)\b/),
  work("Cold calling", [], /\bcold call/),
  work("Lead generation", [], /\blead gen(eration)?\b/),
  work("Appointment setting", [], /\bappointment sett/),
  work("Social media", [], /\bsocial media\b/),
  work("SEO", [], /\bseo\b/),
  work("Copywriting", [], /\bcopywrit/),
  work("Video editing", [], /\bvideo edit/),
  work("Bookkeeping", [], /\bbookkeep/),
  work("Project management", [], /\bproject manag/),
  work("Recruiting", [], /\brecruit(ing|er|ment)\b|\btalent acquisition\b/),
  // Domains: context, not requirements, so they nudge the fit score rather than set it.
  domain("Healthcare", ["healthcare"], /\bhealth ?care\b|\bmedical\b|\bclinical\b|\bpatients?\b/),
  domain("Real estate", ["real-estate"], /\breal estate\b|\bproperty management\b|\brealtors?\b/),
  domain("E-commerce", ["ecommerce"], /\be-?commerce\b|\bamazon seller|\bonline stores?\b/),
  domain("Sales", ["sales"], /\bsales\b/),
  domain("Marketing", ["marketing"], /\bmarketing\b/),
  domain("Finance", ["finance"], /\bfinanc(e|ial)\b|\baccounting\b/),
  domain("Logistics", ["logistics"], /\blogistics\b|\bsupply chain\b/),
];

export const TERM_BY_LABEL = new Map(TERMS.map((t) => [t.label, t]));

/**
 * The terms a post names, in TERMS order, plus any tags the site itself put on
 * the post that the list doesn't know (OnlineJobs.ph's "Admin Data
 * Processing"), so the dashboard can count those too. Unknown tags never
 * affect the fit score.
 */
export function extractSkills(text: string, siteTags: string[] = []): string[] {
  const haystack = `${text}\n${siteTags.join("\n")}`.toLowerCase();
  const found = TERMS.filter((t) => t.pattern.test(haystack)).map((t) => t.label);

  const seen = new Set(found.map((f) => f.toLowerCase()));
  for (const raw of siteTags) {
    const tag = raw.replace(/\s+/g, " ").trim();
    if (!tag || tag.length > 40) continue;
    const lower = tag.toLowerCase();
    // A site tag a term already covers ("Power BI" → Power BI) isn't added twice.
    if (seen.has(lower) || TERMS.some((t) => t.pattern.test(lower))) continue;
    seen.add(lower);
    found.push(tag);
  }
  return found;
}

// --- Niches ----------------------------------------------------------------

/**
 * Role families, tested against the title in this order, so the first match
 * wins: "Power BI Virtual Assistant" is BI, "Sales Data Analyst" is data, and
 * "Data Entry Specialist" is admin, not data.
 */
export const NICHES: { name: string; pattern: RegExp }[] = [
  { name: "BI & Reporting", pattern: /\bpower ?bi\b|\bbusiness intelligence\b|\bbi\b|\breport(s|ing)? (developer|analyst|specialist|engineer)\b|\bdashboard|\btableau\b|\blooker\b/ },
  { name: "Data Engineering", pattern: /\bdata engineer|\betl\b|\banalytics engineer|\bdata warehouse|\bdatabase (developer|administrator)\b|\bdba\b/ },
  { name: "Data & Analytics", pattern: /\bdata (analyst|analytics|scientist|science|specialist)\b|\banalytics\b|\banalyst\b|\binsights\b|\bsql\b|\bstatistic/ },
  { name: "Spreadsheets & Automation", pattern: /\bexcel\b|\bgoogle sheets?\b|\bspreadsheet|\bapps script\b|\bautomation\b|\bzapier\b|\bmake\.com\b|\bpower automate\b|\bn8n\b|\bvba\b|\bairtable\b|\bgo ?high ?level\b|\bghl\b/ },
  { name: "HR & Recruiting", pattern: /\brecruit|\bhuman resources\b|\bhr\b|\btalent\b/ },
  { name: "Software & Web Dev", pattern: /\bdeveloper\b|\bengineer\b|\bprogrammer\b|\bfull[- ]?stack\b|\bfront[- ]?end\b|\bback[- ]?end\b|\bsoftware\b|\breact\b|\bnext\.?js\b|\bwordpress\b|\bweb dev/ },
  { name: "Finance & Bookkeeping", pattern: /\bbookkeep|\baccountant\b|\baccounting\b|\bfinanc|\bpayroll\b|\bquickbooks\b|\bxero\b|\btax\b|\bcpa\b/ },
  { name: "Marketing & Social Media", pattern: /\bmarketing\b|\bsocial media\b|\bseo\b|\bppc\b|\bads\b|\badvertising\b|\bcontent\b|\bcopywrit|\bcommunity\b|\bmarketer\b/ },
  { name: "Design & Video", pattern: /\bdesign|\bvideo\b|\beditor\b|\bgraphic|\bcanva\b|\banimat|\bux\b|\bui\b|\bthumbnail|\bvideograph/ },
  { name: "Sales & Lead Gen", pattern: /\bsales\b|\blead gen|\bappointment sett|\bcold call|\bcloser\b|\bbusiness development\b|\boutreach\b|\bsetter\b|\bsdr\b/ },
  { name: "Customer Support", pattern: /\bcustomer (service|support|success|care)\b|\bsupport (agent|specialist|representative)\b|\bchat support\b|\bcall center\b|\bcsr\b/ },
  { name: "Admin & VA", pattern: /\bvirtual assistant\b|\bva\b|\badmin|\bexecutive assistant\b|\bdata entry\b|\bassistant\b|\bsecretary\b|\boperations\b|\bcoordinator\b/ },
];

export const OTHER_NICHE = "Other";

export function classifyNiche(title: string): string {
  const lower = title.toLowerCase();
  return NICHES.find((n) => n.pattern.test(lower))?.name ?? OTHER_NICHE;
}
