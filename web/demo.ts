import "../visual/style/visual.less";
import { AskView } from "../visual/src/askview";
import { DotsView } from "../visual/src/dots";
import { GridRow, REGIONS } from "../visual/src/engine";
import { DotRow, toGrid } from "../visual/src/table";
declare const CI_DATA: { dots: { seg: string[]; tier: string[]; reg: string[]; next: string[]; rows: number[][] }; grid: { names: string[]; rows: unknown[][] } };
const d = CI_DATA.dots;
const dots: DotRow[] = d.rows.map(r => ({ segment: d.seg[r[0]], tier: d.tier[r[1]], region: d.reg[r[2]], products: r[3], next: d.next[r[4]], risk: r[5] === 1, deposits: r[6], revenue: r[7], uplift: r[8] }));
const grid: GridRow[] = toGrid(CI_DATA.grid.names, CI_DATA.grid.rows);
const $ = (id: string) => document.getElementById(id) as HTMLElement;
const a = new DotsView($("customers")), b = new AskView($("ask"));
const role = $("role") as HTMLSelectElement;
["All regions", ...REGIONS].forEach(r => { const o = document.createElement("option"); o.textContent = r; role.appendChild(o); });
function size() { a.resize($("customers").clientWidth, $("customers").clientHeight); b.resize($("ask").clientWidth, $("ask").clientHeight); }
/** Mimics row-level security: rows outside the role are removed before either view sees them. */
function load() { const r = role.selectedIndex ? role.value : ""; a.data(dots.filter(x => !r || x.region === r)); b.data(grid.filter(x => !r || x.region === r)); }
function tab(t: string) { for (const k of ["customers", "ask"]) { $(k).style.display = k === t ? "block" : "none"; $("tab-" + k).setAttribute("aria-selected", String(k === t)); } size(); }
$("tab-customers").onclick = () => tab("customers"); $("tab-ask").onclick = () => tab("ask"); role.onchange = load; window.addEventListener("resize", size);
tab("customers"); load();
(window as unknown as Record<string, unknown>).ci = { a, b, tab };
