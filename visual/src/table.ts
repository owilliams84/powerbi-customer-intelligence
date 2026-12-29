import { GridRow } from "./engine";
/** One row per customer, with a meaningless row number and no personal details. */
export interface DotRow { segment: string; tier: string; region: string; products: number; next: string; risk: boolean; deposits: number; revenue: number; uplift: number; }
type Cell = unknown;
const key = (s: string) => s.toLowerCase().replace(/^(grid|sum of|count of)\s+/, "").replace(/[^a-z0-9]/g, "");
const s = (v: Cell) => (v === null || v === undefined || v === "" ? "-" : String(v));
const n = (v: Cell) => { const x = Number(v); return isFinite(x) ? x : 0; };

export type Mode = "customers" | "ask" | "empty";
export function readMode(names: string[]): Mode {
    const k = new Set(names.map(key)); return k.has("kind") ? "ask" : k.has("customerkey") ? "customers" : "empty";
}
function getter(names: string[]) {
    const ix = new Map(names.map((x, i) => [key(x), i] as [string, number]));
    return (r: Cell[], ...opts: string[]): Cell => { for (const o of opts) { const i = ix.get(o); if (i !== undefined) return r[i]; } return undefined; };
}
export function toDots(names: string[], rows: Cell[][]): DotRow[] {
    const g = getter(names);
    return rows.map(r => ({ segment: s(g(r, "segment")), tier: s(g(r, "tier")), region: s(g(r, "region")), products: n(g(r, "products")), next: s(g(r, "nextcard")),
        risk: n(g(r, "customersatrisk", "atrisk")) > 0, deposits: n(g(r, "deposits")), revenue: n(g(r, "cardrevenue")), uplift: n(g(r, "offeruplift")) }));
}
export function toGrid(names: string[], rows: Cell[][]): GridRow[] {
    const g = getter(names);
    return rows.map(r => ({ kind: s(g(r, "kind")), region: s(g(r, "region")), segment: s(g(r, "segment")), tier: s(g(r, "tier")), age: s(g(r, "ageband")), products: s(g(r, "products")),
        digital: s(g(r, "digital")), card: s(g(r, "card")), month: s(g(r, "month")), customers: n(g(r, "customers")), atRisk: n(g(r, "atrisk", "customersatrisk")), deposits: n(g(r, "deposits")),
        revenue: n(g(r, "cardrevenue")), revenueAtRisk: n(g(r, "revenueatrisk")), uplift: n(g(r, "offeruplift")), cards: n(g(r, "cards")), late: n(g(r, "latecards")),
        balance: n(g(r, "balance")), limit: n(g(r, "creditlimit")), spend: n(g(r, "spend")), payments: n(g(r, "payments")) }));
}
