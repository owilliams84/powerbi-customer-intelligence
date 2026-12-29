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
export function mark(parent: HTMLElement) {
    const s = svg("svg", { viewBox: "0 0 120 104", class: "ci-mark", "aria-hidden": "true" }, parent);
    svg("polygon", { points: "30,4 90,4 116,52 90,100 30,100 4,52", fill: "none", stroke: "#fff", "stroke-width": 6 }, s);
    svg("line", { x1: 38, y1: 78, x2: 76, y2: 40, stroke: "#fff", "stroke-width": 7, "stroke-linecap": "round" }, s);
    svg("circle", { cx: 38, cy: 78, r: 8, fill: "#C9A227" }, s);
    svg("rect", { x: 66, y: 26, width: 24, height: 15, rx: 3, fill: "#C9A227", transform: "rotate(-45 78 33.5)" }, s);
}
