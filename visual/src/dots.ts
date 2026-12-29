import { clear, el, mark } from "./dom";
import { gbp, int, MIN_GROUP, pct, REGIONS, SEGMENTS } from "./engine";
import { DotRow } from "./table";

interface Group { label: string; idx: number[]; x: number; y: number; w: number; h: number; head: string; sub: string; tip: string[]; }
const QUESTIONS = ["How many might leave?", "Who are they?", "What keeps them?", "Who holds the money?", "What to offer next?"];
const TIERS = ["Private", "Premier", "Plus", "Core"];
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

/** Every customer is one dot. Dots keep their identity between questions, so you can watch groups re-form. */
export class DotsView {
    private root: HTMLElement; private canvas: HTMLCanvasElement; private ctx: CanvasRenderingContext2D; private side: HTMLElement; private labels: HTMLElement;
    private kpis: HTMLElement; private tip: HTMLElement; private chips: HTMLElement; private legend: HTMLElement;
    private rows: DotRow[] = []; private on: Uint8Array = new Uint8Array(0); private live: number[] = [];
    private x = new Float32Array(0); private y = new Float32Array(0); private fx = new Float32Array(0); private fy = new Float32Array(0);
    private tx = new Float32Array(0); private ty = new Float32Array(0); private delay = new Float32Array(0); private dim = new Uint8Array(0);
    private q = 0; private region = ""; private W = 0; private H = 0; private t0 = 0; private raf = 0; private size = 1.6; private groups: Group[] = [];
    private globe: { ids: number[]; cx: number; cy: number; r: number }[] = []; private bars: { x: number; y: number; w: number; h: number }[] = [];
    private still: boolean;

    constructor(host: HTMLElement) {
        this.still = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
        this.root = el("div", "ci ci-dots", undefined, host);
        this.canvas = el("canvas", "ci-canvas", undefined, this.root); this.canvas.setAttribute("role", "img");
        this.ctx = this.canvas.getContext("2d") as CanvasRenderingContext2D;
        this.labels = el("div", "ci-labels", undefined, this.root);
        const top = el("div", "ci-top", undefined, this.root), b = el("div", "ci-brand", undefined, top); mark(b); el("span", "", "Kestrel Bank", b);
        this.chips = el("div", "ci-chips", undefined, top);
        this.side = el("div", "ci-side", undefined, this.root);
        this.legend = el("div", "ci-legend", undefined, this.root);
        this.kpis = el("div", "ci-kpis", undefined, this.root);
        el("div", "ci-foot", "Fictional bank. Synthetic data.", this.root);
        this.tip = el("div", "ci-tip", undefined, this.root); this.tip.style.display = "none";
        this.root.addEventListener("mousemove", e => this.hover(e)); this.root.addEventListener("mouseleave", () => { this.tip.style.display = "none"; });
    }
    data(rows: DotRow[]) {
        const n = rows.length; this.rows = rows; this.on = new Uint8Array(n); this.dim = new Uint8Array(n);
        for (const k of ["x", "y", "fx", "fy", "tx", "ty", "delay"] as const) this[k] = new Float32Array(n);
        for (let i = 0; i < n; i++) { const a = i * GOLDEN, r = Math.sqrt(i / n); this.x[i] = this.W / 2 + Math.cos(a) * r * this.W * .6; this.y[i] = this.H / 2 + Math.sin(a) * r * this.H * .6; this.delay[i] = ((i * 7919) % 997) / 997 * .35; }
        if (this.region && !rows.some(r => r.region === this.region)) this.region = "";
        this.go();
    }
    resize(w: number, h: number) { if (w === this.W && h === this.H) return; const first = !this.W; this.W = w; this.H = h;
        const d = Math.min(window.devicePixelRatio || 1, 2); this.canvas.width = w * d; this.canvas.height = h * d; this.canvas.style.width = w + "px"; this.canvas.style.height = h + "px"; this.ctx.setTransform(d, 0, 0, d, 0, 0);
        this.root.classList.toggle("ci-small", w < 900 || h < 520); this.root.classList.toggle("ci-narrow", w < 640);
        if (this.rows.length) { if (first) this.data(this.rows); else this.go(true); } }
    show(q: number, region?: string) { this.q = q; if (region !== undefined) this.region = region; this.go(); }
    private sum(ids: number[], f: (r: DotRow) => number) { let t = 0; for (const i of ids) t += f(this.rows[i]); return t; }
    private risk(ids: number[]) { return this.sum(ids, r => r.risk ? 1 : 0); }

    private go(instant = false) {
        if (!this.W || !this.rows.length) return;
        this.live = []; for (let i = 0; i < this.rows.length; i++) { const a = !this.region || this.rows[i].region === this.region; this.on[i] = a ? 1 : 0; if (a) this.live.push(i); }
        this.dim.fill(0); this.globe = []; this.bars = []; this.groups = []; this.size = 1.6;
        this.fx.set(this.x); this.fy.set(this.y); this.tx.set(this.x); this.ty.set(this.y);
        clear(this.labels); clear(this.side); clear(this.legend);
        QUESTIONS.forEach((t, i) => { const b = el("button", "ci-q" + (i === this.q ? " on" : ""), t, this.side); b.type = "button"; b.setAttribute("aria-pressed", String(i === this.q)); b.onclick = () => this.show(i); });
        [this.leave, this.who, this.keeps, this.money, this.offer][this.q].call(this);
        this.drawChips(); this.drawKpis();
        this.canvas.setAttribute("aria-label", `${QUESTIONS[this.q]} ${this.groups.map(g => `${g.label}: ${g.head}, ${g.sub}`).join(". ")}`);
        this.t0 = performance.now(); cancelAnimationFrame(this.raf);
        if (instant || this.still) this.frame(this.t0 + 1e6, true); else this.raf = requestAnimationFrame(t => this.frame(t));
    }
    private say(big: string, line: string, more: string[]) { const b = el("div", "ci-say", undefined, this.side); el("div", "ci-big", big, b); el("div", "ci-line", line, b); more.forEach(m => el("div", "ci-more", m, b)); }
    private key(items: [string, string][]) { items.forEach(([c, t]) => { const k = el("span", "ci-key", undefined, this.legend); const s = el("i", "", undefined, k); s.style.background = c; el("span", "", t, k); }); }
    private area() { if (this.W < 640) return { x: 14, y: 256, w: this.W - 28, h: this.H - 256 - 108 }; const small = this.root.classList.contains("ci-small"), l = small ? 210 : 330; return { x: l, y: 78, w: this.W - l - 40, h: this.H - 78 - (small ? 118 : 148) }; }

    private leave() {
        const a = this.area(), r = this.live.filter(i => this.rows[i].risk), s = this.live.filter(i => !this.rows[i].risk), n = this.live.length;
        const R = Math.min(a.h / 2 - 16, a.w * .27), rr = Math.max(26, R * Math.sqrt(r.length / Math.max(1, s.length)) * 1.05), cy = a.y + a.h / 2 - 12;
        const c1 = a.x + a.w * .36, c2 = Math.min(a.x + a.w - rr - 6, c1 + R + rr + a.w * .09); this.size = 1.5;
        this.globe = [{ ids: s, cx: c1, cy, r: R }, { ids: r, cx: c2, cy, r: rr }]; this.place(0);
        this.groups = [{ label: "Likely to stay", idx: s, x: c1 - R, y: cy - R, w: 2 * R, h: 2 * R, head: int(s.length), sub: "likely to stay", tip: [] }, { label: "Might leave", idx: r, x: c2 - rr, y: cy - rr, w: 2 * rr, h: 2 * rr, head: int(r.length), sub: "might leave", tip: [] }];
        this.groups.forEach(g => { g.tip = [`${int(g.idx.length)} customers`, `${gbp(this.sum(g.idx, x => x.deposits))} deposits`, `${gbp(this.sum(g.idx, x => x.revenue))} revenue a year`]; this.label(g.x + g.w / 2, g.y + g.h + 6, "", g.sub); });
        this.say(int(r.length), `of ${int(n)} customers might leave`, [`That is ${pct(r.length / n)}. They bring the bank ${gbp(this.sum(r, x => x.revenue))} of card revenue a year.`]);
        this.key([["#DCE3F2", "One dot is one customer"], ["#E3BC3C", "Might leave"]]);
    }
    private place(rot: number) {
        for (const g of this.globe) { const n = g.ids.length; for (let k = 0; k < n; k++) { const i = g.ids[k], yy = 1 - 2 * (k + .5) / n, rad = Math.sqrt(1 - yy * yy), th = k * GOLDEN + rot; this.tx[i] = g.cx + Math.cos(th) * rad * g.r; this.ty[i] = g.cy + yy * g.r; this.dim[i] = Math.sin(th) < 0 ? 1 : 0; } }
    }
    private columns(gs: { label: string; ids: number[]; head: string; sub: string; tip: string[]; dim?: boolean }[]) {
        const a = this.area(), gap = Math.max(10, a.w * .022), w = (a.w - gap * (gs.length - 1)) / gs.length, H = a.h - (this.W < 640 ? 112 : 96), max = Math.max(...gs.map(g => g.ids.length), 1);
        const step = Math.max(this.W < 640 ? .7 : 1.5, Math.min(7, Math.sqrt(w * H / max))), per = Math.max(1, Math.floor(w / step)); this.size = Math.min(3, Math.max(this.W < 640 ? .7 : 1.3, step * .55)); const base = a.y + a.h - 44;
        gs.forEach((g, c) => { const x0 = a.x + c * (w + gap) + (w - per * step) / 2, ids = [...g.ids].sort((p, q) => Number(this.rows[q].risk) - Number(this.rows[p].risk));
            ids.forEach((i, k) => { this.tx[i] = x0 + (k % per) * step + step / 2; this.ty[i] = base - Math.floor(k / per) * step - step / 2; if (g.dim) this.dim[i] = 1; });
            const h = Math.ceil(ids.length / per) * step, x = a.x + c * (w + gap); this.groups.push({ label: g.label, idx: ids, x, y: base - h, w, h, head: g.head, sub: g.sub, tip: g.tip });
            this.label(x + w / 2, base - h - (this.W < 640 ? 50 : 46), g.head, g.sub, w); this.label(x + w / 2, base + 8, "", g.label, w, true); });
    }
    private label(x: number, y: number, head: string, sub: string, w = 200, strong = false) { const d = el("div", "ci-label" + (strong ? " strong" : ""), undefined, this.labels); d.style.left = x + "px"; d.style.top = y + "px"; d.style.width = Math.max(this.W < 640 ? 44 : 60, w) + "px"; if (head) el("b", "", head, d); el("span", "", sub, d); }
    private split(vals: string[], get: (r: DotRow) => string) { const m = new Map(vals.map(v => [v, [] as number[]])); for (const i of this.live) { const a = m.get(get(this.rows[i])); if (a) a.push(i); } return [...m].filter(([, v]) => v.length >= MIN_GROUP); }
    private riskCols(gs: [string, number[]][]) { this.columns(gs.map(([label, ids]) => ({ label, ids, head: pct(this.risk(ids) / ids.length), sub: `${int(this.risk(ids))} of ${int(ids.length)}`, tip: [`${int(ids.length)} customers`, `${int(this.risk(ids))} might leave`, `${gbp(this.sum(ids, r => r.risk ? r.revenue : 0))} revenue at risk`] }))); this.key([["#DCE3F2", "One dot is one customer"], ["#E3BC3C", "Might leave"]]); }
    private who() {
        const rt = (v: number[]) => this.risk(v) / v.length, gs = this.split(SEGMENTS, r => r.segment).sort((a, b) => rt(b[1]) - rt(a[1])); if (!gs.length) return;
        const lo = gs[gs.length - 1]; this.say(pct(rt(gs[0][1])), `of ${gs[0][0]} customers might leave`, [`The average is ${pct(this.risk(this.live) / this.live.length)}. ${lo[0]} are the safest, at ${pct(rt(lo[1]))}.`]); this.riskCols(gs);
    }
    private keeps() {
        const gs = this.split(["1", "2", "3", "4"], r => String(r.products)).map(([k, v]) => [`${k} product${k === "1" ? "" : "s"}`, v] as [string, number[]]); if (!gs.length) return;
        const rt = (v: number[]) => pct(this.risk(v) / v.length), l = gs[gs.length - 1]; this.say(rt(gs[0][1]), `of customers with ${gs[0][0]} might leave`, [`With ${l[0]} it is ${rt(l[1])}.`, "This is a pattern, not proof that adding a product keeps people."]); this.riskCols(gs);
    }
    private money() {
        const a = this.area(), gs = this.split(TIERS, r => r.tier), dep = this.sum(this.live, r => r.deposits), n = this.live.length; if (!gs.length) return;
        const gap = 14, W = a.w - gap * (gs.length - 1), h = Math.min(150, a.h * .34), y1 = a.y + 34, y2 = y1 + h + Math.min(120, a.h * .24), step = Math.sqrt(W * h / n); this.size = Math.max(1.2, step * .55); let x1 = a.x, x2 = a.x;
        this.label(a.x + 100, y1 - 30, "", "Customers", 200); (this.labels.lastChild as HTMLElement).classList.add("left"); this.label(a.x + 100, y2 - 30, "", "Their deposits", 200); (this.labels.lastChild as HTMLElement).classList.add("left");
        gs.forEach(([label, ids]) => { const w = W * ids.length / n, per = Math.max(1, Math.round(w / step)), ds = this.sum(ids, r => r.deposits), w2 = W * ds / dep; ids.sort((p, q) => Number(this.rows[q].risk) - Number(this.rows[p].risk));
            const rowsN = Math.ceil(ids.length / per), sy = h / rowsN; ids.forEach((i, k) => { this.tx[i] = x1 + (k % per) * step + step / 2; this.ty[i] = y1 + h - Math.floor(k / per) * sy - sy / 2; });
            const tip = [`${int(ids.length)} customers (${pct(ids.length / n)})`, `${gbp(ds)} deposits (${pct(ds / dep)})`, `${int(this.risk(ids))} might leave`];
            this.groups.push({ label, idx: ids, x: x1, y: y1, w: Math.max(w, 8), h, head: pct(ids.length / n), sub: pct(ds / dep) + " of deposits", tip }, { label, idx: ids, x: x2, y: y2, w: w2, h, head: "", sub: "", tip }); this.bars.push({ x: x2, y: y2, w: w2, h });
            if (w > 70) this.label(x1 + w / 2, y1 + h + 6, "", `${label} ${pct(ids.length / n)}`, w); if (w2 > 50) this.label(x2 + w2 / 2, y2 + h + 6, "", `${label} ${pct(ds / dep)}`, w2 + 10); x1 += w + gap; x2 += w2 + gap; });
        const top = gs.filter(g => g[0] === "Private" || g[0] === "Premier").reduce((t, g) => t.concat(g[1]), [] as number[]);
        this.say(pct(this.sum(top, r => r.deposits) / dep, 0), `of deposits belong to ${pct(top.length / n, 0)} of customers`, [`They are the Private and Premier tiers. ${int(this.risk(top))} of them might leave.`]); this.key([["#DCE3F2", "One dot is one customer"], ["#E3BC3C", "Might leave"]]);
    }
    private offer() {
        const none = this.live.filter(i => this.rows[i].next === "No offer"), names = [...new Set(this.live.map(i => this.rows[i].next))].filter(x => x !== "No offer"), up = (v: number[]) => this.sum(v, r => r.uplift);
        const gs = this.split(names, r => r.next).sort((a, b) => up(b[1]) - up(a[1])); if (!gs.length) return; none.forEach(i => { this.on[i] = 0; });
        this.columns(gs.map(([label, ids]) => ({ label, ids, head: gbp(up(ids)), sub: `${int(ids.length)} people`, tip: [`${int(ids.length)} customers fit`, `About £${Math.round(up(ids) / ids.length)} more a month each`] })));
        this.say(gbp(up(gs[0][1])), `more spend a month, at most, from ${gs[0][0]}`, [`${int(gs[0][1].length)} customers fit this card. This assumes everyone accepts, so treat it as a ceiling.`, `${int(none.length)} customers have no offer, including everyone at risk of leaving.`]); this.key([["#DCE3F2", "One dot is one customer who fits the card"]]);
    }
    private drawChips() { clear(this.chips); const s = new Set(this.rows.map(r => r.region)), rs = REGIONS.filter(r => s.has(r)); if (rs.length < 2) { el("span", "ci-only", rs[0] || "", this.chips); return; }
        ["", ...rs].forEach(r => { const b = el("button", "ci-chip" + (r === this.region ? " on" : ""), r || "All regions", this.chips); b.type = "button"; b.setAttribute("aria-pressed", String(r === this.region)); b.onclick = () => this.show(this.q, r); }); }
    private drawKpis() { clear(this.kpis); const r = this.live.filter(i => this.rows[i].risk); ([[int(this.live.length), "customers"], [gbp(this.sum(this.live, x => x.deposits)), "deposits"], [gbp(this.sum(this.live, x => x.revenue)), "card revenue a year"], [int(r.length), "might leave"], [gbp(this.sum(r, x => x.revenue)), "yearly revenue at risk"]] as [string, string][]).forEach(([v, t]) => { const k = el("div", "ci-kpi", undefined, this.kpis); el("b", "", v, k); el("span", "", t, k); }); }

    private frame(now: number, once = false) {
        const e = (now - this.t0) / 1300, spin = this.globe.length > 0; if (spin && !once) this.place(Math.min(now - this.t0, 14000) / 9000);
        const c = this.ctx, n = this.rows.length, s = this.size; c.clearRect(0, 0, this.W, this.H);
        for (let i = 0; i < n; i++) { let t = (e - this.delay[i]) / .65; t = t < 0 ? 0 : t > 1 ? 1 : t; t = t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; this.x[i] = this.fx[i] + (this.tx[i] - this.fx[i]) * t; this.y[i] = this.fy[i] + (this.ty[i] - this.fy[i]) * t; }
        const pass = (risk: boolean, dim: number, col: string) => { c.fillStyle = col; c.beginPath(); for (let i = 0; i < n; i++) if (this.on[i] && this.rows[i].risk === risk && this.dim[i] === dim) c.rect(this.x[i] - s / 2, this.y[i] - s / 2, s, s); c.fill(); };
        pass(false, 1, "rgba(160,176,212,.34)"); pass(true, 1, "rgba(227,188,60,.42)"); pass(false, 0, "rgba(220,227,242,.88)"); pass(true, 0, "#E3BC3C");
        c.fillStyle = `rgba(124,146,196,${.55 * Math.min(1, Math.max(0, e))})`; for (const b of this.bars) c.fillRect(b.x, b.y, b.w, b.h);
        this.labels.style.opacity = String(once ? 1 : Math.min(1, Math.max(0, (e - .55) * 2.5)));
        if (!once && (e < 1.1 || (spin && now - this.t0 < 14000))) this.raf = requestAnimationFrame(t => this.frame(t));
    }
    private hover(ev: MouseEvent) {
        const r = this.root.getBoundingClientRect(), k = r.width / this.W || 1, x = (ev.clientX - r.left) / k, y = (ev.clientY - r.top) / k, g = this.groups.find(o => x >= o.x && x <= o.x + o.w && y >= o.y - 4 && y <= o.y + o.h);
        if (!g) { this.tip.style.display = "none"; return; }
        clear(this.tip); el("b", "", g.label, this.tip); g.tip.forEach(t => el("span", "", t, this.tip)); this.tip.style.display = "block"; this.tip.style.left = Math.min(x + 14, this.W - 230) + "px"; this.tip.style.top = Math.min(y + 14, this.H - 110) + "px";
    }
    destroy() { cancelAnimationFrame(this.raf); }
}
