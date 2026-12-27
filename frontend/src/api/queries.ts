/** Queries and mutations for stocks (the API's "assets"), lots, sales, prices, the
 * portfolio totals and the settings. */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "./client";
import type { components } from "./schema";

type Schemas = components["schemas"];
export type Asset = Schemas["AssetWithSummary"];
export type Lot = Schemas["LotWithStatus"];
export type LotStatus = Schemas["LotStatus"];
export type Sale = Schemas["SaleRead"];
export type Price = Schemas["PriceRead"];
export type CurrencyTotals = Schemas["CurrencyTotalsRead"];
export type Settings = Schemas["SettingsRead"];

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

const path = (asset_id: number) => ({ params: { path: { asset_id } } });

/**
 * A mutation that refetches every query once it succeeds. Almost any change moves a figure
 * on another screen (a price changes statuses, cards and totals), and the backend is what
 * computes them, so everything is fetched again rather than tracking who depends on what.
 */
function useChange<T>(mutationFn: (variables: T) => Promise<unknown>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn,
    // Not awaited: deleting a stock unmounts its detail page, which must navigate away first.
    onSuccess: () => void client.invalidateQueries(),
  });
}

export function useAssets() {
  return useQuery({ queryKey: ["assets"], queryFn: () => unwrap(api.GET("/assets")) });
}

export const useCreateAsset = () =>
  useChange((body: Schemas["AssetCreate"]) => unwrap(api.POST("/assets", { body })));

export const useDeleteAsset = () =>
  useChange((assetId: number) => unwrap(api.DELETE("/assets/{asset_id}", path(assetId))));

export function useLots(assetId: number) {
  return useQuery({
    queryKey: ["lots", assetId],
    queryFn: () => unwrap(api.GET("/assets/{asset_id}/lots", path(assetId))),
  });
}

export const useCreateLot = (assetId: number) =>
  useChange((body: Schemas["LotCreate"]) =>
    unwrap(api.POST("/assets/{asset_id}/lots", { ...path(assetId), body })),
  );

export const useDeleteLot = () =>
  useChange((lot_id: number) =>
    unwrap(api.DELETE("/lots/{lot_id}", { params: { path: { lot_id } } })),
  );

/** One stock's sales, or everyone's when there is no `assetId`. */
export function useSales(assetId?: number) {
  return useQuery({
    queryKey: ["sales", assetId ?? "all"],
    queryFn: () => unwrap(api.GET("/sales", { params: { query: { asset_id: assetId } } })),
  });
}

export const useCreateSale = (lot_id: number) =>
  useChange((body: Schemas["SaleCreate"]) =>
    unwrap(api.POST("/lots/{lot_id}/sales", { params: { path: { lot_id } }, body })),
  );

export const useDeleteSale = () =>
  useChange((sale_id: number) =>
    unwrap(api.DELETE("/sales/{sale_id}", { params: { path: { sale_id } } })),
  );

export function usePrices(assetId: number) {
  return useQuery({
    queryKey: ["prices", assetId],
    queryFn: () => unwrap(api.GET("/assets/{asset_id}/prices", path(assetId))),
  });
}

export const useLogPrice = (assetId: number) =>
  useChange((body: Schemas["PriceCreate"]) =>
    unwrap(api.POST("/assets/{asset_id}/prices", { ...path(assetId), body })),
  );

export const useDeletePrice = () =>
  useChange((price_id: number) =>
    unwrap(api.DELETE("/prices/{price_id}", { params: { path: { price_id } } })),
  );

export function usePortfolio() {
  return useQuery({ queryKey: ["portfolio"], queryFn: () => unwrap(api.GET("/portfolio")) });
}

export function useSettings() {
  return useQuery({ queryKey: ["settings"], queryFn: () => unwrap(api.GET("/settings")) });
}

export const useUpdateSettings = () =>
  useChange((body: Schemas["SettingsUpdate"]) => unwrap(api.PUT("/settings", { body })));
