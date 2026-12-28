import { Fragment, useState } from "react";

import { type CurrencyTotals, useAssets, usePortfolio, useSettings } from "../api/queries";
import { NewStockDialog } from "../components/NewStockDialog";
import { QueryStatus } from "../components/QueryStatus";
import { gainClass, StatusLegend } from "../components/Status";
import { StockCard } from "../components/StockCard";
import { formatMoney, formatSignedMoney } from "../format/money";
import { formatPercent, formatSignedPercent } from "../format/percent";

/** One currency's unrealized and realized gain. Currencies are never added together. */
function GainCard({ totals }: { totals: CurrencyTotals }) {
  const { currency, unrealized_gain, unrealized_pct, realized_gain } = totals;
  return (
    <div className="metric">
      <span className="muted small">{currency} · unrealized</span>
      {unrealized_gain === null ? (
        <b>—</b>
      ) : (
        <b className={gainClass(unrealized_gain)}>{formatSignedMoney(unrealized_gain, currency)}</b>
      )}
      <span className="small">
        {unrealized_pct === null ? "No prices logged yet" : formatSignedPercent(unrealized_pct)}
        {` · realized ${formatSignedMoney(realized_gain, currency)}`}
      </span>
    </div>
  );
}

/** What one currency's priced stocks are worth now, next to what they cost. */
function ValueCard({ totals }: { totals: CurrencyTotals }) {
  const { currency, current_value, priced_invested } = totals;
  return (
    <div className="metric">
      <span className="muted small">{currency} · current value</span>
      <b>{current_value === null ? "—" : formatMoney(current_value, currency)}</b>
      <span className="small">
        {current_value === null
          ? "No prices logged yet"
          : `invested ${formatMoney(priced_invested, currency)}`}
      </span>
    </div>
  );
}

export function PortfolioPage() {
  const assets = useAssets();
  const portfolio = usePortfolio();
  const settings = useSettings();
  const [adding, setAdding] = useState(false);

  return (
    <>
      <h1>Portfolio</h1>
      <div className="card-grid totals">
        {portfolio.data?.map((totals) => (
          <Fragment key={totals.currency}>
            <GainCard totals={totals} />
            <ValueCard totals={totals} />
          </Fragment>
        ))}
      </div>
      <div className="page-header">
        <span className="muted">
          {settings.data && `Minimum margin: ${formatPercent(settings.data.margin_pct)}`}
        </span>
        <button onClick={() => setAdding(true)}>+ New stock</button>
      </div>
      {!assets.data && <QueryStatus error={assets.error} />}
      {assets.data?.length === 0 && <p className="muted">No stocks yet. Add your first one.</p>}
      <div className="card-grid">
        {assets.data?.map((asset) => (
          <StockCard key={asset.id} asset={asset} />
        ))}
      </div>
      <StatusLegend />
      {adding && <NewStockDialog onClose={() => setAdding(false)} />}
    </>
  );
}
