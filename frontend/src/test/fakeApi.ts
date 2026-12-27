/** In-memory stand-in for the backend. Uses the real openapi-fetch client, so tests also
 * cover URLs, bodies and error handling. It stores what it is sent and serves back whatever
 * the test seeded: it computes no statuses or figures, since that is the backend's job. */

import createClient from "openapi-fetch";

import type { Asset, CurrencyTotals, Lot, Price, Sale, Settings } from "../api/queries";
import type { paths } from "../api/schema";

export const db = {
  assets: [] as Asset[],
  lots: [] as Lot[],
  sales: [] as Sale[],
  prices: [] as Price[],
  portfolio: [] as CurrencyTotals[],
  settings: { margin_pct: "5.00" },
};
let nextId = 100;

/** What the API sends for a stock with no lots and no price. */
export const EMPTY_SUMMARY: Asset["summary"] = {
  current_price: null,
  price_date: null,
  units_left: "0",
  invested: "0",
  average_price: null,
  current_value: null,
  unrealized_gain: null,
  unrealized_pct: null,
  realized_gain: "0",
  green_count: 0,
  open_lot_count: 0,
  unit_shares_pct: null,
};

const detail = (status: number, detail: unknown) => Response.json({ detail }, { status });
const noContent = () => new Response(null, { status: 204 });
const created = (body: unknown) => Response.json(body, { status: 201 });

type Handler = (
  id: number,
  body: () => Promise<unknown>,
  query: URLSearchParams,
) => Response | Promise<Response>;

/** Keyed by method and path, with any numeric id replaced by ":id". */
const routes: Record<string, Handler> = {
  "GET /assets": () => Response.json(db.assets),
  "POST /assets": async (_, body) => {
    const asset = (await body()) as Omit<Asset, "id" | "summary">;
    if (db.assets.some(({ symbol }) => symbol === asset.symbol)) {
      return detail(409, `${asset.symbol} already exists on ${asset.exchange}`);
    }
    db.assets.push({ ...asset, id: nextId++, summary: EMPTY_SUMMARY });
    return created(db.assets.at(-1));
  },
  "DELETE /assets/:id": (id) => {
    db.assets = db.assets.filter((asset) => asset.id !== id);
    db.lots = db.lots.filter((lot) => lot.asset_id !== id);
    db.sales = db.sales.filter((sale) => sale.asset_id !== id);
    db.prices = db.prices.filter((price) => price.asset_id !== id);
    return noContent();
  },
  "GET /assets/:id/lots": (id) => Response.json(db.lots.filter((l) => l.asset_id === id)),
  "POST /assets/:id/lots": async (id, body) => {
    const lot = (await body()) as Pick<Lot, "purchased_on" | "quantity" | "price">;
    if (lot.quantity === "0") {
      return detail(422, [{ loc: ["body", "quantity"], msg: "Input should be greater than 0" }]);
    }
    const noPrice = { status: null, unrealized_gain: null, unrealized_pct: null };
    db.lots.push({ ...lot, ...noPrice, units_left: lot.quantity, id: nextId++, asset_id: id });
    return created(db.lots.at(-1));
  },
  "DELETE /lots/:id": (id) => {
    db.lots = db.lots.filter((lot) => lot.id !== id);
    db.sales = db.sales.filter((sale) => sale.lot_id !== id);
    return noContent();
  },
  "GET /sales": (_, __, query) => {
    const assetId = query.get("asset_id");
    return Response.json(db.sales.filter((s) => !assetId || String(s.asset_id) === assetId));
  },
  "POST /lots/:id/sales": async (id, body) => {
    const sale = (await body()) as Pick<Sale, "sold_on" | "quantity" | "price">;
    if (sale.quantity === "999") return detail(409, "Only 20 units left in this lot");
    const lot = db.lots.find((l) => l.id === id)!;
    const { symbol, currency } = db.assets.find((a) => a.id === lot.asset_id)!;
    const { asset_id, purchased_on } = lot;
    const from = { lot_id: id, asset_id, symbol, currency, purchased_on };
    db.sales.unshift({ ...sale, ...from, id: nextId++, realized_gain: "0" });
    return created(db.sales[0]);
  },
  "DELETE /sales/:id": (id) => {
    db.sales = db.sales.filter((sale) => sale.id !== id);
    return noContent();
  },
  "GET /assets/:id/prices": (id) => Response.json(db.prices.filter((p) => p.asset_id === id)),
  "POST /assets/:id/prices": async (id, body) => {
    const price = (await body()) as Pick<Price, "recorded_on" | "price">;
    db.prices.unshift({ ...price, id: nextId++, asset_id: id });
    return created(db.prices[0]);
  },
  "DELETE /prices/:id": (id) => {
    db.prices = db.prices.filter((price) => price.id !== id);
    return noContent();
  },
  "GET /portfolio": () => Response.json(db.portfolio),
  "GET /settings": () => Response.json(db.settings),
  "PUT /settings": async (_, body) => {
    db.settings = (await body()) as Settings;
    return Response.json(db.settings);
  },
};

async function handle(request: Request): Promise<Response> {
  const { pathname, searchParams } = new URL(request.url);
  const id = Number(/\d+/.exec(pathname)?.[0]);
  const route = routes[`${request.method} ${pathname.replace(/\d+/, ":id")}`];
  if (!route) return detail(404, `No fake route for ${request.method} ${pathname}`);
  return route(id, () => request.json(), searchParams);
}

export const api = createClient<paths>({ baseUrl: "http://api.test", fetch: handle });
