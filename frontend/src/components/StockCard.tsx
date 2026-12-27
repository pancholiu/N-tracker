import { Link } from "react-router";

import type { Asset, LotStatus } from "../api/queries";
import { formatDate } from "../format/date";
import { formatMoney, formatSignedMoney, signOf } from "../format/money";
import { formatQuantity } from "../format/quantity";
import { gainClass } from "./Status";

const STATUSES: LotStatus[] = ["green", "amber", "red"];

/** A stock on the portfolio, with the figures and color bar the API computed for it. */
export function StockCard({ asset }: { asset: Asset }) {
  const s = asset.summary;
  const shares = s.unit_shares_pct; // null until a price is logged
  const money = (amount: string | null) =>
    amount === null ? "—" : formatMoney(amount, asset.currency);

  return (
    <Link to={`/stocks/${asset.id}`} className="card">
      <div className="card-title">
        <span>
          <b>{asset.symbol}</b>{" "}
          <span className="muted small">
            {asset.exchange} · {asset.currency}
          </span>
        </span>
        {shares && (
          <span className={`pill ${s.green_count > 0 ? "green" : ""}`}>
            {s.green_count} of {s.open_lot_count} green
          </span>
        )}
      </div>
      <div className="big-price">{money(s.current_price)}</div>
      <div className="muted small">
        {s.price_date ? `Updated ${formatDate(s.price_date)}` : "No price logged yet"}
      </div>
      <dl className="figures">
        <dt>Units</dt>
        <dd>{formatQuantity(s.units_left)}</dd>
        <dt>Average price</dt>
        <dd>{money(s.average_price)}</dd>
        <dt>Invested</dt>
        <dd>{money(s.invested)}</dd>
        <dt>Current value</dt>
        <dd>{money(s.current_value)}</dd>
        <dt>Unrealized</dt>
        {s.unrealized_gain === null ? (
          <dd>—</dd>
        ) : (
          <dd className={gainClass(s.unrealized_gain)}>
            {formatSignedMoney(s.unrealized_gain, asset.currency)}
          </dd>
        )}
        <dt>Realized</dt>
        <dd className={gainClass(s.realized_gain)}>
          {formatSignedMoney(s.realized_gain, asset.currency)}
        </dd>
      </dl>
      {shares && (
        <div className="status-bar" aria-hidden="true">
          {STATUSES.filter((status) => signOf(shares[status]) > 0).map((status) => (
            // A decimal string is a valid CSS flex-grow, so the widths need no JS math.
            <div key={status} className={status} style={{ flexGrow: shares[status] }} />
          ))}
        </div>
      )}
    </Link>
  );
}
