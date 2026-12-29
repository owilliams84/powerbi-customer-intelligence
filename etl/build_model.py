"""Write the semantic model (TMDL) and the report (PBIR). Run after build_data.py and `npm run package`."""
from pathlib import Path
import json, shutil, uuid, zipfile

ROOT = Path(__file__).resolve().parents[1]
NAME = "Customer Intelligence"
SM, RP = ROOT / f"{NAME}.SemanticModel", ROOT / f"{NAME}.Report"
NS = uuid.UUID("6f0d5d5e-3b0e-4b57-9a5c-0c1d5b1b7a11")
GUID = "milestoneCustomerIntelligence8F2C41D7A95B4E03"
tag = lambda s: str(uuid.uuid5(NS, s))
q = lambda n: n if n.replace("_", "").isalnum() else f"'{n}'"
T, I, D, DT = "string", "int64", "double", "dateTime"
MT = {T: "type text", I: "Int64.Type", D: "type number", DT: "type date"}


def write(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text if text.endswith("\n") else text + "\n", encoding="utf-8", newline="\n")


def table(name, file, doc, cols):
    """cols: (model name, csv header, type, options)"""
    out = [f"/// {doc}", f"table {q(name)}", f"\tlineageTag: {tag(name)}", ""]
    for n, src, typ, o in cols:
        if o.get("doc"):
            out.append(f"\t/// {o['doc']}")
        out += [f"\tcolumn {q(n)}", f"\t\tdataType: {typ}"]
        out += ["\t\tisHidden"] if o.get("hidden") else []
        out += ["\t\tisKey"] if o.get("key") else []
        fmt = o.get("fmt", {I: "0", D: "#,0.00"}.get(typ))
        out += [f"\t\tformatString: {fmt}"] if fmt else []
        out += [f"\t\tlineageTag: {tag(name + n)}", "\t\tsummarizeBy: none", f"\t\tsourceColumn: {src}"]
        out += [f"\t\tsortByColumn: {q(o['sort'])}"] if o.get("sort") else []
        out.append("")
    types = ", ".join(f'{{"{s}", {MT[t]}}}' for _, s, t, _ in cols)
    p = "\t\t\t\t"
    out += [f"\tpartition {q(name)} = m", "\t\tmode: import", "\t\tsource =", f"{p}let",
            f'{p}    Source = Csv.Document(File.Contents(DataFolder & "{file}.csv"), [Delimiter=",", Encoding=65001, QuoteStyle=QuoteStyle.None]),',
            f"{p}    Headers = Table.PromoteHeaders(Source, [PromoteAllScalars=true]),",
            f'{p}    Typed = Table.TransformColumnTypes(Headers, {{{types}}}, "en-GB")',
            f"{p}in", f"{p}    Typed", "", "\tannotation PBI_ResultType = Table"]
    write(SM / "definition/tables" / f"{name}.tmdl", "\n".join(out))


H = {"hidden": True}
table("Region", "region", "Six sales regions. The security roles filter this table, and the filter flows to every other one.",
      [("Region", "Region", T, {"key": True, "sort": "Region Sort"}), ("Region Sort", "RegionSort", I, H)])
table("Card", "card", "The twelve cards on offer.",
      [("Card", "Card", T, {"key": True, "sort": "Card Sort"}), ("Card Type", "CardType", T, {}), ("Card Sort", "CardSort", I, H)])
table("Month", "month", "Thirty-six months, December 2023 to November 2026.",
      [("Month", "Month", DT, {"key": True, "fmt": "mmm yyyy"}), ("Month Label", "MonthLabel", T, {"sort": "Month"}), ("Year", "Year", I, {})])
table("Customer", "customer", "One row per synthetic customer. No names or contact details exist anywhere in this project.",
      [("Customer Key", "CustomerKey", I, {"key": True, "doc": "A row number. It gives the dots page its grain and means nothing else."}),
       ("Region", "Region", T, {}), ("Segment", "Segment", T, {}), ("Tier", "Tier", T, {}), ("Age Band", "AgeBand", T, {}),
       ("Products", "Products", I, {}), ("Digital", "Digital", T, {}), ("At Risk Flag", "AtRisk", I, {**H, "doc": "1 if the customer might leave. Planted when the data was generated, not predicted by a model."}),
       ("Deposits Amount", "Deposits", D, H), ("Card Revenue Amount", "CardRevenue", D, H), ("Next Card", "NextCard", T, {}), ("Offer Uplift Amount", "OfferUplift", D, H)])
table("Holding", "holding", "One row per card held by a customer.",
      [("Customer Key", "CustomerKey", I, H), ("Card", "Card", T, H), ("Limit Amount", "CreditLimit", D, H), ("Balance Amount", "Balance", D, H), ("Late Flag", "Late30", I, H)])
table("Spend", "spend", "Card spend by region, card and month.",
      [("Region", "Region", T, H), ("Card", "Card", T, H), ("Month", "Month", DT, {**H, "fmt": "mmm yyyy"}), ("Spend Amount", "Spend", D, H), ("Payment Count", "Payments", I, H)])
GD = [("Kind", "Kind"), ("Region", "Region"), ("Segment", "Segment"), ("Tier", "Tier"), ("Age Band", "AgeBand"), ("Products", "Products"), ("Digital", "Digital"), ("Card", "Card"), ("Month", "Month")]
GV = [("Customers", "Customers"), ("At Risk", "AtRisk"), ("Deposits", "Deposits"), ("Card Revenue", "CardRevenue"), ("Revenue At Risk", "RevenueAtRisk"), ("Offer Uplift", "OfferUplift"),
      ("Cards", "Cards"), ("Late Cards", "LateCards"), ("Balance", "Balance"), ("Credit Limit", "CreditLimit"), ("Spend", "Spend"), ("Payments", "Payments")]
table("Assistant Grid", "assistant_grid", "Group totals for the Ask page. Several grains are stacked and told apart by Kind, so never add across kinds. It has no customer key.",
      [(n, s, T, H) for n, s in GD] + [(f"{n} Value", s, D, H) for n, s in GV])

GBP, N0, P1 = '"£"#,0', "#,0", "0.0%"
M = [  # name, dax, format, folder, description
    ("Customers", "COUNTROWS('Customer')", N0, "Customers", "Number of customers."),
    ("Customers At Risk", "SUM('Customer'[At Risk Flag])", N0, "Customers", "Customers flagged as likely to leave."),
    ("Risk Rate", "DIVIDE([Customers At Risk], [Customers])", P1, "Customers", "Share of customers who might leave."),
    ("Deposits", "SUM('Customer'[Deposits Amount])", GBP, "Customers", "Total deposits."),
    ("Card Revenue", "SUM('Customer'[Card Revenue Amount])", GBP, "Customers", "Card revenue a year."),
    ("Revenue At Risk", "CALCULATE([Card Revenue], KEEPFILTERS('Customer'[At Risk Flag] = 1))", GBP, "Customers", "Yearly card revenue from customers who might leave."),
    ("Offer Uplift", "SUM('Customer'[Offer Uplift Amount])", GBP, "Offers", "Possible extra spend a month if every customer accepted. A ceiling, not a forecast."),
    ("Customers With Offer", "CALCULATE([Customers], KEEPFILTERS('Customer'[Next Card] <> \"No offer\"))", N0, "Offers", "Customers matched to a next card."),
    ("Cards Held", "COUNTROWS('Holding')", N0, "Cards", "Cards held, of every type."),
    ("Credit Cards Held", "CALCULATE([Cards Held], KEEPFILTERS('Card'[Card Type] = \"Credit\"))", N0, "Cards", "Credit cards held."),
    ("Late Cards", "SUM('Holding'[Late Flag])", N0, "Cards", "Credit cards 30 or more days late."),
    ("Late Rate", "DIVIDE([Late Cards], [Credit Cards Held])", P1, "Cards", "Share of credit cards 30 or more days late."),
    ("Card Balance", "SUM('Holding'[Balance Amount])", GBP, "Cards", "Money owed on credit cards."),
    ("Credit Limit", "SUM('Holding'[Limit Amount])", GBP, "Cards", "Total credit limits."),
    ("Limit Used", "DIVIDE([Card Balance], [Credit Limit])", P1, "Cards", "Share of credit limits in use."),
    ("Spend", "SUM('Spend'[Spend Amount])", GBP, "Spend", "Card spend."),
    ("Payments", "SUM('Spend'[Payment Count])", N0, "Spend", "Number of card payments."),
    ("Spend Last 12 Months", "VAR LastMonth = CALCULATE(MAX('Month'[Month]), REMOVEFILTERS('Month')) RETURN CALCULATE([Spend], REMOVEFILTERS('Month'), 'Month'[Month] > EDATE(LastMonth, -12), 'Month'[Month] <= LastMonth)", GBP, "Spend", "Spend in the latest 12 months of data."),
    ("Spend Prior 12 Months", "VAR LastMonth = CALCULATE(MAX('Month'[Month]), REMOVEFILTERS('Month')) RETURN CALCULATE([Spend], REMOVEFILTERS('Month'), 'Month'[Month] > EDATE(LastMonth, -24), 'Month'[Month] <= EDATE(LastMonth, -12))", GBP, "Spend", "Spend in the 12 months before that."),
    ("Spend Growth", "DIVIDE([Spend Last 12 Months] - [Spend Prior 12 Months], [Spend Prior 12 Months])", P1, "Spend", "Growth of the last 12 months on the 12 before."),
] + [(f"Grid {n}", f"SUM('Assistant Grid'[{n} Value])", N0 if n in ("Customers", "At Risk", "Cards", "Late Cards", "Payments") else GBP, "Assistant feed", "Feeds the Ask visual. Not for general use: it adds across grains.") for n, _ in GV]
out = ["/// Every measure lives here.", "table Metrics", f"\tlineageTag: {tag('Metrics')}", ""]
for n, dax, fmt, folder, doc in M:
    out += [f"\t/// {doc}", f"\tmeasure {q(n)} = {dax}"] + (["\t\tisHidden"] if n.startswith("Grid ") else []) + [f"\t\tformatString: {fmt}", f"\t\tdisplayFolder: {folder}", f"\t\tlineageTag: {tag('m' + n)}", ""]
out += ["\tcolumn Blank", "\t\tdataType: string", "\t\tisHidden", f"\t\tlineageTag: {tag('mcol')}", "\t\tsummarizeBy: none", "\t\tsourceColumn: Blank", "",
        "\tpartition Metrics = m", "\t\tmode: import", "\t\tsource = #table(type table [Blank = text], {})", "", "\tannotation PBI_ResultType = Table"]
write(SM / "definition/tables/Metrics.tmdl", "\n".join(out))

R = [("Customer", "Region", "Region", "Region"), ("Spend", "Region", "Region", "Region"), ("Assistant Grid", "Region", "Region", "Region"), ("Holding", "Customer Key", "Customer", "Customer Key"),
     ("Holding", "Card", "Card", "Card"), ("Spend", "Card", "Card", "Card"), ("Spend", "Month", "Month", "Month")]
write(SM / "definition/relationships.tmdl", "\n\n".join(f"relationship {tag(f'{a}{b}{c}')}\n\tfromColumn: {q(a)}.{q(b)}\n\ttoColumn: {q(c)}.{q(d)}" for a, b, c, d in R))
TABLES = ["Region", "Card", "Month", "Customer", "Holding", "Spend", "Assistant Grid", "Metrics"]
REGIONS = ["London", "South", "Midlands", "North", "Scotland", "Wales & NI"]
for r in REGIONS:
    write(SM / "definition/roles" / f"{r}.tmdl", f"/// Sees {r} only.\nrole {q(r)}\n\tmodelPermission: read\n\n\ttablePermission Region = 'Region'[Region] = \"{r}\"")
write(SM / "definition/expressions.tmdl", "/// The folder that holds the CSV files. Keep the final backslash.\nexpression DataFolder = \"C:\\powerbi-customer-intelligence\\data\\\" meta [IsParameterQuery=true, Type=\"Text\", IsParameterQueryRequired=true]\n"
      f"\tlineageTag: {tag('DataFolder')}\n\n\tannotation PBI_ResultType = Text")
write(SM / "definition/database.tmdl", "database\n\tcompatibilityLevel: 1606")
write(SM / "definition/model.tmdl", "model Model\n\tculture: en-GB\n\tdefaultPowerBIDataSourceVersion: powerBI_V3\n\tdiscourageImplicitMeasures\n\tsourceQueryCulture: en-GB\n\n"
      f"annotation PBI_QueryOrder = {json.dumps(['DataFolder'] + TABLES)}\n\nannotation __PBI_TimeIntelligenceEnabled = 0\n\n" + "\n".join(f"ref table {q(t)}" for t in TABLES) + "\n\n" + "\n".join(f"ref role {q(r)}" for r in REGIONS))
J = lambda p, o: write(p, json.dumps(o, indent=2, ensure_ascii=False))
S = "https://developer.microsoft.com/json-schemas/fabric"
J(SM / "definition.pbism", {"$schema": f"{S}/item/semanticModel/definitionProperties/1.0.0/schema.json", "version": "4.2", "settings": {}})
for folder, typ in ((SM, "SemanticModel"), (RP, "Report")):
    J(folder / ".platform", {"$schema": f"{S}/gitIntegration/platformProperties/2.0.0/schema.json", "metadata": {"type": typ, "displayName": NAME}, "config": {"version": "2.0", "logicalId": tag(typ)}})

# ------------------------------------------------------------------------------------------ report
DEF = f"{S}/item/report/definition"
J(ROOT / f"{NAME}.pbip", {"$schema": f"{S}/pbip/pbipProperties/1.0.0/schema.json", "version": "1.0", "artifacts": [{"report": {"path": f"{NAME}.Report"}}], "settings": {"enableAutoRecovery": True}})
J(RP / "definition.pbir", {"$schema": f"{S}/item/report/definitionProperties/2.0.0/schema.json", "version": "4.0", "datasetReference": {"byPath": {"path": f"../{NAME}.SemanticModel"}}})
J(RP / "definition/version.json", {"$schema": f"{DEF}/versionMetadata/1.0.0/schema.json", "version": "2.0.0"})
pkg = next((ROOT / "visual/dist").glob("*.pbiviz"))
cv = RP / "CustomVisuals" / GUID
shutil.rmtree(cv, ignore_errors=True); cv.mkdir(parents=True)
with zipfile.ZipFile(pkg) as z:
    z.extractall(cv)
J(RP / "definition/report.json", {"$schema": f"{DEF}/report/3.3.0/schema.json",
    "themeCollection": {"baseTheme": {"name": "CY25SU12", "reportVersionAtImport": {"visual": "2.12.0", "report": "3.4.0", "page": "2.3.1"}, "type": "SharedResources"}},
    "resourcePackages": [{"name": GUID, "type": "CustomVisual", "items": [{"name": f"{GUID}.pbiviz.json", "path": f"{GUID}.pbiviz.json", "type": "CustomVisualMetadata"}]},
                         {"name": "SharedResources", "type": "SharedResources", "items": [{"name": "CY25SU12", "path": "BaseThemes/CY25SU12.json", "type": "BaseTheme"}]}],
    "settings": {"useStylableVisualContainerHeader": True, "useEnhancedTooltips": False}})
lit = lambda v: {"expr": {"Literal": {"Value": v}}}
col = lambda t, n: {"field": {"Column": {"Expression": {"SourceRef": {"Entity": t}}, "Property": n}}, "queryRef": f"{t}.{n}", "nativeQueryRef": n, "active": True}
mea = lambda n, d=None: {"field": {"Measure": {"Expression": {"SourceRef": {"Entity": "Metrics"}}, "Property": n}}, "queryRef": f"Metrics.{n}", "nativeQueryRef": n, **({"displayName": d} if d else {})}
W, HGT = 1440, 810
pages = {"pgCustomers": ("Customers", [col("Customer", n) for n in ("Customer Key", "Region", "Segment", "Tier", "Products", "Next Card")], [mea(n) for n in ("Customers At Risk", "Deposits", "Card Revenue", "Offer Uplift")]),
         "pgAsk": ("Ask", [col("Assistant Grid", n) for n, _ in GD], [mea(f"Grid {n}", n) for n, _ in GV])}
J(RP / "definition/pages/pages.json", {"$schema": f"{DEF}/pagesMetadata/1.0.0/schema.json", "pageOrder": list(pages), "activePageName": "pgCustomers"})
off = [{"properties": {"show": lit("false")}}]
for pid, (title, f, v) in pages.items():
    J(RP / f"definition/pages/{pid}/page.json", {"$schema": f"{DEF}/page/2.0.0/schema.json", "name": pid, "displayName": title, "displayOption": "FitToPage", "height": HGT, "width": W,
        "objects": {"background": [{"properties": {"color": {"solid": {"color": lit("'#000000'")}}, "transparency": lit("0D")}}]}})
    J(RP / f"definition/pages/{pid}/visuals/v{pid[2:]}/visual.json", {"$schema": f"{DEF}/visualContainer/2.5.0/schema.json", "name": f"v{pid[2:]}", "position": {"x": 0, "y": 0, "z": 0, "height": HGT, "width": W, "tabOrder": 0},
        "visual": {"visualType": GUID, "query": {"queryState": {"fields": {"projections": f}, "values": {"projections": v}}}, "visualContainerObjects": {"title": off, "background": off, "border": off, "visualHeader": off}, "drillFilterOtherVisuals": True}})
print("model and report written")
