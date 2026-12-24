import { useState } from "react";

import { type Asset, type Lot, useDeleteLot } from "../api/queries";
import { formatDate } from "../format/date";
import { formatMoney, formatSignedMoney } from "../format/money";
import { formatQuantity } from "../format/quantity";
import { ConfirmDeleteDialog } from "./ConfirmDeleteDialog";
import { gainClass, StatusPill } from "./Status";

/** A stock's lots, in the order the API sends them: green, amber, red. P/L and status
 * stay empty until a price is logged. */
export function LotsTable({ asset, lots }: { asset: Asset; lots: Lot[] }) {
  const deleteLot = useDeleteLot();
  const [deleting, setDeleting] = useState<Lot | null>(null);

  if (lots.length === 0) return <p className="muted">No purchases yet.</p>;
  return (
    <>
      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th className="number">Units</th>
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
              <td className="number">{formatQuantity(lot.quantity)}</td>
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
              <td className="number">
                <button
                  className="subtle"
                  aria-label={`Delete ${formatDate(lot.purchased_on)} lot`}
                  onClick={() => {
                    deleteLot.reset(); // forget the error of an earlier attempt
                    setDeleting(lot);
                  }}
                >
                  Delete
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {deleting && (
        <ConfirmDeleteDialog
          name={`${formatDate(deleting.purchased_on)} lot`}
          pending={deleteLot.isPending}
          error={deleteLot.error}
          onConfirm={() => deleteLot.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
          onClose={() => setDeleting(null)}
        />
      )}
    </>
  );
}
