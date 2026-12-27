import { useState } from "react";
import { Link } from "react-router";

import { type Sale, useDeleteSale } from "../api/queries";
import { formatDate } from "../format/date";
import { formatMoney, formatSignedMoney } from "../format/money";
import { formatUnits } from "../format/quantity";
import { ConfirmDeleteDialog } from "./ConfirmDeleteDialog";
import { gainClass } from "./Status";

/** Sales, newest first, as the API sends them. `showStock` says which stock each one is
 * from, for the list that mixes them. */
export function SalesTable({ sales, showStock = false }: { sales: Sale[]; showStock?: boolean }) {
  const deleteSale = useDeleteSale();
  const [deleting, setDeleting] = useState<Sale | null>(null);

  return (
    <>
      {sales.length === 0 ? (
        <p className="muted">No sales yet.</p>
      ) : (
        <table>
          <tbody>
            {sales.map((sale) => (
              <tr key={sale.id}>
                <td>{formatDate(sale.sold_on)}</td>
                {showStock && (
                  <td>
                    <Link to={`/stocks/${sale.asset_id}`}>{sale.symbol}</Link>{" "}
                    <span className="muted small">{sale.currency}</span>
                  </td>
                )}
                <td>
                  {formatUnits(sale.quantity)} from the {formatDate(sale.purchased_on)} lot at{" "}
                  {formatMoney(sale.price, sale.currency)}
                </td>
                <td className={`number ${gainClass(sale.realized_gain)}`}>
                  {formatSignedMoney(sale.realized_gain, sale.currency)}
                </td>
                <td className="number">
                  <button
                    className="subtle"
                    aria-label={`Delete ${formatDate(sale.sold_on)} ${sale.symbol} sale`}
                    onClick={() => {
                      deleteSale.reset(); // forget the error of an earlier attempt
                      setDeleting(sale);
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
          name={`${formatDate(deleting.sold_on)} ${deleting.symbol} sale`}
          note={`The ${formatDate(deleting.purchased_on)} lot gets ${formatUnits(deleting.quantity)} back.`}
          pending={deleteSale.isPending}
          error={deleteSale.error}
          onConfirm={() => deleteSale.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
          onClose={() => setDeleting(null)}
        />
      )}
    </>
  );
}
