import { useState } from "react";

import { type Asset, type Lot, type Sale, useDeleteLot } from "../api/queries";
import { formatDate } from "../format/date";
import { formatMoney, formatSignedMoney } from "../format/money";
import { countOf, formatQuantity } from "../format/quantity";
import { ActionMenu } from "./ActionMenu";
import { ConfirmDeleteDialog } from "./ConfirmDeleteDialog";
import { SellDialog } from "./SellDialog";
import { gainClass, StatusPill } from "./Status";

interface LotsTableProps {
  asset: Asset;
  lots: Lot[];
  /** The stock's sales; undefined while they load. */
  sales: Sale[] | undefined;
}

/** "15 / 20" once some units were sold, plain "20" before that. */
function unitsLeft(lot: Lot): string {
  const left = formatQuantity(lot.units_left);
  const bought = formatQuantity(lot.quantity);
  return left === bought ? left : `${left} / ${bought}`;
}

/** A stock's lots, in the order the API sends them: green, amber, red. P/L and status
 * stay empty until a price is logged. */
export function LotsTable({ asset, lots, sales }: LotsTableProps) {
  const deleteLot = useDeleteLot();
  const [deleting, setDeleting] = useState<Lot | null>(null);
  const [selling, setSelling] = useState<Lot | null>(null);
  const alsoDeletes = (lot: Lot) =>
    sales
      ? countOf(sales.filter(({ lot_id }) => lot_id === lot.id).length, "sale")
      : ["All its sales"]; // still loading

  if (lots.length === 0) {
    // The API leaves fully sold lots out.
    return <p className="muted">{sales?.length ? "Every lot is sold." : "No purchases yet."}</p>;
  }
  return (
    <>
      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th className="number">Left</th>
            <th className="number">Bought at</th>
            <th className="number">P/L</th>
            <th>Status</th>
            <th aria-label="Actions" />
          </tr>
        </thead>
        <tbody>
          {lots.map((lot) => (
            <tr key={lot.id}>
              <td>{formatDate(lot.purchased_on)}</td>
              <td className="number">{unitsLeft(lot)}</td>
              <td className="number">{formatMoney(lot.price, asset.currency)}</td>
              {lot.unrealized_gain === null ? (
                <td className="number muted">—</td>
              ) : (
                <td className={`number ${gainClass(lot.unrealized_gain)}`}>
                  {formatSignedMoney(lot.unrealized_gain, asset.currency)}
                </td>
              )}
              <td>
                {lot.status && lot.unrealized_pct && (
                  <StatusPill status={lot.status} pct={lot.unrealized_pct} />
                )}
              </td>
              <td>
                <div className="row-actions">
                  <button
                    aria-label={`Sell ${formatDate(lot.purchased_on)} lot`}
                    onClick={() => setSelling(lot)}
                  >
                    Sell
                  </button>
                  <ActionMenu label={`More actions for ${formatDate(lot.purchased_on)} lot`}>
                    <button
                      className="subtle"
                      onClick={() => {
                        deleteLot.reset(); // forget the error of an earlier attempt
                        setDeleting(lot);
                      }}
                    >
                      Delete lot
                    </button>
                  </ActionMenu>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {selling && <SellDialog asset={asset} lot={selling} onClose={() => setSelling(null)} />}
      {deleting && (
        <ConfirmDeleteDialog
          name={`${formatDate(deleting.purchased_on)} lot`}
          alsoDeletes={alsoDeletes(deleting)}
          pending={deleteLot.isPending}
          error={deleteLot.error}
          onConfirm={() => deleteLot.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
          onClose={() => setDeleting(null)}
        />
      )}
    </>
  );
}
