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

// ABC with a $20 price: what the API would send. The fake serves it as seeded.
beforeEach(() => {
  const summary = {
    current_price: "20.000000",
    price_date: "2020-12-13",
    units_left: "70.00000000",
    invested: "1700.00000000000000",
    average_price: "24.28571428571428571428571429",
    current_value: "1400.00000000000000",
    unrealized_gain: "-300.00000000000000",
    unrealized_pct: "-17.64705882352941176470588235",
    realized_gain: "0",
    green_count: 1,
    open_lot_count: 2,
    unit_shares_pct: { green: "28.57142857", amber: "0", red: "71.42857143" },
  };
  db.assets = [
    { id: 1, symbol: "ABC", name: "ABC Corp", exchange: "NYSE", currency: "USD", summary },
  ];
  const lot = { asset_id: 1, quantity: "20.00000000", price: "10.000000" };
  db.lots = [
    {
      ...lot,
      id: 11,
      purchased_on: "2020-12-01",
      units_left: "20.00000000",
      status: "green",
      unrealized_gain: "200",
      unrealized_pct: "100",
    },
    {
      ...lot,
      id: 12,
      purchased_on: "2020-12-02",
      quantity: "50.00000000",
      price: "30.000000",
      units_left: "50.00000000",
      status: "red",
      unrealized_gain: "-500",
      unrealized_pct: "-33.33",
    },
  ];
  db.prices = [{ id: 21, asset_id: 1, recorded_on: "2020-12-13", price: "20.000000" }];
  const { invested, unrealized_gain, unrealized_pct, realized_gain } = summary;
  db.portfolio = [{ currency: "USD", invested, unrealized_gain, unrealized_pct, realized_gain }];
  db.settings = { margin_pct: "5.00" };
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
  const card = screen.getByRole("link", { name: /^XYZ BCS · CLP/ });
  expect(within(card).getByText("No price logged yet")).toBeTruthy();
});

it("shows each stock's figures, the totals per currency and the margin", async () => {
  openApp("/");
  const card = await screen.findByRole("link", { name: /^ABC/ });
  for (const text of ["1 of 2 green", "$20.00", "Updated Dec 13, 2020", "$24.29", "$1,400.00"]) {
    expect(within(card).getByText(text)).toBeTruthy();
  }
  expect(within(card).getByText("−$300.00").className).toBe("loss");
  expect(screen.getByText("USD · unrealized")).toBeTruthy();
  expect(screen.getByText("−17.6%")).toBeTruthy();
  expect(await screen.findByText("Minimum margin: 5%")).toBeTruthy();
});

it("shows each lot's gain with the color the API gave it", async () => {
  openApp("/stocks/1");
  expect(await screen.findByRole("heading", { name: "ABC · $20.00" })).toBeTruthy();
  expect(await screen.findByText(/5% margin \(global\)/)).toBeTruthy();
  expect(screen.getByRole("cell", { name: "+$200.00" }).className).toContain("gain");
  expect(screen.getByText("+100.0%").className).toBe("pill green");
  expect(screen.getByText("−33.3%").className).toBe("pill red");
});

it("logs a price, sending it exactly as typed", async () => {
  openApp("/stocks/1");
  await user.click(await button("Log price"));
  await user.type(dialog().getByLabelText("Price (USD)"), "21.50");
  await user.clear(dialog().getByLabelText("Date"));
  await user.type(dialog().getByLabelText("Date"), "2020-12-14");
  await user.click(dialog().getByRole("button", { name: "Log price" }));
  await dialogIsClosed();
  expect(db.prices[0]).toMatchObject({ price: "21.50", recorded_on: "2020-12-14" });
  expect(await screen.findByRole("cell", { name: "$21.50" })).toBeTruthy();
});

it("deletes a price only after confirming", async () => {
  openApp("/stocks/1");
  await user.click(await button("Delete Dec 13, 2020 price"));
  await user.click(dialog().getByRole("button", { name: "Delete" }));
  await dialogIsClosed();
  expect(db.prices).toEqual([]);
  expect(await screen.findByText("No prices logged yet.")).toBeTruthy();
});

it("saves the margin as typed", async () => {
  openApp("/settings");
  const input = await screen.findByLabelText("Minimum margin (%)");
  expect((input as HTMLInputElement).value).toBe("5");
  await user.clear(input);
  await user.type(input, "150");
  await user.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByText("Saved")).toBeTruthy();
  expect(db.settings).toEqual({ margin_pct: "150" });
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
  await screen.findByRole("heading", { name: "Price history" }); // both lists loaded
  await user.click(screen.getByLabelText("More actions"));
  await user.click(await button("Delete stock"));
  expect(dialog().getByText("2 lots")).toBeTruthy();
  expect(dialog().getByText("1 price")).toBeTruthy();

  await user.click(dialog().getByRole("button", { name: "Delete" }));
  expect(await screen.findByText(/No stocks yet/)).toBeTruthy();
  expect(db.assets).toEqual([]);
});

it("tells when the stock doesn't exist", async () => {
  openApp("/stocks/999");
  expect(await screen.findByRole("heading", { name: "Stock not found" })).toBeTruthy();
});
