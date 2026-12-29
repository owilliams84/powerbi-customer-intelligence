"""Recompute the assistant's figures from the source tables, not from the grid it reads."""
from pathlib import Path
import json
import pandas as pd
D = Path(__file__).resolve().parents[1] / "data"
c, h, s = (pd.read_csv(D / f"{f}.csv") for f in ("customer", "holding", "spend"))
h = h.merge(c[["CustomerKey", "Region"]]); s["M"] = s.Month.str[:7]; months = sorted(s.M.unique())
out = {}
for r in ["All", *sorted(c.Region.unique())]:
    C, H, S = (x if r == "All" else x[x.Region == r] for x in (c, h, s))
    m = S.groupby("M").Spend.sum(); L, P = m[months[-12:]].sum(), m[months[-24:-12]].sum()
    K = H[H.CreditLimit > 0].groupby("Card"); e = {}
    e["customers"], e["atRisk"] = len(C), int(C.AtRisk.sum())
    e["revenueAtRisk"] = float((C.CardRevenue * C.AtRisk).sum()); e["revenue"] = float(C.CardRevenue.sum()); e["deposits"] = float(C.Deposits.sum())
    for key, col in dict(risk_segment="Segment", risk_products="Products", risk_age="AgeBand", risk_digital="Digital").items():
        e[key] = {str(k): float(v) for k, v in C.groupby(col).AtRisk.mean().items() if (C[col] == k).sum() >= 10}
    e["depositShare"] = {k: float(v / C.Deposits.sum()) for k, v in C.groupby("Tier").Deposits.sum().items() if (C.Tier == k).sum() >= 10}
    e["late"] = {k: float(v) for k, v in K.Late30.mean().items() if len(K.get_group(k)) >= 10}
    e["limits"] = {k: float(g.Balance.sum() / g.CreditLimit.sum()) for k, g in K if len(g) >= 10}
    e["spend12"], e["growth"] = float(L), float(L / P - 1)
    e["spendChange"] = {k: float(g[g.M.isin(months[-12:])].Spend.sum() - g[g.M.isin(months[-24:-12])].Spend.sum()) for k, g in S.groupby("Card")}
    e["forecast"] = [float(m[months[i]] * L / P) for i in range(-12, -6)]
    o = C[C.NextCard != "No offer"].groupby("NextCard"); e["offer"] = {k: float(g.OfferUplift.sum()) for k, g in o if len(g) >= 10}
    e["cards"] = {k: int(v) for k, v in H.groupby("Card").size().items() if v >= 10}
    out[r] = e
(D / "expected.json").write_text(json.dumps(out, indent=1) + "\n", encoding="utf-8", newline="\n"); print("expected.json", len(out), "scopes")
