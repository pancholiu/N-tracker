import { type Asset, useLogPrice } from "../api/queries";
import { todayIso } from "../format/date";
import { FormDialog } from "./FormDialog";

export function LogPriceDialog({ asset, onClose }: { asset: Asset; onClose: () => void }) {
  const logPrice = useLogPrice(asset.id);

  function submit(fields: FormData) {
    // The price stays as typed: the API takes decimal strings and validates them.
    const body = {
      price: fields.get("price") as string,
      recorded_on: fields.get("recorded_on") as string,
    };
    logPrice.mutate(body, { onSuccess: onClose });
  }

  return (
    <FormDialog
      title={`Log ${asset.symbol} price`}
      submitLabel="Log price"
      pending={logPrice.isPending}
      error={logPrice.error}
      onSubmit={submit}
      onClose={onClose}
    >
      <label>
        Price ({asset.currency})
        <input name="price" required inputMode="decimal" autoComplete="off" />
      </label>
      <label>
        Date
        <input name="recorded_on" type="date" required defaultValue={todayIso()} />
      </label>
      <p className="muted">A price logged on the same day replaces it.</p>
    </FormDialog>
  );
}
