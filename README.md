# Customer intelligence

A two-page Power BI report for a fictional UK bank, with a custom visual and a built-in assistant.
All data is synthetic. Kestrel Bank, its customers and its cards are invented.

Inspired by a Power BI banking demo from Samer M and Moataz Elmesmary, shared on LinkedIn.
The code and data here were built from scratch.

| Page | What it does |
|---|---|
| Customers | 24,000 dots, one per customer, regroup to answer five questions about who might leave, who holds the money and what to offer |
| Ask | Type a question and get figures, a chart, follow-ups and the matching DAX |

## Open it

1. Put this folder at `C:\powerbi-customer-intelligence`, so the data sits in `C:\powerbi-customer-intelligence\data\`.
2. Open `Customer Intelligence.pbip` in Power BI Desktop.
3. Select **Refresh**.

If the folder is somewhere else, go to **Transform data > Edit parameters** and set `DataFolder`. Keep the final backslash.

If a page says the visual can't be found, import `visual/dist/*.pbiviz` with **Visualizations > ... > Import a visual from a file**.

`web/index.html` is the same report in a browser. It needs no server and no Power BI.

## Check it

- **Figures:** paste `etl/verify.dax` into DAX query view. Each Actual should equal its Expected.
- **Region access:** go to **Modeling > View as** and pick a region. Both pages should show that region only.
- **Assistant:** run `npm install` then `npm test` in `visual/`.

## How the assistant works

It is not a language model. It matches a question to one of 17 topics, runs that topic's sums and fills in a sentence. It can't invent a figure, and it says so when it has no answer. Nothing typed leaves the report.

**Privacy**
- The Ask page only receives group totals, with no customer key. This is the control that matters.
- It refuses questions about individuals. That gives a clear reply; it is not the safeguard.
- Groups under 10 are hidden in answers. The visual still receives some smaller groups, so with real data suppress them in the model.
- The Customers page receives one row per customer, without names. Review that before using real data.

**Access**
- Six roles filter the Region table, and the filter reaches every other table.
- The **View as** list in the browser version imitates this. It is not security.

## Limits

- Leaving risk, offers and extra spend were planted when the data was made. No model predicts them.
- The forecast is last year's month scaled by recent growth. Its small error reflects tidy synthetic data.
- A Power BI visual receives at most 30,000 rows per window. The visual asks for more if there are any, but that is untested here.
- "Publish to web" does not support row-level security. Use the browser version for a public page.

## Rebuild

```
python etl/build_data.py                       # data/*.csv, fixed seed
python etl/expected.py                         # independent figures for the tests
cd visual && npm install && npm run package    # the .pbiviz
cd .. && python etl/build_model.py             # model and report
cd visual && npm test && npm run demo          # checks, then web/index.html
```
