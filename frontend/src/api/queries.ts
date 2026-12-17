/** Queries and mutations for stocks (the API's "assets") and their lots. */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "./client";
import type { components } from "./schema";

type Schemas = components["schemas"];
export type Asset = Schemas["AssetRead"];
export type Lot = Schemas["LotRead"];

const ASSETS_KEY = ["assets"];
const lotsKey = (assetId: number) => ["lots", assetId];

/** FastAPI sends `detail` as a string (404, 409) or as a list of field errors (422). */
function errorMessage(body: unknown, status: number): string {
  const detail = (body as { detail?: unknown } | undefined)?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return (detail as Schemas["ValidationError"][])
      .map(({ loc, msg }) => `${loc.at(-1)}: ${msg}`)
      .join("; ");
  }
  return `Request failed (${status})`;
}

/** openapi-fetch returns HTTP errors instead of throwing; TanStack Query needs a throw. */
async function unwrap<T>(
  request: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<T> {
  const { data, error, response } = await request;
  if (!response.ok) throw new Error(errorMessage(error, response.status));
  return data as T;
}

export function useAssets() {
  return useQuery({ queryKey: ASSETS_KEY, queryFn: () => unwrap(api.GET("/assets")) });
}

export function useCreateAsset() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: Schemas["AssetCreate"]) => unwrap(api.POST("/assets", { body })),
    onSuccess: () => client.invalidateQueries({ queryKey: ASSETS_KEY }),
  });
}

export function useDeleteAsset() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (asset_id: number) =>
      unwrap(api.DELETE("/assets/{asset_id}", { params: { path: { asset_id } } })),
    // Not awaited: the refetch unmounts the detail page, which must navigate away first.
    onSuccess: () => void client.invalidateQueries({ queryKey: ASSETS_KEY }),
  });
}

export function useLots(assetId: number) {
  return useQuery({
    queryKey: lotsKey(assetId),
    queryFn: () =>
      unwrap(api.GET("/assets/{asset_id}/lots", { params: { path: { asset_id: assetId } } })),
  });
}

export function useCreateLot(assetId: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: Schemas["LotCreate"]) =>
      unwrap(
        api.POST("/assets/{asset_id}/lots", { params: { path: { asset_id: assetId } }, body }),
      ),
    onSuccess: () => client.invalidateQueries({ queryKey: lotsKey(assetId) }),
  });
}

export function useDeleteLot(assetId: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (lot_id: number) =>
      unwrap(api.DELETE("/lots/{lot_id}", { params: { path: { lot_id } } })),
    onSuccess: () => client.invalidateQueries({ queryKey: lotsKey(assetId) }),
  });
}
