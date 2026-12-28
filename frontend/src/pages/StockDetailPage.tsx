import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";

import {
  type Asset,
  useAssets,
  useDeleteAsset,
  useLots,
  usePrices,
  useSales,
  useSettings,
} from "../api/queries";
import { ActionMenu } from "../components/ActionMenu";
import { BuyDialog } from "../components/BuyDialog";
import { ConfirmDeleteDialog } from "../components/ConfirmDeleteDialog";
import { LogPriceDialog } from "../components/LogPriceDialog";
import { LotsTable } from "../components/LotsTable";
import { PriceChart } from "../components/PriceChart";
import { PriceHistory } from "../components/PriceHistory";
import { QueryStatus } from "../components/QueryStatus";
import { SalesTable } from "../components/SalesTable";
import { StatusLegend } from "../components/Status";
import { formatMoney } from "../format/money";
import { formatPercent } from "../format/percent";
import { countOf } from "../format/quantity";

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
  const sales = useSales(asset.id);
  const prices = usePrices(asset.id);
  const settings = useSettings();
  const deleteAsset = useDeleteAsset();
  const [openDialog, setOpenDialog] = useState<"buy" | "price" | "delete" | null>(null);
  const closeDialog = () => setOpenDialog(null);
  const { current_price } = asset.summary;

  let dependents = ["All its lots, prices and sales"]; // the lists may still be loading
  if (lots.data && prices.data && sales.data) {
    // The API's lots leave out the fully sold ones, but those still have sales.
    const lotIds = new Set([
      ...lots.data.map(({ id }) => id),
      ...sales.data.map(({ lot_id }) => lot_id),
    ]);
    dependents = [
      ...countOf(lotIds.size, "lot"),
      ...countOf(prices.data.length, "price"),
      ...countOf(sales.data.length, "sale"),
    ];
  }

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
      {lots.data && prices.data && (
        <PriceChart asset={asset} lots={lots.data} prices={prices.data} />
      )}
      {lots.data ? (
        <LotsTable asset={asset} lots={lots.data} sales={sales.data} />
      ) : (
        <QueryStatus error={lots.error} />
      )}
      <section className="section">
        <h2>Sales</h2>
        {sales.data ? <SalesTable sales={sales.data} /> : <QueryStatus error={sales.error} />}
      </section>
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
