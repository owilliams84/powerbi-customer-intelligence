"""Generate every CSV in data/. Fully synthetic, fixed seed: no real bank, customer or transaction.

The patterns the report finds are planted here on purpose, so treat them as a demo, not evidence:
  * one-product customers are the likeliest to leave, and each extra product lowers the risk
  * cash-and-branch customers leave most, established savers least
  * a small Private and Premier group holds most of the deposits
  * Credit Builder carries the most late payers
  * spend grows, peaks in November and December, and dips in January and February
"""
from pathlib import Path
import numpy as np
import pandas as pd

SEED, N = 20261130, 24_000
rng = np.random.default_rng(SEED)
OUT = Path(__file__).resolve().parents[1] / "data"
OUT.mkdir(exist_ok=True)

REGIONS = {"London": .22, "South": .21, "Midlands": .19, "North": .21, "Scotland": .10, "Wales & NI": .07}
SEGMENTS = {  # share, risk multiplier, digital share, product mean, deposit scale, tier mix
    "Cash and branch":     (.16, 1.55, .27, 1.55, 5_500,  (.80, .17, .025, .005)),
    "Budget builders":     (.20, 1.25, .66, 1.70, 2_200,  (.86, .13, .009, .001)),
    "Growing families":    (.25, 1.00, .74, 2.35, 7_000,  (.60, .32, .070, .010)),
    "Digital natives":     (.17, 1.05, .95, 1.85, 3_200,  (.78, .20, .017, .003)),
    "Regular travellers":  (.10, .90,  .85, 2.45, 11_000, (.42, .40, .150, .030)),
    "Established savers":  (.12, .60,  .52, 2.75, 24_000, (.30, .42, .220, .060)),
}
TIERS = ["Core", "Plus", "Premier", "Private"]
AGES = ["18-29", "30-44", "45-59", "60-74", "75+"]
AGE_MIX = {
    "Cash and branch": (.03, .10, .24, .36, .27), "Budget builders": (.30, .36, .22, .09, .03),
    "Growing families": (.05, .61, .31, .03, .00), "Digital natives": (.68, .28, .04, .00, .00),
    "Regular travellers": (.17, .36, .31, .14, .02), "Established savers": (.00, .05, .30, .42, .23),
}
CARDS = [  # name, type, monthly spend per card, annual growth, late rate, average limit
    ("Everyday Debit", "Debit", 640, .070, 0, 0), ("Student Debit", "Debit", 330, .060, 0, 0),
    ("Premier Debit", "Debit", 1480, .080, 0, 0),
    ("Classic Credit", "Credit", 310, .040, .021, 3200), ("Cashback Credit", "Credit", 520, .190, .015, 4300),
    ("Low Rate Credit", "Credit", 240, .030, .018, 3900), ("Balance Transfer", "Credit", 95, -.050, .032, 5100),
    ("Travel Credit", "Credit", 610, .230, .009, 5600), ("Rewards Gold", "Credit", 890, .120, .008, 8200),
    ("Premier World", "Credit", 1720, .140, .005, 14500), ("Credit Builder", "Credit", 135, .160, .067, 700),
    ("Prepaid Travel", "Prepaid", 120, .090, 0, 0),
]
CREDIT = ["Classic Credit", "Cashback Credit", "Low Rate Credit", "Balance Transfer", "Travel Credit",
          "Rewards Gold", "Premier World", "Credit Builder", "Prepaid Travel"]
AFFINITY = {
    "Cash and branch":    (.42, .12, .22, .10, .02, .03, .00, .07, .02),
    "Budget builders":    (.17, .17, .14, .16, .03, .01, .00, .30, .02),
    "Growing families":   (.17, .34, .15, .13, .08, .08, .01, .02, .02),
    "Digital natives":    (.12, .31, .06, .05, .17, .02, .00, .20, .07),
    "Regular travellers": (.05, .10, .03, .03, .42, .16, .10, .01, .10),
    "Established savers": (.18, .22, .09, .03, .13, .22, .11, .00, .02),
}

# ---------------------------------------------------------------- customers
seg_names = list(SEGMENTS)
seg = rng.choice(seg_names, N, p=[v[0] for v in SEGMENTS.values()])
reg = rng.choice(list(REGIONS), N, p=list(REGIONS.values()))
rows, holdings = [], []
base_risk = {1: .185, 2: .090, 3: .042, 4: .014}
uplift_base = {"Classic Credit": 55, "Cashback Credit": 145, "Low Rate Credit": 45, "Travel Credit": 175,
               "Rewards Gold": 240, "Premier World": 420, "Credit Builder": 35}
for i in range(N):
    s, r = seg[i], reg[i]
    _, mult, dig, pm, dep, tmix = SEGMENTS[s]
    tier = rng.choice(TIERS, p=tmix)
    age = rng.choice(AGES, p=AGE_MIX[s])
    products = int(np.clip(1 + rng.poisson(pm - 1), 1, 4))
    digital = int(rng.random() < dig)
    p = base_risk[products] * mult * (0.82 if digital else 1.22) * {"London": 1.12, "Scotland": .90}.get(r, 1.0)
    at_risk = int(rng.random() < min(p, .9))
    deposits = float(rng.lognormal(np.log(dep), .85)) * {"Core": .55, "Plus": 1.6, "Premier": 9, "Private": 42}[tier]
    debit = "Premier Debit" if tier in ("Premier", "Private") else (
        "Student Debit" if age == "18-29" and rng.random() < .38 else "Everyday Debit")
    held = [debit]
    n_extra = int(rng.binomial(products - 1, .72)) if products > 1 else 0
    aff = np.array(AFFINITY[s])
    if tier in ("Core",):
        aff = aff * np.array([1, 1, 1, 1, 1, .5, 0, 1, 1])
    if n_extra:
        k = min(n_extra, int((aff > 0).sum()))
        held += list(rng.choice(CREDIT, k, replace=False, p=aff / aff.sum()))
    # next offer: the best-fitting card not held, from those with a stated uplift
    opts = [(a, c) for a, c in zip(aff, CREDIT) if c in uplift_base and c not in held and a > 0]
    w = np.array([a for a, _ in opts]) ** 1.6
    nxt = opts[rng.choice(len(opts), p=w / w.sum())][1]
    uplift = uplift_base[nxt] * float(rng.lognormal(-.08, .4))
    if at_risk or rng.random() > .42:        # do not sell to someone about to leave, or with weak fit
        nxt, uplift = "No offer", 0.0
    revenue = 14 + 21 * (len(held) - 1) + 9 * products + .0011 * min(deposits, 250_000) + float(rng.gamma(2, 9))
    rows.append((i + 1, r, s, tier, age, products, "Yes" if digital else "No", at_risk,
                 round(deposits), round(revenue, 2), nxt, round(uplift, 2)))
    for c in held:
        info = next(x for x in CARDS if x[0] == c)
        limit = bal = late = 0
        if info[1] == "Credit":
            limit = round(info[5] * float(rng.lognormal(0, .3)), -2)
            use = float(np.clip(rng.beta(2, 4) * {"Credit Builder": 2.0, "Balance Transfer": 1.9,
                                                "Classic Credit": 1.2}.get(c, .85), 0, .99))
            bal = round(limit * use)
            late = int(rng.random() < info[4] * {"Budget builders": 1.35}.get(s, 1))
        holdings.append((i + 1, c, limit, bal, late))

cust = pd.DataFrame(rows, columns=["CustomerKey", "Region", "Segment", "Tier", "AgeBand", "Products", "Digital",
                                   "AtRisk", "Deposits", "CardRevenue", "NextCard", "OfferUplift"])
hold = pd.DataFrame(holdings, columns=["CustomerKey", "Card", "CreditLimit", "Balance", "Late30"])

# ---------------------------------------------------------------- spend: region x card x month
months = pd.period_range("2023-12", "2026-11", freq="M")
season = {1: .91, 2: .90, 3: .97, 4: .98, 5: 1.0, 6: 1.01, 7: 1.04, 8: 1.03, 9: .98, 10: 1.01, 11: 1.09, 12: 1.17}
travel = {1: .85, 2: .9, 3: .95, 4: 1.05, 5: 1.1, 6: 1.25, 7: 1.4, 8: 1.4, 9: 1.1, 10: .95, 11: .8, 12: .85}
avg_payment = {"Debit": 27, "Credit": 44, "Prepaid": 31}
n_held = hold.merge(cust[["CustomerKey", "Region"]]).groupby(["Region", "Card"]).size()
spend = []
for r in REGIONS:
    for name, typ, per, g, *_ in CARDS:
        n = int(n_held.get((r, name), 0))
        if not n:
            continue
        gr = g + {"Scotland": .05, "Midlands": .02}.get(r, 0)
        for j, m in enumerate(months):
            f = travel[m.month] if "Travel" in name else season[m.month]
            v = n * per * (1 + gr) ** ((j - 35) / 12) * f * float(rng.normal(1, .012))
            spend.append((r, name, m.to_timestamp().date().isoformat(), round(v, 2),
                          max(1, round(v / (avg_payment[typ] * float(rng.normal(1, .03)))))))
spend = pd.DataFrame(spend, columns=["Region", "Card", "Month", "Spend", "Payments"])

# ---------------------------------------------------------------- dimensions
region = pd.DataFrame({"Region": list(REGIONS), "RegionSort": range(1, 7)})
card = pd.DataFrame([(c[0], c[1], i + 1) for i, c in enumerate(CARDS)], columns=["Card", "CardType", "CardSort"])
dates = pd.DataFrame({"Month": [m.to_timestamp().date().isoformat() for m in months],
                      "MonthLabel": [m.strftime("%b %Y") for m in months], "Year": [m.year for m in months]})

# ---------------------------------------------------------------- the grid the assistant reads
# A custom visual gets one flat table, so grains are stacked and told apart by Kind. It carries no
# customer key: the assistant is never handed a row about one identified person.
D = ["Kind", "Region", "Segment", "Tier", "AgeBand", "Products", "Digital", "Card", "Month"]
V = ["Customers", "AtRisk", "Deposits", "CardRevenue", "RevenueAtRisk", "OfferUplift", "Cards", "LateCards",
     "Balance", "CreditLimit", "Spend", "Payments"]
cust["RevenueAtRisk"] = cust.CardRevenue * cust.AtRisk
parts = []


def add(kind, frame, by, **aggs):
    g = frame.groupby(by, as_index=False).agg(**aggs)
    g["Kind"] = kind
    parts.append(g)


c_aggs = dict(Customers=("CustomerKey", "size"), AtRisk=("AtRisk", "sum"), Deposits=("Deposits", "sum"),
              CardRevenue=("CardRevenue", "sum"), RevenueAtRisk=("RevenueAtRisk", "sum"))
add("Profile", cust, ["Region", "Segment", "Products", "Digital"], **c_aggs)
add("Tier", cust, ["Region", "Tier"], **c_aggs)
add("Age", cust, ["Region", "AgeBand"], **c_aggs)
off = cust[cust.NextCard != "No offer"].rename(columns={"NextCard": "Card"})
add("Offer", off, ["Region", "Segment", "Card"], Customers=("CustomerKey", "size"), OfferUplift=("OfferUplift", "sum"))
add("Card", hold.merge(cust[["CustomerKey", "Region"]]), ["Region", "Card"], Cards=("Card", "size"),
    LateCards=("Late30", "sum"), Balance=("Balance", "sum"), CreditLimit=("CreditLimit", "sum"))
sp = spend.assign(Month=spend.Month.str[:7])
add("Spend", sp, ["Region", "Card", "Month"], Spend=("Spend", "sum"), Payments=("Payments", "sum"))
grid = pd.concat(parts, ignore_index=True)
for d in D:
    grid[d] = grid[d].astype(object).where(grid[d].notna(), "-")
grid["Products"] = grid["Products"].map(lambda x: x if x == "-" else str(int(x)))
grid[V] = grid[V].fillna(0).round(2)
grid = grid[D + V]

cust = cust.drop(columns="RevenueAtRisk")
for name, df in dict(region=region, card=card, month=dates, customer=cust, holding=hold, spend=spend,
                     assistant_grid=grid).items():
    df.to_csv(OUT / f"{name}.csv", index=False, lineterminator="\n")
    print(f"{name:15} {len(df):>7,} rows")

if __name__ == "__main__":
    a = cust.AtRisk.mean()
    print(f"at risk {cust.AtRisk.sum():,} ({a:.1%})")
    print(cust.groupby("Segment").AtRisk.agg(["size", "mean"]).round(3))
    print(cust.groupby("Products").AtRisk.agg(["size", "mean"]).round(3))
    t = cust.groupby("Tier").agg(n=("Tier", "size"), d=("Deposits", "sum")); print((t / t.sum()).round(3))
    print(hold.groupby("Card").agg(n=("Card", "size"), late=("Late30", "mean"), b=("Balance", "sum"), l=("CreditLimit", "sum")).round(3))
    print(cust.groupby("NextCard").OfferUplift.agg(["size", "sum"]).round(0))
    print((spend.groupby("Month").Spend.sum() / 1e6).round(1).tolist())
    print("smallest assistant customer groups:", (grid[grid.Kind == "Profile"].Customers < 10).sum(), "of", (grid.Kind == "Profile").sum())
