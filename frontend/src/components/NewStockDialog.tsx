import { type Asset, useCreateAsset } from "../api/queries";
import { FormDialog } from "./FormDialog";

// schema.d.ts only has types. `satisfies Record` makes tsc fail here if the API's enums
// gain or lose a value.
const EXCHANGES = Object.keys({
  NYSE: 1,
  NASDAQ: 1,
  TSX: 1,
  BCS: 1,
  BVC: 1,
  BMV: 1,
} satisfies Record<Asset["exchange"], 1>);
const CURRENCIES = Object.keys({
  CAD: 1,
  CLP: 1,
  COP: 1,
  MXN: 1,
  USD: 1,
} satisfies Record<Asset["currency"], 1>);

function SelectField({ label, name, values }: { label: string; name: string; values: string[] }) {
  return (
    <label>
      {label}
      <select name={name} required defaultValue="">
        <option value="" disabled>
          Select…
        </option>
        {values.map((value) => (
          <option key={value}>{value}</option>
        ))}
      </select>
    </label>
  );
}

export function NewStockDialog({ onClose }: { onClose: () => void }) {
  const createAsset = useCreateAsset();

  function submit(fields: FormData) {
    const body = {
      symbol: fields.get("symbol") as string,
      name: fields.get("name") as string,
      exchange: fields.get("exchange") as Asset["exchange"],
      currency: fields.get("currency") as Asset["currency"],
    };
    createAsset.mutate(body, { onSuccess: onClose });
  }

  return (
    <FormDialog
      title="New stock"
      submitLabel="Add stock"
      pending={createAsset.isPending}
      error={createAsset.error}
      onSubmit={submit}
      onClose={onClose}
    >
      <label>
        Symbol
        <input name="symbol" required autoComplete="off" />
      </label>
      <label>
        Name
        <input name="name" required autoComplete="off" />
      </label>
      <SelectField label="Exchange" name="exchange" values={EXCHANGES} />
      <SelectField label="Currency" name="currency" values={CURRENCIES} />
    </FormDialog>
  );
}
