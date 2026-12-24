import { useState } from "react";

import { type Asset, type Price, useDeletePrice } from "../api/queries";
import { formatDate } from "../format/date";
import { formatMoney } from "../format/money";
import { ConfirmDeleteDialog } from "./ConfirmDeleteDialog";

/** Logged prices, newest (the current one) first, as the API sends them. */
export function PriceHistory({ asset, prices }: { asset: Asset; prices: Price[] }) {
  const deletePrice = useDeletePrice();
  const [deleting, setDeleting] = useState<Price | null>(null);

  return (
    <section className="section">
      <h2>Price history</h2>
      {prices.length === 0 ? (
        <p className="muted">No prices logged yet.</p>
      ) : (
        <table>
          <tbody>
            {prices.map((price) => (
              <tr key={price.id}>
                <td>{formatDate(price.recorded_on)}</td>
                <td className="number">{formatMoney(price.price, asset.currency)}</td>
                <td className="number">
                  <button
                    className="subtle"
                    aria-label={`Delete ${formatDate(price.recorded_on)} price`}
                    onClick={() => {
                      deletePrice.reset(); // forget the error of an earlier attempt
                      setDeleting(price);
                    }}
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {deleting && (
        <ConfirmDeleteDialog
          name={`${formatDate(deleting.recorded_on)} price`}
          pending={deletePrice.isPending}
          error={deletePrice.error}
          onConfirm={() => deletePrice.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
          onClose={() => setDeleting(null)}
        />
      )}
    </section>
  );
}
