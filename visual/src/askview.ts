import { clear, el, mark, rich, svg } from "./dom";
import { Answer, ask, Context, gbp, GridRow, monthLabel, otherRegion, regionsIn, scopeName, SUGGESTIONS } from "./engine";

export class AskView {
    private root: HTMLElement; private thread: HTMLElement; private input: HTMLInputElement; private access: HTMLElement; private rows: GridRow[] = []; private ctx?: Context; private sig = "";
    constructor(host: HTMLElement) {
        this.root = el("div", "ci ci-ask", undefined, host);
        const top = el("div", "ci-top", undefined, this.root), b = el("div", "ci-brand", undefined, top); mark(b); el("span", "", "Kestrel Bank", b);
        this.access = el("div", "ci-access", undefined, top);
        const body = el("div", "ci-body", undefined, this.root), left = el("div", "ci-left", undefined, body);
        el("h1", "", "Ask about customers, cards and spend", left); el("p", "", "Answers come from set calculations, not a language model. Nothing you type leaves this report.", left);
        SUGGESTIONS.forEach(s => { const q = el("button", "ci-sug", s, left); q.type = "button"; q.onclick = () => this.submit(s); });
        const main = el("div", "ci-main", undefined, body); this.thread = el("div", "ci-thread", undefined, main); this.thread.setAttribute("aria-live", "polite"); this.thread.tabIndex = 0;
        // Not a <form>: Power BI sandboxes visuals without allow-forms, so a submit event never fires.
        const form = el("div", "ci-form", undefined, main); this.input = el("input", "", undefined, form); this.input.type = "text"; this.input.maxLength = 300; this.input.placeholder = "Ask about cards, customers, spend or risk"; this.input.setAttribute("aria-label", "Your question");
        const go = el("button", "ci-go", "Ask", form); go.type = "button"; go.onclick = () => this.submit(this.input.value);
        this.input.addEventListener("keydown", e => { e.stopPropagation(); if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); this.submit(this.input.value); } });
        el("div", "ci-foot", "Fictional bank. Synthetic data.", this.root);
    }
    data(rows: GridRow[]) {
        const sig = rows.length + "|" + scopeName(rows) + "|" + rows.reduce((t, r) => t + r.customers + r.spend, 0).toFixed(0);
        this.rows = rows; clear(this.access); el("span", "", "Your access: ", this.access); el("b", "", scopeName(rows), this.access);
        if (sig !== this.sig) { this.sig = sig; this.ctx = undefined; clear(this.thread); this.empty(); }
    }
    resize(w: number, h: number) { this.root.classList.toggle("ci-small", w < 900 || h < 520); this.root.classList.toggle("ci-narrow", w < 640); }
    private empty() { const r = otherRegion(regionsIn(this.rows)), eg = r ? `in ${r}` : "Digital natives", e = el("div", "ci-empty", undefined, this.thread); el("p", "", this.rows.length ? `Pick a suggested question, or type your own below. You can follow up with something like "What about ${eg}?"` : "No rows reached this visual. Refresh the report, or check your access.", e); }
    submit(text: string) {
        const q = text.trim(); if (!q) return; this.input.value = "";
        const t0 = performance.now(), a = ask(q, this.rows, this.ctx), ms = performance.now() - t0; this.ctx = a.context || this.ctx;
        const old = this.thread.querySelector(".ci-empty"); if (old) this.thread.removeChild(old);
        const u = el("div", "ci-user", q, this.thread); this.card(a, ms); while (this.thread.childElementCount > 40) this.thread.removeChild(this.thread.firstChild as Node);
        this.thread.scrollTop = Math.max(0, u.offsetTop - this.thread.offsetTop - 8);
    }
    private card(a: Answer, ms: number) {
        const c = el("div", "ci-card " + a.status, undefined, this.thread); el("div", "ci-meta", a.status === "answer" ? `${ms < 1 ? "under 1" : Math.round(ms)} ms · ${a.rowsRead.toLocaleString("en-GB")} rows read · ${a.scope}` : a.scope, c); el("h2", "", a.title, c);
        a.lines.forEach(l => rich(el("p", "", undefined, c), l));
        if (a.line) this.chart(c, a.line);
        if (a.bars && a.bars.length > 1) { const w = el("div", "ci-bars", undefined, c); el("div", "ci-bt", a.barTitle || "", w); const max = Math.max(...a.bars.map(b => Math.abs(b.value))) || 1;
            a.bars.forEach(b => { const r = el("div", "ci-bar" + (b.top ? " top" : "") + (b.value < 0 ? " neg" : ""), undefined, w); el("span", "l", b.label, r); const t = el("span", "t", undefined, r), f = el("i", "", undefined, t); f.style.width = Math.max(.5, Math.abs(b.value) / max * 100) + "%"; el("span", "v", b.text, r); }); }
        a.notes.forEach(n => el("div", "ci-note", n, c)); if (a.hidden) el("div", "ci-note", `${a.hidden} group${a.hidden > 1 ? "s" : ""} with fewer than 10 hidden.`, c);
        const f = el("div", "ci-actions", undefined, c); a.follow.forEach(t => { const b = el("button", "ci-chip", t, f); b.type = "button"; b.onclick = () => this.submit(t); });
        if (a.dax.length) { const b = el("button", "ci-link", "Show matching DAX", f), p = el("pre", "", a.dax.join("\n\n"), c); b.type = "button"; b.setAttribute("aria-expanded", "false"); p.style.display = "none"; b.onclick = () => { const o = p.style.display === "none"; p.style.display = o ? "block" : "none"; b.textContent = o ? "Hide DAX" : "Show matching DAX"; b.setAttribute("aria-expanded", String(o)); }; }
    }
    private chart(parent: HTMLElement, pts: { label: string; value: number; forecast: boolean }[]) {
        const W = 640, H = 170, L = 8, R = 8, T = 22, B = 24, s = svg("svg", { viewBox: `0 0 ${W} ${H}`, class: "ci-chart", role: "img", "aria-label": `Monthly card spend from ${monthLabel(pts[0].label)} to ${monthLabel(pts[pts.length - 1].label)}` }, parent);
        const max = Math.max(...pts.map(p => p.value)) * 1.05, bw = (W - L - R) / pts.length;
        svg("line", { x1: L, x2: W - R, y1: H - B, y2: H - B, stroke: "#3A3A3C" }, s);
        pts.forEach((p, i) => { const h = (H - T - B) * p.value / max, x = L + i * bw, r = svg("rect", { x: x + 2, y: H - B - h, width: bw - 4, height: h, rx: 1.5, fill: p.forecast ? "#FF6A00" : "#8E8E93" }, s), t = svg("title", {}, r); t.textContent = `${monthLabel(p.label)}: ${gbp(p.value)}${p.forecast ? " expected" : ""}`;
            if (i % 6 === 0 || i === pts.length - 1) { const l = svg("text", { x: x + bw / 2, y: H - 8, "text-anchor": i === 0 ? "start" : i === pts.length - 1 ? "end" : "middle", class: "ax" }, s); l.textContent = monthLabel(p.label); } });
        const f = pts.findIndex(p => p.forecast); if (f > 0) { const a = svg("text", { x: L + f * bw - 6, y: 13, "text-anchor": "end", class: "ax" }, s); a.textContent = "Actual"; const e = svg("text", { x: L + f * bw + 4, y: 13, class: "ax gold" }, s); e.textContent = "Expected"; }
    }
}
