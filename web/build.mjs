// Builds web/index.html: the same two views as the Power BI visual, in one file that needs no server.
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url)), root = join(here, ".."), req = createRequire(join(root, "visual/package.json"));
const esbuild = req("esbuild"), less = req("less");
const csv = f => { const [h, ...r] = readFileSync(join(root, "data", f), "utf8").trim().split("\n").map(l => l.split(",")); return { h, r }; };
const c = csv("customer.csv"), ix = n => c.h.indexOf(n), uniq = n => [...new Set(c.r.map(r => r[ix(n)]))];
const seg = uniq("Segment"), tier = uniq("Tier"), reg = uniq("Region"), next = uniq("NextCard");
// The web copy leaves the customer key out: the page does not need it. Values are rounded to whole pounds.
const rows = c.r.map(r => [seg.indexOf(r[ix("Segment")]), tier.indexOf(r[ix("Tier")]), reg.indexOf(r[ix("Region")]), +r[ix("Products")], next.indexOf(r[ix("NextCard")]), +r[ix("AtRisk")], Math.round(+r[ix("Deposits")]), +r[ix("CardRevenue")], +r[ix("OfferUplift")]]);
const g = csv("assistant_grid.csv"), text = 9;
const data = { dots: { seg, tier, reg, next, rows }, grid: { names: g.h, rows: g.r.map(r => r.map((v, i) => i < text ? v : +v)) } };
const css = (await less.render(readFileSync(join(root, "visual/style/visual.less"), "utf8"))).css;
const js = await esbuild.build({ entryPoints: [join(here, "demo.ts")], bundle: true, minify: true, write: false, target: "es2020", format: "iife", loader: { ".less": "empty" } });
const html = `<!DOCTYPE html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Customer intelligence report | Milestone BI</title><style>
html,body{height:100%;margin:0;background:#000000;color:#FFFFFF;font-family:"Segoe UI",system-ui,sans-serif}body{display:flex;flex-direction:column}
nav{display:flex;gap:6px;align-items:center;padding:8px 20px;border-bottom:1px solid #2C2C2E;font-size:14px;flex-wrap:wrap}nav button{font:inherit;color:#C7C7CC;background:none;border:0;border-bottom:2px solid transparent;padding:6px 10px;cursor:pointer}nav button[aria-selected=true]{color:#fff;border-color:#FF6A00}nav label{margin-left:auto;color:#C7C7CC}select{font:inherit;background:#0A0A0B;color:#fff;border:1px solid #48484A;border-radius:4px;padding:4px 8px;margin-left:6px}
main{position:relative;flex:1;min-height:0}main>div{position:absolute;inset:0}${css}</style></head><body>
<nav role="tablist"><button id="tab-customers" role="tab">Customers</button><button id="tab-ask" role="tab">Ask</button><label>View as<select id="role"></select></label></nav>
<main><div id="customers" role="tabpanel"></div><div id="ask" role="tabpanel"></div></main>
<script>const CI_DATA=${JSON.stringify(data)};</script><script>${js.outputFiles[0].text}</script></body></html>`;
writeFileSync(join(here, "index.html"), html); console.log("web/index.html", (html.length / 1e6).toFixed(2), "MB");
