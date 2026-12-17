import { type Asset, useCreateLot } from "../api/queries";
import { todayIso } from "../format/date";
import { FormDialog } from "./FormDialog";

export function BuyDialog({ asset, onClose }: { asset: Asset; onClose: () => void }) {
  const createLot = useCreateLot(asset.id);

  function submit(fields: FormData) {
    // Quantity and price stay as typed: the API takes decimal strings and validates them.
    const body = {
      purchased_on: fields.get("purchased_on") as string,
      quantity: fields.get("quantity") as string,
      price: fields.get("price") as string,
    };
    createLot.mutate(body, { onSuccess: onClose });
  }

  return (
    <FormDialog
      title={`Buy ${asset.symbol}`}
      submitLabel="Add purchase"
      pending={createLot.isPending}
      error={createLot.error}
      onSubmit={submit}
      onClose={onClose}
    >
      <label>
        Quantity
        <input name="quantity" required inputMode="decimal" autoComplete="off" />
      </label>
      <label>
        Price ({asset.currency})
        <input name="price" required inputMode="decimal" autoComplete="off" />
      </label>
      <label>
        Date
        <input name="purchased_on" type="date" required defaultValue={todayIso()} />
      </label>
    </FormDialog>
  );
}
