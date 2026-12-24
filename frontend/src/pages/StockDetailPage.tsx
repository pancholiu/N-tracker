import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";

import {
  type Asset,
  useAssets,
  useDeleteAsset,
  useLots,
  usePrices,
  useSettings,
} from "../api/queries";
import { ActionMenu } from "../components/ActionMenu";
import { BuyDialog } from "../components/BuyDialog";
import { ConfirmDeleteDialog } from "../components/ConfirmDeleteDialog";
import { LogPriceDialog } from "../components/LogPriceDialog";
import { LotsTable } from "../components/LotsTable";
import { PriceHistory } from "../components/PriceHistory";
import { QueryStatus } from "../components/QueryStatus";
import { StatusLegend } from "../components/Status";
import { formatMoney } from "../format/money";
import { formatPercent } from "../format/percent";

/** "2 lots", "1 price"; nothing for zero. */
function count(items: unknown[] | undefined, noun: string): string[] {
  if (!items?.length) return [];
  return [`${items.length} ${noun}${items.length === 1 ? "" : "s"}`];
}

/** Finds the stock in the portfolio's list, so both pages share one cached query. */
export function StockDetailPage() {
  const { stockId } = useParams();
  const assets = useAssets();
  const asset = assets.data?.find(({ id }) => String(id) === stockId);

  return (
    <>
      <Link to="/" className="back-link">
        ← Portfolio
      </Link>
      {asset && <StockDetail key={asset.id} asset={asset} />}
      {!assets.data && <QueryStatus error={assets.error} />}
      {assets.data && !asset && <h1>Stock not found</h1>}
    </>
  );
}

function StockDetail({ asset }: { asset: Asset }) {
  const navigate = useNavigate();
  const lots = useLots(asset.id);
  const prices = usePrices(asset.id);
  const settings = useSettings();
  const deleteAsset = useDeleteAsset();
  const [openDialog, setOpenDialog] = useState<"buy" | "price" | "delete" | null>(null);
  const closeDialog = () => setOpenDialog(null);
  const { current_price } = asset.summary;

  const dependents =
    lots.data && prices.data
      ? [...count(lots.data, "lot"), ...count(prices.data, "price")]
      : ["All its lots and prices"]; // the lists may still be loading

  return (
    <>
      <div className="page-header">
        <div>
          <h1>
            {asset.symbol}
            {current_price && ` · ${formatMoney(current_price, asset.currency)}`}
          </h1>
          <span className="muted">
            {asset.name} · {asset.exchange} · {asset.currency}
            {settings.data && ` · ${formatPercent(settings.data.margin_pct)} margin (global)`}
          </span>
        </div>
        <div className="actions">
          <button onClick={() => setOpenDialog("buy")}>+ Buy</button>
          <button className="primary" onClick={() => setOpenDialog("price")}>
            Log price
          </button>
          <ActionMenu label="More actions">
            <button
              className="subtle"
              onClick={() => {
                deleteAsset.reset(); // forget the error of an earlier attempt
                setOpenDialog("delete");
              }}
            >
              Delete stock
            </button>
          </ActionMenu>
        </div>
      </div>
      {lots.data ? (
        <LotsTable asset={asset} lots={lots.data} />
      ) : (
        <QueryStatus error={lots.error} />
      )}
      {prices.data ? (
        <PriceHistory asset={asset} prices={prices.data} />
      ) : (
        <QueryStatus error={prices.error} />
      )}
      <StatusLegend />
      {openDialog === "buy" && <BuyDialog asset={asset} onClose={closeDialog} />}
      {openDialog === "price" && <LogPriceDialog asset={asset} onClose={closeDialog} />}
      {openDialog === "delete" && (
        <ConfirmDeleteDialog
          name={asset.symbol}
          alsoDeletes={dependents}
          pending={deleteAsset.isPending}
          error={deleteAsset.error}
          onConfirm={() => deleteAsset.mutate(asset.id, { onSuccess: () => void navigate("/") })}
          onClose={closeDialog}
        />
      )}
    </>
  );
}
