import type { ReactNode } from "react";

import type { Asset, Lot } from "../api/queries";
import { formatDate } from "../format/date";
import { formatMoney, formatSignedMoney } from "../format/money";
import { formatUnitsLeft } from "../format/quantity";
import { StatusPill } from "./Status";

interface LotCardsProps {
  asset: Asset;
  lots: Lot[];
  onSell: (lot: Lot) => void;
  /** The lot's "⋯" menu. */
  menu: (lot: Lot) => ReactNode;
}

/** The lots on a phone. Tapping a card sells from it, and so does the button that swiping
 * it reveals: the swipe is the card scrolling sideways, so it needs no touch handling. */
export function LotCards({ asset, lots, onSell, menu }: LotCardsProps) {
  return (
    <>
      <ul className="lot-cards">
        {lots.map((lot) => (
          <li key={lot.id} className={`lot-card ${lot.status ?? ""}`}>
            <div className="lot-swipe">
              <button className="lot-face" aria-haspopup="dialog" onClick={() => onSell(lot)}>
                <span className="lot-line">
                  <span>
                    {formatDate(lot.purchased_on)} · {formatUnitsLeft(lot)} u.
                  </span>{" "}
                  {lot.status && lot.unrealized_pct && (
                    <StatusPill status={lot.status} pct={lot.unrealized_pct} />
                  )}
                </span>{" "}
                <span className="muted">
                  at {formatMoney(lot.price, asset.currency)}
                  {lot.unrealized_gain !== null &&
                    ` · ${formatSignedMoney(lot.unrealized_gain, asset.currency)}`}
                </span>
              </button>
              <button
                className="primary lot-sell"
                aria-label={`Sell ${formatDate(lot.purchased_on)} lot`}
                onClick={() => onSell(lot)}
              >
                Sell
              </button>
            </div>
            {/* Outside the swipe area, which would cut the open menu off. */}
            {menu(lot)}
          </li>
        ))}
      </ul>
      <p className="muted small lot-hint">Swipe or tap a lot to sell</p>
    </>
  );
}
