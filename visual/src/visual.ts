import powerbi from "powerbi-visuals-api";
import "./../style/visual.less";
import { AskView } from "./askview";
import { clear, el } from "./dom";
import { DotsView } from "./dots";
import { readMode, toDots, toGrid } from "./table";
import IVisual = powerbi.extensibility.visual.IVisual;
import VisualConstructorOptions = powerbi.extensibility.visual.VisualConstructorOptions;
import VisualUpdateOptions = powerbi.extensibility.visual.VisualUpdateOptions;

/** One visual, two pages. The fields bound to it decide which view it shows. */
export class Visual implements IVisual {
    private host: powerbi.extensibility.visual.IVisualHost; private target: HTMLElement; private mode = ""; private dots?: DotsView; private askv?: AskView; private last: unknown;
    constructor(options?: VisualConstructorOptions) { if (!options) throw new Error("No host"); this.host = options.host; this.target = options.element; this.target.style.position = "relative"; }

    public update(options: VisualUpdateOptions) {
        this.host.eventService.renderingStarted(options);
        try {
            const dv = options.dataViews && options.dataViews[0], table = dv && dv.table, w = options.viewport.width, h = options.viewport.height;
            // More rows than one window: keep asking until Power BI says there are no more.
            if (dv && dv.metadata && dv.metadata.segment && this.host.fetchMoreData(true)) { this.host.eventService.renderingFinished(options); return; }
            const names = table ? table.columns.map(c => c.displayName) : [], mode = readMode(names);
            if (mode !== this.mode) { if (this.dots) this.dots.destroy(); this.dots = undefined; this.askv = undefined; clear(this.target); this.mode = mode; this.last = undefined;
                if (mode === "customers") this.dots = new DotsView(this.target); else if (mode === "ask") this.askv = new AskView(this.target);
                else el("div", "ci-msg", "Add the Customer fields to see the dots, or the Assistant Grid fields to ask questions. The README lists both sets.", el("div", "ci", undefined, this.target)); }
            if (this.dots) this.dots.resize(w, h); if (this.askv) this.askv.resize(w, h);
            const rows = (table && table.rows) || [];
            if (rows !== this.last) { this.last = rows; if (this.dots) this.dots.data(toDots(names, rows)); if (this.askv) this.askv.data(toGrid(names, rows)); }
            this.host.eventService.renderingFinished(options);
        } catch (e) { this.host.eventService.renderingFailed(options, String(e)); }
    }
    public destroy() { if (this.dots) this.dots.destroy(); }
}
