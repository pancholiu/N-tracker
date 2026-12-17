import { useState } from "react";
import { Link } from "react-router";

import { useAssets } from "../api/queries";
import { NewStockDialog } from "../components/NewStockDialog";
import { QueryStatus } from "../components/QueryStatus";

export function PortfolioPage() {
  const assets = useAssets();
  const [adding, setAdding] = useState(false);

  return (
    <>
      <div className="page-header">
        <h1>Portfolio</h1>
        <button onClick={() => setAdding(true)}>+ New stock</button>
      </div>
      {!assets.data && <QueryStatus error={assets.error} />}
      {assets.data?.length === 0 && <p className="muted">No stocks yet. Add your first one.</p>}
      <div className="card-grid">
        {assets.data?.map((asset) => (
          <Link key={asset.id} to={`/stocks/${asset.id}`} className="card">
            <b>{asset.symbol}</b>{" "}
            <span className="muted">
              {asset.exchange} · {asset.currency}
            </span>
          </Link>
        ))}
      </div>
      {adding && <NewStockDialog onClose={() => setAdding(false)} />}
    </>
  );
}
