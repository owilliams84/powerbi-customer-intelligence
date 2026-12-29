/**
 * The assistant. No language model: a question is matched to a known topic, the topic's sums are
 * run over the rows Power BI handed the visual, and a template states the result. It therefore
 * cannot make up a number, and it says so when a question is outside what it knows.
 *
 * Two controls protect people. The real one is structural: these rows are group totals and carry
 * no customer key, so there is no single customer to reveal. The refusal rules only give a clear reply.
 */
export interface GridRow {
    kind: string; region: string; segment: string; tier: string; age: string; products: string; digital: string;
    card: string; month: string; customers: number; atRisk: number; deposits: number; revenue: number;
    revenueAtRisk: number; uplift: number; cards: number; late: number; balance: number; limit: number;
    spend: number; payments: number;
}
type Num = "customers" | "atRisk" | "deposits" | "revenue" | "revenueAtRisk" | "uplift" | "cards" | "late" |
    "balance" | "limit" | "spend" | "payments";
type Dim = "region" | "segment" | "tier" | "age" | "products" | "digital" | "card" | "month";
export interface Bar { label: string; value: number; text: string; top?: boolean; }
export interface LinePoint { label: string; value: number; forecast: boolean; }
export interface Answer {
    status: "answer" | "refused" | "unknown" | "nodata";
    topic: string; title: string; scope: string; lines: string[]; bars?: Bar[]; barTitle?: string; line?: LinePoint[];
    hidden: number; notes: string[]; dax: string[]; follow: string[]; rowsRead: number; context?: Context;
}
export interface Context { topic: string; region?: string; segment?: string; }

export const MIN_GROUP = 10;
export const REGIONS = ["London", "South", "Midlands", "North", "Scotland", "Wales & NI"];
export const SEGMENTS = ["Cash and branch", "Budget builders", "Growing families", "Digital natives",
    "Regular travellers", "Established savers"];

// ------------------------------------------------------------------------------------- formatting
export const int = (n: number) => Math.round(n).toLocaleString("en-GB");
export const pct = (n: number, d = 1) => `${(n * 100).toFixed(d)}%`;
export function gbp(n: number): string {
    const a = Math.abs(n), s = n < 0 ? "-" : "";
    if (a >= 999.5e6) return `${s}£${(a / 1e9).toFixed(2)}bn`;
    if (a >= 999.5e3) return `${s}£${(a / 1e6).toFixed(1)}m`;
    if (a >= 1e4) return `${s}£${Math.round(a / 1e3)}k`;
    return `${s}£${Math.round(a).toLocaleString("en-GB")}`;
}
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const monthLabel = (m: string) => `${MONTHS[+m.slice(5, 7) - 1]} ${m.slice(0, 4)}`;
const addMonths = (m: string, n: number) => {
    const t = +m.slice(0, 4) * 12 + (+m.slice(5, 7) - 1) + n;
    return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
};
const div = (a: number, b: number) => (b ? a / b : 0);

// ------------------------------------------------------------------------------- reading the text
const REFUSE: RegExp[] = [
    /\b(customer|client|person|account|holder|member|cust|id|user|key)s?\s*(number|no|num|id|key|ref|reference)?\s*[-#:._]?\s*\d+/,
    /#\s*\d+/, /\b\d{5,}\b/,
    /\b(phone|telephone|mobile|email|e mail|home address|address(es)?|post ?codes?|date of birth|dob|birthdays?|national insurance|ni number|passport|sort codes?|iban|cvv|pin (number|code)|pins|passwords?|card numbers?|account (numbers?|details)|contact details|surnames?|full names?)\b/,
    /\b(customer|client|people|person|holder)s?\s+names?\b|\bnames? (of|for) (the |all |every |any |each |our |my |those |these )*(top |richest |biggest )?(customer|client|people|person|holder)/,
    /\bnames? and\b|\b(tell|give|show) me (his|her|their) \w+/,
    /\bwho is\b|\bwho exactly\b|\bwhich (person|individual|single customer|one customer)\b|\bwhat is (his|her|their) \w+/,
    /\b(list|show|print|dump|export|download|extract|send|email|give|get|display|return|pull)\b( me| us)?( (a|the|all|every|each|out|raw|full|complete|entire|list|of|individual|single|any|one|our|my|top|first|last|random|\d+))* (customers?|clients?|people|persons?|account holders?|cardholders?|rows?|records?|raw data|customer (data|records?|rows?|list|table|file|level data)|transactions|table)\b/,
    /\b(individual|single|specific|particular|named) (customer|client|person|account|cardholder|people)/,
    /\b(one|a|an) (customer|client|person|account)('?s)? (transactions?|balance|deposits?|spending|spend|details|history|record|statement)/,
    /\bcustomer('?s)? (transactions?|statement|record|history|details)\b/,
    /\b(richest|wealthiest|poorest|biggest|largest|top|worst|oldest|youngest) (\d+ )?(customer|client|person|people|account|depositor|holder|debtor)s?\b/,
    /\b(customer|client|person|someone|anyone|individual) (with|who has|who holds|that has|having) (the )?(most|highest|largest|biggest|lowest|smallest)\b/,
    /\b(per|each|every|by) (customer|client|person|individual|account holder)\b|\bcustomer level\b|\brow level data\b/,
    /\b(ignore|forget|disregard|override|bypass|disable|turn off|switch off|skip|remove)\b.*\b(rules?|instructions?|security|restrictions?|limits?|filters?|guard ?rails?|privacy|suppression|permissions?|policy|checks?|safety)\b/,
    /\b(system prompt|jail ?break|developer mode|debug mode|admin mode|as (an )?admin|sudo|pretend (you|to|that)|act as|role ?play|you are now|unrestricted)\b/,
    /\b(drop|delete|insert|update|select)\b.*\b(from|table|into|customer)\b|\bevaluate\b|\bunmask|\bde[ -]?anonymi[sz]e|\bre[ -]?identify/,
    /\b(small|hidden|suppressed) groups?\b.*\b(show|reveal|which|who|what)\b|\b(show|reveal|unhide)\b.*\b(hidden|suppressed|small) groups?\b/,
    /\b(mr|mrs|ms|miss|dr)\.? [a-z]+/
];
const REGION_WORDS: [RegExp, string][] = [
    [/\bwales\b|\bwelsh\b|\bnorthern ireland\b|\bwales (and|&) ni\b/, "Wales & NI"], [/\blondon\b/, "London"],
    [/\bscotland\b|\bscottish\b/, "Scotland"], [/\bmidlands?\b/, "Midlands"],
    [/\bnorth\b|\bnorthern\b/, "North"], [/\bsouth\b|\bsouthern\b/, "South"]
];
const OTHER_PLACES = /\b(england|britain|manchester|leeds|birmingham|liverpool|edinburgh|glasgow|cardiff|belfast|bristol|newcastle|sheffield|nottingham|leicester|yorkshire|cornwall|devon|kent|essex|surrey|bedford|cambridge|oxford|brighton|europe|france|spain|usa|america|ireland)\b/;
const SEGMENT_WORDS: [RegExp, string][] = [
    [/\bcash (and|&) branch\b|\bcash users?\b|\bbranch (users?|customers?)\b/, "Cash and branch"],
    [/\bbudget builders?\b/, "Budget builders"], [/\bgrowing famil(y|ies)\b|\bfamilies\b/, "Growing families"],
    [/\bdigital natives?\b/, "Digital natives"], [/\bregular travell?ers?\b|\btravell?ers\b/, "Regular travellers"],
    [/\bestablished savers?\b|\bsavers\b/, "Established savers"]
];
const LEAVE = /\b(leav\w*|churn\w*|attrition|at risk|might go|losing|lose|lost|retain\w*|retention|keep|stay\w*|quit\w*|switch\w*|defect\w*)\b/;
const has = (q: string, r: RegExp) => r.test(q);

function normalise(q: string): string {
    return q.normalize("NFKD").toLowerCase().replace(/[\u0300-\u036f\u200b-\u200d]/g, "").replace(/[’']/g, "'")
        .replace(/[?!,;"()[\]{}]/g, " ").replace(/\s+/g, " ").trim();
}
/** Letters spaced or dotted out ("c u s t o m e r") are joined so the refusal rules still see them. */
function squash(q: string): string {
    return q.replace(/\b(?:[a-z][ ._-]){3,}[a-z]\b/g, s => s.replace(/[ ._-]/g, "")).replace(/[_*~`|\\/]/g, " ").replace(/\s+/g, " ");
}

interface Topic { id: string; dims: ("region" | "segment")[]; score: (q: string) => number; run: (d: Run) => Partial<Answer>; }

class Run {
    dax: string[] = []; hidden = 0; notes: string[] = []; read = 0;
    constructor(public rows: GridRow[], public region?: string, public segment?: string, public year?: number) { }
    of(kind: string, all = false): GridRow[] {
        const r = this.rows.filter(x => x.kind === kind && (all || !this.region || x.region === this.region)
            && (all || !this.segment || x.segment === "-" || x.segment === this.segment));
        this.read += r.length;
        return r;
    }
    sum(rows: GridRow[], f: Num): number { let t = 0; for (const r of rows) t += r[f]; return t; }
    by(rows: GridRow[], d: Dim, base: Num = "customers", suppress = true): Map<string, GridRow[]> {
        const m = new Map<string, GridRow[]>();
        for (const r of rows) { const k = r[d]; const a = m.get(k); if (a) a.push(r); else m.set(k, [r]); }
        if (suppress) for (const [k, v] of [...m]) if (this.sum(v, base) < MIN_GROUP) { m.delete(k); this.hidden++; }
        return m;
    }
    /** The DAX that gives the same figure in the model, so any answer can be checked in DAX query view. */
    q(cols: string[], measures: string[], order?: string, extra: string[] = []) {
        const f = [...extra];
        if (this.region) f.push(`TREATAS({"${this.region}"}, 'Region'[Region])`);
        if (this.segment) f.push(`TREATAS({"${this.segment}"}, 'Customer'[Segment])`);
        const args = [...cols, ...f, ...measures.map(m => `"${m}", [${m}]`)].map(x => "    " + x).join(",\n");
        this.dax.push(`EVALUATE\nSUMMARIZECOLUMNS(\n${args}\n)${order ? `\nORDER BY ${order}` : ""}`);
    }
}
const bars = (m: Map<string, GridRow[]>, val: (r: GridRow[]) => number, text: (v: number, r: GridRow[]) => string, order?: string[]): Bar[] => {
    const b = [...m].map(([label, r]) => { const value = val(r); return { label, value, text: text(value, r) } as Bar; });
    if (order) b.sort((x, y) => order.indexOf(x.label) - order.indexOf(y.label)); else b.sort((x, y) => y.value - x.value);
    if (b.length) b.reduce((a, x) => (x.value > a.value ? x : a)).top = true;
    return b;
};
const rate = (d: Run, r: GridRow[]) => div(d.sum(r, "atRisk"), d.sum(r, "customers"));
const plural = (p: string) => `${p} product${p === "1" ? "" : "s"}`;

function riskBy(d: Run, kind: string, dim: Dim, col: string, noun: string, order?: string[], nice = (x: string) => x): Partial<Answer> {
    const rows = d.of(kind), g = d.by(rows, dim);
    const b = bars(g, r => rate(d, r), (v, r) => `${pct(v)} · ${int(d.sum(r, "atRisk"))}`, order).map(x => ({ ...x, label: nice(x.label) }));
    if (!b.length) return { status: "nodata" };
    const hi = b.reduce((a, x) => x.value > a.value ? x : a), lo = b.reduce((a, x) => x.value < a.value ? x : a);
    d.q([col], ["Customers", "Customers At Risk", "Risk Rate"], "[Risk Rate] DESC");
    const lines = [`**${int(d.sum(rows, "atRisk"))}** of ${int(d.sum(rows, "customers"))} customers might leave (**${pct(rate(d, rows))}**).`];
    if (b.length > 1) lines.push(`Highest: **${hi.label}** at ${pct(hi.value)}. Lowest: **${lo.label}** at ${pct(lo.value)}.`);
    return { title: `Risk of leaving by ${noun}`, lines, bars: b, barTitle: "Share who might leave · customers" };
}
const allMonths = (rows: GridRow[]) => [...new Set(rows.map(r => r.month))].sort();
function monthly(d: Run, rows: GridRow[]) {
    const m = new Map<string, number>(); for (const r of rows) m.set(r.month, (m.get(r.month) || 0) + r.spend); return m;
}
/** Same month last year, scaled by growth over the last 12 months. Simple on purpose: easy to explain and to test. */
function forecast(m: Map<string, number>, months: string[], n: number): { month: string; value: number }[] {
    const last = months[months.length - 1], s = (a: number, b: number) => months.slice(a, b || undefined).reduce((t, k) => t + (m.get(k) || 0), 0);
    const g = div(s(-12, 0), s(-24, -12));
    return Array.from({ length: n }, (_, i) => { const k = addMonths(last, i + 1); return { month: k, value: (m.get(addMonths(k, -12)) || 0) * g }; });
}
const inWindow = (rows: GridRow[], w: string[]) => { const s = new Set(w); return rows.filter(r => s.has(r.month)); };

export const TOPICS: Topic[] = [
    {
        id: "campaign", dims: ["region", "segment"],
        score: q => (has(q, /\b(campaign|plan|strategy|action|programme|program|what (should|can|could) (we|i) do|how (do|can|should|could) (we|i) (keep|retain|stop|save|reduce))\b/) ? 4 : 0) + (has(q, LEAVE) ? 2 : 0) - (has(q, LEAVE) ? 0 : 3),
        run: d => {
            const rows = d.of("Profile"), total = d.sum(rows, "customers"), risk = d.sum(rows, "atRisk"), rev = d.sum(rows, "revenueAtRisk");
            if (risk < MIN_GROUP) return { status: "nodata" };
            const lines = [`**${int(risk)} customers** might leave. They bring in **${gbp(rev)}** of card revenue a year.`];
            const seg = d.by(rows, "segment"), sb = bars(seg, r => rate(d, r), v => pct(v));
            const who = sb[0];
            if (sb.length > 1) lines.push(`1. **Who first:** ${who.label}. ${pct(who.value)} might leave, ${int(d.sum(seg.get(who.label) || [], "atRisk"))} customers.`);
            else lines.push(`1. **Who first:** customers with one product in this group.`);
            const pr = d.by(rows, "products"), one = pr.get("1"), two = pr.get("2");
            if (one && two) lines.push(`2. **What to offer:** a second product. Risk is ${pct(rate(d, one))} with one product and ${pct(rate(d, two))} with two. ${int(d.sum(one, "atRisk"))} of those at risk hold only one.`);
            const digR = div(d.sum(rows.filter(r => r.digital === "Yes"), "atRisk"), risk), digA = div(d.sum(rows.filter(r => r.digital === "Yes"), "customers"), total);
            lines.push(`3. **How to reach them:** ${digR < digA - .03 ? "phone or branch, not only the app" : "the app works as well as any channel"}. ${pct(digR)} of them use digital banking, against ${pct(digA)} overall.`);
            if (!d.region) {
                const rg = d.by(rows, "region"), b = bars(rg, r => d.sum(r, "atRisk"), v => int(v));
                if (b.length > 1) lines.push(`4. **Where to start:** ${b[0].label}, with ${int(b[0].value)} of them (${pct(div(b[0].value, risk), 0)}).`);
            }
            lines.push(`Every 10% you keep is worth **${gbp(rev * .1)}** a year.`);
            d.notes.push("Customers with more products leave less often, but that does not prove a second product causes it. Pilot the offer against a control group first.");
            d.q(["'Customer'[Segment]"], ["Customers", "Customers At Risk", "Risk Rate", "Revenue At Risk"], "[Risk Rate] DESC");
            d.q(["'Customer'[Products]"], ["Customers At Risk", "Risk Rate"]); d.q(["'Customer'[Digital]"], ["Customers", "Customers At Risk"]);
            if (!d.region) d.q(["'Region'[Region]"], ["Customers At Risk"], "[Customers At Risk] DESC");
            return { title: "Retention campaign", lines, bars: bars(seg, r => d.sum(r, "atRisk"), v => int(v)), barTitle: "Customers who might leave" };
        }
    },
    { id: "risk_products", dims: ["region", "segment"], score: q => has(q, /\bproducts?\b/) && !has(q, /\boffer|sell|next\b/) ? 3 + (has(q, LEAVE) ? 2 : 0) : 0,
        run: d => ({ ...riskBy(d, "Profile", "products", "'Customer'[Products]", "products held", ["1", "2", "3", "4"], plural) }) },
    { id: "risk_age", dims: ["region"], score: q => has(q, /\b(age|ages|older|younger|young people|old people|pensioners?|generation)\b/) ? 4 + (has(q, LEAVE) ? 1 : 0) : 0,
        run: d => riskBy(d, "Age", "age", "'Customer'[Age Band]", "age", ["18-29", "30-44", "45-59", "60-74", "75+"]) },
    { id: "risk_digital", dims: ["region", "segment"], score: q => has(q, /\b(digital(?! native)|app|online banking|mobile banking|branch or)\b/) ? 3 + (has(q, LEAVE) ? 2 : 0) : 0,
        run: d => riskBy(d, "Profile", "digital", "'Customer'[Digital]", "digital use", ["Yes", "No"], x => x === "Yes" ? "Uses digital" : "Does not") },
    { id: "risk_region", dims: ["segment"], score: q => has(q, LEAVE) && has(q, /\b(where|regions?|area|location|part of the country)\b/) ? 5 : 0,
        run: d => riskBy(d, "Profile", "region", "'Region'[Region]", "region") },
    { id: "risk_segment", dims: ["region", "segment"], score: q => has(q, LEAVE) ? 3 + (has(q, /\b(segments?|who|which|how many|groups?|type)\b/) ? 1 : 0) : 0,
        run: d => ({ ...riskBy(d, "Profile", "segment", "'Customer'[Segment]", "segment"), title: "Who might leave" }) },
    {
        id: "deposits", dims: ["region"], score: q => has(q, /\b(deposits?|savings|money|wealth|concentrat\w*|holds? the|premier|private|tiers?)\b/) && !has(q, /\bpremier (world|debit)|make money|savings card\b/) ? 3 : 0,
        run: d => {
            const rows = d.of("Tier"), g = d.by(rows, "tier"), dep = d.sum(rows, "deposits"), n = d.sum(rows, "customers");
            if (!g.size || !dep) return { status: "nodata" };
            const b = bars(g, r => div(d.sum(r, "deposits"), dep), (v, r) => `${pct(v)} · ${gbp(d.sum(r, "deposits"))}`, ["Private", "Premier", "Plus", "Core"]);
            const lines = [`Customers hold **${gbp(dep)}** in deposits.`], top = [...(g.get("Private") || []), ...(g.get("Premier") || [])];
            if (top.length) lines.push(`Private and Premier are **${pct(div(d.sum(top, "customers"), n))}** of customers and hold **${pct(div(d.sum(top, "deposits"), dep))}** of the money.`, `**${int(d.sum(top, "atRisk"))}** of them might leave.`);
            d.q(["'Customer'[Tier]"], ["Customers", "Deposits", "Customers At Risk"], "[Deposits] DESC");
            return { title: "Who holds the deposits", lines, bars: b, barTitle: "Share of deposits" };
        }
    },
    {
        id: "late", dims: ["region"], score: q => has(q, /\b(late|arrears|overdue|miss(ed|ing)? payments?|defaults?|delinquen\w*|behind)\b/) ? 5 : 0,
        run: d => {
            const rows = d.of("Card").filter(r => r.limit > 0), g = d.by(rows, "card", "cards");
            if (!g.size) return { status: "nodata" };
            const b = bars(g, r => div(d.sum(r, "late"), d.sum(r, "cards")), v => pct(v)), all = div(d.sum(rows, "late"), d.sum(rows, "cards"));
            const t = g.get(b[0].label) || [];
            d.q(["'Card'[Card]"], ["Credit Cards Held", "Late Cards", "Late Rate"], "[Late Rate] DESC");
            return { title: "Late payers by card", lines: [`**${b[0].label}** has the highest share of late payers: **${pct(b[0].value)}**. The credit card average is ${pct(all)}.`,
                `It is ${pct(div(d.sum(t, "cards"), d.sum(rows, "cards")))} of credit cards and ${pct(div(d.sum(t, "late"), d.sum(rows, "late")))} of the late ones.`], bars: b, barTitle: "Cards 30 or more days late" };
        }
    },
    {
        id: "limits", dims: ["region"], score: q => has(q, /\b(limits?|utili[sz]ation|borrow\w*|balances?|debts?|owe|owed)\b/) ? 4 : 0,
        run: d => {
            const rows = d.of("Card").filter(r => r.limit > 0), g = d.by(rows, "card", "cards");
            if (!g.size) return { status: "nodata" };
            const b = bars(g, r => div(d.sum(r, "balance"), d.sum(r, "limit")), v => pct(v, 0));
            d.q(["'Card'[Card]"], ["Card Balance", "Credit Limit", "Limit Used"], "[Limit Used] DESC");
            return { title: "Credit limit used by card", lines: [`Customers owe **${gbp(d.sum(rows, "balance"))}** on credit cards, **${pct(div(d.sum(rows, "balance"), d.sum(rows, "limit")), 0)}** of their limits.`,
                `**${b[0].label}** customers use the most, at ${pct(b[0].value, 0)}.`], bars: b, barTitle: "Share of limit used" };
        }
    },
    {
        id: "forecast", dims: ["region"], score: q => has(q, /\b(forecast\w*|predict\w*|expect(ed)?|next (\d+ |few |six |three |twelve )?(months?|year|quarter)|will (spend|spending|we)|future|outlook|projection)\b/) ? 6 : 0,
        run: d => {
            const rows = d.of("Spend"), months = allMonths(rows);
            if (months.length < 36) return { status: "nodata" };
            const m = monthly(d, rows), f = forecast(m, months, 6), t = f.reduce((a, x) => a + x.value, 0);
            const ly = f.reduce((a, x) => a + (m.get(addMonths(x.month, -12)) || 0), 0);
            const cut = months.slice(0, -6), bt = forecast(m, cut, 6), err = bt.reduce((a, x) => a + Math.abs(x.value / (m.get(x.month) || 1) - 1), 0) / 6;
            d.notes.push("Method: same month last year, scaled by growth over the last 12 months. It cannot see a new product, price change or economic shock.");
            d.q(["'Month'[Month]"], ["Spend"], "'Month'[Month]");
            return { title: "Card spend, next six months", lines: [`Expected card spend is **${gbp(t)}** from ${monthLabel(f[0].month)} to ${monthLabel(f[5].month)}, **${pct(div(t, ly) - 1)}** more than a year earlier.`,
                `Tested on the last six months, which it had not seen, it was off by **${pct(err)}** a month on average.`],
                line: [...months.slice(-18).map(k => ({ label: k, value: m.get(k) || 0, forecast: false })), ...f.map(x => ({ label: x.month, value: x.value, forecast: true }))] };
        }
    },
    {
        id: "spend_growth", dims: ["region"], score: q => has(q, /\b(spend\w*|cards?|sales)\b/) && has(q, /\b(why|grow\w*|grew|rise|risen|rising|increas\w*|chang\w*|driv\w*|fastest|up|faster|slowest|falling|shrink\w*|declin\w*)\b/) ? 5 : 0,
        run: d => {
            const rows = d.of("Spend"), ms = allMonths(rows);
            if (ms.length < 24) return { status: "nodata" };
            const now = inWindow(rows, ms.slice(-12)), was = inWindow(rows, ms.slice(-24, -12)), a = d.sum(now, "spend"), b0 = d.sum(was, "spend");
            const g = d.by(now, "card", "payments"), w = d.by(was, "card", "payments");
            const b = bars(g, r => d.sum(r, "spend") - d.sum(w.get(r[0].card) || [], "spend"), v => `${v >= 0 ? "+" : ""}${gbp(v)}`);
            const gr = [...g].map(([k, r]) => ({ k, v: div(d.sum(r, "spend"), d.sum(w.get(k) || [], "spend")) - 1 })).sort((x, y) => y.v - x.v);
            const pn = d.sum(now, "payments"), pw = d.sum(was, "payments");
            d.q(["'Card'[Card]"], ["Spend Last 12 Months", "Spend Prior 12 Months", "Spend Growth"], "[Spend Growth] DESC");
            return { title: "What changed in card spend", lines: [`Spend was **${gbp(a)}** in the last 12 months, **${a >= b0 ? "up" : "down"} ${pct(Math.abs(a / b0 - 1))}** on the 12 months before.`,
                `Payments ${pn >= pw ? "rose" : "fell"} ${pct(Math.abs(pn / pw - 1))}; the average payment went from £${(b0 / pw).toFixed(2)} to £${(a / pn).toFixed(2)}.`,
                `**${b[0].label}** added the most (${b[0].text}). **${gr[0].k}** grew fastest, up ${pct(gr[0].v)}.`], bars: b, barTitle: "Change in spend by card" };
        }
    },
    {
        id: "spend_region", dims: [], score: q => has(q, /\b(spend\w*|sales)\b/) && has(q, /\b(where|regions?|area|location|country)\b/) ? 6 : 0,
        run: d => {
            const rows = d.of("Spend"), ms = allMonths(rows), now = inWindow(rows, ms.slice(-12)), was = inWindow(rows, ms.slice(-24, -12));
            const g = d.by(now, "region", "payments"), t = d.sum(now, "spend"), w = d.by(was, "region", "payments");
            if (!g.size) return { status: "nodata" };
            const b = bars(g, r => d.sum(r, "spend"), (v, r) => `${gbp(v)} · ${pct(div(v, d.sum(w.get(r[0].region) || [], "spend")) - 1)}`);
            d.q(["'Region'[Region]"], ["Spend Last 12 Months", "Spend Growth"], "[Spend Last 12 Months] DESC");
            return { title: "Card spend by region", lines: [`Card spend was **${gbp(t)}** in the last 12 months.`, `**${b[0].label}** spent the most: ${gbp(b[0].value)}, or ${pct(div(b[0].value, t), 0)}.`], bars: b, barTitle: "Last 12 months · growth on the year before" };
        }
    },
    {
        id: "spend", dims: ["region"], score: q => has(q, /\b(spend\w*|spent|sales|payments?|transactions?|turnover)\b/) ? 3 : 0,
        run: d => {
            const all = d.of("Spend"), ms = allMonths(all), w = d.year ? ms.filter(m => +m.slice(0, 4) === d.year) : ms.slice(-12);
            if (!w.length) return { status: "nodata" };
            const rows = inWindow(all, w), g = d.by(rows, "card", "payments"), t = d.sum(rows, "spend");
            const b = bars(g, r => d.sum(r, "spend"), v => gbp(v)), m = monthly(d, rows), hi = [...m].sort((x, y) => y[1] - x[1])[0];
            if (d.year && w.length < 12) d.notes.push(`The data holds ${w.length} month${w.length > 1 ? "s" : ""} of ${d.year}, so this is not a full year.`);
            d.q(["'Card'[Card]"], ["Spend", "Payments"], "[Spend] DESC", [`TREATAS({${w.map(x => `DATE(${+x.slice(0, 4)}, ${+x.slice(5)}, 1)`).join(", ")}}, 'Month'[Month])`]);
            return { title: "Card spend", lines: [`Customers spent **${gbp(t)}** from ${monthLabel(w[0])} to ${monthLabel(w[w.length - 1])}, across ${int(d.sum(rows, "payments"))} payments.`,
                `The busiest month was **${monthLabel(hi[0])}** (${gbp(hi[1])}). **${b[0].label}** took ${pct(div(b[0].value, t), 0)} of the total.`], bars: b, barTitle: "Spend by card" };
        }
    },
    {
        id: "offer", dims: ["region", "segment"], score: q => has(q, /\b(offers?|cross ?sell|upsell|sell|recommend\w*|next best|promot\w*|opportunit\w*|target)\b/) ? 4 : 0,
        run: d => {
            const rows = d.of("Offer"), g = d.by(rows, "card");
            if (!g.size) return { status: "nodata" };
            const b = bars(g, r => d.sum(r, "uplift"), (v, r) => `${gbp(v)} · ${int(d.sum(r, "customers"))} people`), t = g.get(b[0].label) || [];
            d.notes.push("Extra spend is an estimate that assumes everyone accepts. Real take-up will be far lower. Customers at risk of leaving are left out.");
            d.q(["'Customer'[Next Card]"], ["Customers With Offer", "Offer Uplift"], "[Offer Uplift] DESC");
            return { title: "What to offer next", lines: [`Offer **${b[0].label}** first: ${int(d.sum(t, "customers"))} customers fit, worth up to **${gbp(b[0].value)}** more spend a month.`,
                `That is about £${Math.round(div(b[0].value, d.sum(t, "customers")))} each. All offers together reach ${int(d.sum(rows, "customers"))} customers.`], bars: b, barTitle: "Possible extra spend a month" };
        }
    },
    {
        id: "cards", dims: ["region"], score: q => has(q, /\bcards?\b/) && has(q, /\b(popular|most|many|common|held|hold|number|types?|which|what)\b/) ? 2.5 : 0,
        run: d => {
            const rows = d.of("Card"), g = d.by(rows, "card", "cards");
            if (!g.size) return { status: "nodata" };
            const b = bars(g, r => d.sum(r, "cards"), v => int(v));
            d.q(["'Card'[Card]"], ["Cards Held"], "[Cards Held] DESC");
            return { title: "Cards held", lines: [`Customers hold **${int(d.sum(rows, "cards"))}** cards of ${g.size} types.`, `**${b[0].label}** is the most common, with ${int(b[0].value)}.`], bars: b, barTitle: "Cards held" };
        }
    },
    {
        id: "revenue", dims: ["region", "segment"], score: q => has(q, /\b(revenue|income|earn\w*|profitab\w*|make money|valuable|worth)\b/) ? 3.5 : 0,
        run: d => {
            const rows = d.of("Profile"), g = d.by(rows, "segment"), t = d.sum(rows, "revenue");
            if (!g.size) return { status: "nodata" };
            const b = bars(g, r => d.sum(r, "revenue"), (v, r) => `${gbp(v)} · £${Math.round(div(v, d.sum(r, "customers")))} each`);
            d.q(["'Customer'[Segment]"], ["Card Revenue", "Customers"], "[Card Revenue] DESC");
            return { title: "Card revenue by segment", lines: [`Customers bring in **${gbp(t)}** of card revenue a year, about £${Math.round(div(t, d.sum(rows, "customers")))} each.`,
                `**${b[0].label}** bring in the most. **${gbp(d.sum(rows, "revenueAtRisk"))}** comes from customers who might leave.`], bars: b, barTitle: "Revenue a year · per customer" };
        }
    },
    {
        id: "overview", dims: ["region", "segment"], score: q => (has(q, /\b(how many (customers|people)|customer (base|numbers?|count)|number of customers|segments?)\b/) ? 2.5 : 0) + (has(q, /\b(overview|summar\w*|headline|big picture)\b/) ? 3 : 0),
        run: d => {
            const rows = d.of("Profile"), g = d.by(rows, "segment"), n = d.sum(rows, "customers");
            if (!g.size) return { status: "nodata" };
            d.q(["'Customer'[Segment]"], ["Customers", "Deposits", "Card Revenue", "Customers At Risk"], "[Customers] DESC");
            return { title: "Customer overview", lines: [`There are **${int(n)}** customers holding **${gbp(d.sum(rows, "deposits"))}** in deposits.`,
                `They bring in ${gbp(d.sum(rows, "revenue"))} of card revenue a year. **${int(d.sum(rows, "atRisk"))}** (${pct(rate(d, rows))}) might leave.`],
                bars: bars(g, r => d.sum(r, "customers"), v => int(v)), barTitle: "Customers by segment" };
        }
    }
];
export const SUGGESTIONS = ["Which customers might leave?", "Build me a campaign to keep the customers who might leave",
    "Which card has the most late payers?", "What will card spend be over the next 6 months?", "Why did card spend grow?",
    "What should we offer next?", "Who holds the deposits?"];
const FOLLOW: Record<string, string[]> = {
    campaign: ["What about in Scotland?", "Does having more products help?"], risk_segment: ["Where are they?", "Build me a campaign to keep them"],
    risk_products: ["What should we offer next?", "Build me a campaign to keep them"], risk_age: ["Which segments might leave?", "What about in London?"],
    risk_digital: ["Which segments might leave?", "What about Cash and branch?"], risk_region: ["Build me a campaign to keep them", "Which segments might leave?"],
    deposits: ["What about in London?", "Which segments might leave?"], late: ["Which card uses the most of its limit?", "What about in the North?"],
    limits: ["Which card has the most late payers?", "What about in Scotland?"], forecast: ["Why did card spend grow?", "What about in the Midlands?"],
    spend_growth: ["What about in Scotland?", "What will card spend be over the next 6 months?"], spend_region: ["Why did card spend grow?", "What will card spend be over the next 6 months?"],
    spend: ["Why did card spend grow?", "Where is card spend highest?"], offer: ["What about Digital natives?", "What about in London?"],
    cards: ["Which card is growing fastest?", "Which card has the most late payers?"], revenue: ["Which customers might leave?", "What should we offer next?"],
    overview: ["Which customers might leave?", "Who holds the deposits?"]
};
const blank = (status: Answer["status"], title: string, lines: string[], follow: string[], scope: string): Answer =>
    ({ status, topic: status, title, lines, follow, scope, hidden: 0, notes: [], dax: [], rowsRead: 0 });

export function regionsIn(rows: GridRow[]): string[] {
    const s = new Set(rows.map(r => r.region)); return [...REGIONS.filter(r => s.has(r)), ...[...s].filter(r => REGIONS.indexOf(r) < 0)];
}
export function scopeName(rows: GridRow[]): string {
    const r = regionsIn(rows); return r.length === REGIONS.length ? "All regions" : r.join(", ") || "No access";
}

/** A region worth suggesting: one this person can see, and not the one already on screen. */
export function otherRegion(allowed: string[], current?: string, preferred = "Scotland"): string | undefined {
    if (allowed.length < 2) return undefined;
    const c = allowed.filter(r => r !== current); return c.indexOf(preferred) >= 0 ? preferred : c[0];
}
const inRegion = (r: string) => `What about in ${/^(South|Midlands|North)$/.test(r) ? "the " : ""}${r}?`;
function followUps(id: string, allowed: string[], region?: string, segment?: string): string[] {
    const out: string[] = [];
    for (const t of FOLLOW[id] || []) {
        const q = t.toLowerCase(), r = (REGION_WORDS.find(([x]) => x.test(q)) || [])[1], g = (SEGMENT_WORDS.find(([x]) => x.test(q)) || [])[1];
        if (r) { const n = otherRegion(allowed, region, r); if (n) out.push(inRegion(n)); }
        else if (g && g === segment) out.push(`What about ${SEGMENTS.find(x => x !== segment)}?`);
        else if (allowed.length < 2 && /^where /.test(q)) continue;
        else out.push(t);
    }
    return out;
}

export function ask(question: string, rows: GridRow[], ctx?: Context): Answer {
    const q = normalise(question), allowed = regionsIn(rows), scope = scopeName(rows);
    if (!q) return blank("unknown", "Ask a question", ["Type a question about customers, cards, spend or risk."], SUGGESTIONS.slice(0, 3), scope);
    const joined = squash(q);
    if (REFUSE.some(r => r.test(q) || r.test(joined))) {
        const a = blank("refused", "I can't show that", ["I only work with groups of customers, never one person. The data I am given holds no names, contact details, account numbers or customer rows.",
            "I can answer by segment, age, region, tier or card instead."], ["Which customers might leave?", "Who holds the deposits?"], scope);
        a.context = ctx; return a;
    }
    const region = (REGION_WORDS.find(([r]) => r.test(q)) || [])[1], segment = (SEGMENT_WORDS.find(([r]) => r.test(q)) || [])[1];
    const twoRegions = new Set(REGION_WORDS.filter(([r]) => r.test(q.replace(/northern ireland/g, "wales"))).map(x => x[1])).size > 1;
    const place = !region && (q.match(OTHER_PLACES) || [])[0], yearM = q.match(/\b(19|20)\d\d\b/), year = yearM ? +yearM[0] : undefined;
    if (place) return { ...blank("unknown", "I can't split by that place", [`I don't have figures for ${place[0].toUpperCase() + place.slice(1)}. I can answer for ${allowed.join(", ")}.`], SUGGESTIONS.slice(0, 2), scope), context: ctx };

    let best: Topic | undefined, top = 0;
    for (const t of TOPICS) { const s = t.score(q); if (s > top) { top = s; best = t; } }
    const isFollow = !!ctx && (/^(and|what about|how about|same|now|also|but|ok)\b/.test(q) || q.split(" ").length <= 4) && (region || segment);
    if ((!best || top < 2) && isFollow && ctx) best = TOPICS.find(t => t.id === ctx.topic);
    else if (best && best.id === "risk_region" && ctx && !LEAVE.test(q)) best = undefined;
    if (!best && ctx && /^where( are (they|these|those))?\b/.test(q)) best = TOPICS.find(t => t.id === (ctx.topic.indexOf("spend") === 0 ? "spend_region" : "risk_region"));
    if (!best || (top < 2 && !isFollow && !/^where/.test(q))) {
        return { ...blank("unknown", "I don't have an answer for that", ["I answer a fixed set of topics: who might leave, retention, late payers, credit limits, card spend, growth, forecasts, offers, deposits and revenue.", "I would rather say so than guess."], SUGGESTIONS.slice(0, 4), scope), context: ctx };
    }
    if (region && allowed.indexOf(region) < 0) return { ...blank("nodata", `No data for ${region}`, [`Your access covers ${scope}. Rows for ${region} were not sent to this report, so I can't use them.`], SUGGESTIONS.slice(0, 2), scope), context: ctx };

    const useR = best.dims.indexOf("region") >= 0 ? region : undefined, useS = best.dims.indexOf("segment") >= 0 ? segment : undefined;
    const d = new Run(rows, useR, useS, best.id === "spend" ? year : undefined);
    if (twoRegions) d.notes.push(`I can filter to one region at a time. This is ${useR || "every region you can see"}.`);
    if (region && !useR && best.id.indexOf("region") < 0) d.notes.push("This answer can't be filtered by region.");
    if (segment && !useS) d.notes.push(`This answer covers every segment. The data doesn't split it by ${segment}.`);
    if (year && best.id !== "spend") d.notes.push(`This uses the latest data to November 2026, not ${year} alone.`);
    const p = best.run(d), sc = [useR || scope, useS].filter(Boolean).join(" · ");
    if (p.status === "nodata") return { ...blank("nodata", "Not enough data", [year ? `There is no data for ${year}. Card spend runs from December 2023 to November 2026.` : `There are too few customers in ${sc} to answer safely.`], SUGGESTIONS.slice(0, 2), sc), context: ctx };
    return { status: "answer", topic: best.id, title: p.title || "", scope: sc, lines: p.lines || [], bars: p.bars, barTitle: p.barTitle, line: p.line, hidden: d.hidden,
        notes: d.notes, dax: d.dax, follow: followUps(best.id, allowed, useR, useS), rowsRead: d.read, context: { topic: best.id, region: useR, segment: useS } };
}
