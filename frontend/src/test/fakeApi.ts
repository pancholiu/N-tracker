/** In-memory stand-in for the backend. Uses the real openapi-fetch client, so tests also
 * cover URLs, bodies and error handling. */

import createClient from "openapi-fetch";

import type { Asset, Lot } from "../api/queries";
import type { paths } from "../api/schema";

export const db: { assets: Asset[]; lots: Lot[] } = { assets: [], lots: [] };
let nextId = 100;

const detail = (status: number, detail: unknown) => Response.json({ detail }, { status });

async function handle(request: Request): Promise<Response> {
  const [, resource, idText, child] = new URL(request.url).pathname.split("/");
  const id = Number(idText);

  if (request.method === "DELETE") {
    if (resource === "assets") db.assets = db.assets.filter((asset) => asset.id !== id);
    db.lots = db.lots.filter((lot) => (resource === "assets" ? lot.asset_id : lot.id) !== id);
    return new Response(null, { status: 204 });
  }
  if (request.method === "GET") {
    return Response.json(child ? db.lots.filter((lot) => lot.asset_id === id) : db.assets);
  }
  if (child) {
    const body = (await request.json()) as Omit<Lot, "id" | "asset_id">;
    if (body.quantity === "0") {
      return detail(422, [{ loc: ["body", "quantity"], msg: "Input should be greater than 0" }]);
    }
    db.lots.push({ ...body, id: nextId++, asset_id: id });
    return Response.json(db.lots.at(-1), { status: 201 });
  }
  const body = (await request.json()) as Omit<Asset, "id">;
  if (db.assets.some((asset) => asset.symbol === body.symbol)) {
    return detail(409, `${body.symbol} already exists on ${body.exchange}`);
  }
  db.assets.push({ ...body, id: nextId++ });
  return Response.json(db.assets.at(-1), { status: 201 });
}

export const api = createClient<paths>({ baseUrl: "http://api.test", fetch: handle });
