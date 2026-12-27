import { useState } from "react";

import { type Asset, type Lot, useCreateSale } from "../api/queries";
import { formatDate, todayIso } from "../format/date";
import { formatMoney, formatSignedMoney, trimZeros } from "../format/money";
import { formatSignedPercent } from "../format/percent";
import { formatQuantity } from "../format/quantity";
import { previewSale } from "../salePreview";
import { FormDialog } from "./FormDialog";
import { gainClass } from "./Status";

interface SellDialogProps {
  asset: Asset;
  lot: Lot;
  onClose: () => void;
}

/** Starts filled in to sell everything left in the lot, today, at the current price. */
export function SellDialog({ asset, lot, onClose }: SellDialogProps) {
  const createSale = useCreateSale(lot.id);
  const [quantity, setQuantity] = useState(trimZeros(lot.units_left));
  const [price, setPrice] = useState(trimZeros(asset.summary.current_price ?? ""));
  const preview = previewSale(quantity, price, lot.price);

  function submit(fields: FormData) {
    // Quantity and price stay as typed: the API takes decimal strings and validates them.
    const body = { quantity, price, sold_on: fields.get("sold_on") as string };
    createSale.mutate(body, { onSuccess: onClose });
  }

  return (
    <FormDialog
      title={`Sell ${formatDate(lot.purchased_on)} lot`}
      submitLabel="Confirm sale"
      pending={createSale.isPending}
      error={createSale.error}
      onSubmit={submit}
      onClose={onClose}
    >
      <p className="muted small">
        {asset.symbol} · bought at {formatMoney(lot.price, asset.currency)} ·{" "}
        {formatQuantity(lot.units_left)} left
      </p>
      <label>
        Quantity
        <input
          required
          inputMode="decimal"
          autoComplete="off"
          value={quantity}
          onChange={(event) => setQuantity(event.target.value)}
        />
      </label>
      <label>
        Sale price ({asset.currency})
        <input
          required
          inputMode="decimal"
          autoComplete="off"
          value={price}
          onChange={(event) => setPrice(event.target.value)}
        />
      </label>
      <label>
        Date
        <input name="sold_on" type="date" required defaultValue={todayIso()} />
      </label>
      <div className="preview">
        <span className="muted">Realized gain</span>
        {preview ? (
          <span className={gainClass(preview.gain)}>
            {formatSignedMoney(preview.gain, asset.currency)} ({formatSignedPercent(preview.pct)})
          </span>
        ) : (
          <span>—</span>
        )}
      </div>
    </FormDialog>
  );
}
