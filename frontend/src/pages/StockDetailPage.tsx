import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";

import { type Asset, useAssets, useDeleteAsset, useLots } from "../api/queries";
import { ActionMenu } from "../components/ActionMenu";
import { BuyDialog } from "../components/BuyDialog";
import { ConfirmDeleteDialog } from "../components/ConfirmDeleteDialog";
import { LotsTable } from "../components/LotsTable";
import { QueryStatus } from "../components/QueryStatus";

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
  const deleteAsset = useDeleteAsset();
  const [openDialog, setOpenDialog] = useState<"buy" | "delete" | null>(null);
  const closeDialog = () => setOpenDialog(null);

  let dependents = ["All its lots"]; // the list may still be loading
  if (lots.data) {
    const count = lots.data.length;
    dependents = count === 0 ? [] : [count === 1 ? "1 lot" : `${count} lots`];
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h1>{asset.symbol}</h1>
          <span className="muted">
            {asset.name} · {asset.exchange} · {asset.currency}
          </span>
        </div>
        <div className="actions">
          <button onClick={() => setOpenDialog("buy")}>+ Buy</button>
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
      {openDialog === "buy" && <BuyDialog asset={asset} onClose={closeDialog} />}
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
