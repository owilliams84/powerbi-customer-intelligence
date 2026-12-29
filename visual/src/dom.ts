/** Text only ever enters the page through textContent, so nothing in the data or a question can run as code. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string, parent?: HTMLElement): HTMLElementTagNameMap[K] {
    const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; if (parent) parent.appendChild(e); return e;
}
export function clear(e: HTMLElement) { while (e.firstChild) e.removeChild(e.firstChild); }
/** "**bold**" becomes a strong element; everything else is plain text. */
export function rich(parent: HTMLElement, text: string) {
    text.split("**").forEach((t, i) => { if (t) { if (i % 2) el("strong", "", t, parent); else parent.appendChild(document.createTextNode(t)); } });
}
const NS = "http://www.w3.org/2000/svg";
export function svg(tag: string, attrs: Record<string, string | number>, parent?: Element): SVGElement {
    const e = document.createElementNS(NS, tag) as SVGElement; for (const k in attrs) e.setAttribute(k, String(attrs[k])); if (parent) parent.appendChild(e); return e;
}
/** The Milestone mark, as on milestonebi.com: a dotted trail into a ring. */
export function mark(parent: HTMLElement) {
    const s = svg("svg", { viewBox: "0 0 48 24", class: "ci-mark", "aria-hidden": "true" }, parent);
    for (const cx of [4, 9.5, 15]) svg("circle", { cx, cy: 12, r: 1.6, fill: "#999AA1" }, s);
    svg("circle", { cx: 30, cy: 12, r: 8.5, fill: "none", stroke: "#FFFFFF", "stroke-width": 2.6 }, s);
    svg("circle", { cx: 30, cy: 12, r: 3.8, fill: "#E8A33D" }, s);
}
