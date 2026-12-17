// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { App } from "./App";
import { db } from "./test/fakeApi";

vi.mock("./api/client", async () => ({ api: (await import("./test/fakeApi")).api }));

// jsdom has <dialog> but not its methods.
HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};
HTMLDialogElement.prototype.close = function () {
  this.open = false;
  this.dispatchEvent(new Event("close"));
};

const user = userEvent.setup();
const button = (name: string) => screen.findByRole("button", { name });
const dialog = () => within(screen.getByRole("dialog"));
const dialogIsClosed = () => waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

function openApp(path: string) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  const lot = { asset_id: 1, quantity: "20.00000000", price: "10.000000" };
  db.assets = [{ id: 1, symbol: "ABC", name: "ABC Corp", exchange: "NYSE", currency: "USD" }];
  db.lots = [
    { ...lot, id: 11, purchased_on: "2020-12-01" },
    { ...lot, id: 12, purchased_on: "2020-12-02", quantity: "50.00000000", price: "30.000000" },
  ];
});
afterEach(cleanup);

async function fillNewStock(symbol: string) {
  await user.click(await button("+ New stock"));
  await user.type(dialog().getByLabelText("Symbol"), symbol);
  await user.type(dialog().getByLabelText("Name"), "Some company");
  await user.selectOptions(dialog().getByLabelText("Exchange"), "BCS");
  await user.selectOptions(dialog().getByLabelText("Currency"), "CLP");
  await user.click(dialog().getByRole("button", { name: "Add stock" }));
}

it("adds a stock and shows its card", async () => {
  openApp("/");
  await fillNewStock("XYZ");
  await dialogIsClosed();
  expect(screen.getByRole("link", { name: "XYZ BCS · CLP" })).toBeTruthy();
});

it("keeps the form open with the API's message when the stock already exists", async () => {
  openApp("/");
  await fillNewStock("ABC");
  expect((await dialog().findByRole("alert")).textContent).toBe("ABC already exists on BCS");
});

it("adds a purchase, sending the decimals exactly as typed", async () => {
  openApp("/stocks/1");
  await user.click(await button("+ Buy"));
  await user.type(dialog().getByLabelText("Quantity"), "0");
  await user.type(dialog().getByLabelText("Price (USD)"), "19.50");
  await user.click(dialog().getByRole("button", { name: "Add purchase" }));
  const error = await dialog().findByRole("alert");
  expect(error.textContent).toBe("quantity: Input should be greater than 0");

  await user.type(dialog().getByLabelText("Quantity"), ".30");
  await user.click(dialog().getByRole("button", { name: "Add purchase" }));
  await dialogIsClosed();
  expect(db.lots.at(-1)).toMatchObject({ quantity: "0.30", price: "19.50" });
  expect(screen.getByRole("cell", { name: "$19.50" })).toBeTruthy();
});

it("deletes a lot only after confirming", async () => {
  openApp("/stocks/1");
  await user.click(await button("Delete Dec 1, 2020 lot"));
  await user.click(dialog().getByRole("button", { name: "Cancel" }));
  await dialogIsClosed();
  expect(db.lots).toHaveLength(2);

  await user.click(await button("Delete Dec 1, 2020 lot"));
  await user.click(dialog().getByRole("button", { name: "Delete" }));
  await dialogIsClosed();
  expect(db.lots.map(({ id }) => id)).toEqual([12]);
  expect(screen.queryByText("Dec 1, 2020")).toBeNull();
});

it("says what else goes when deleting a stock, then returns to the portfolio", async () => {
  openApp("/stocks/1");
  await screen.findByRole("table");
  await user.click(screen.getByLabelText("More actions"));
  await user.click(await button("Delete stock"));
  expect(dialog().getByText("2 lots")).toBeTruthy();

  await user.click(dialog().getByRole("button", { name: "Delete" }));
  expect(await screen.findByText(/No stocks yet/)).toBeTruthy();
  expect(db.assets).toEqual([]);
});

it("tells when the stock doesn't exist", async () => {
  openApp("/stocks/999");
  expect(await screen.findByRole("heading", { name: "Stock not found" })).toBeTruthy();
});
