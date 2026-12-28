// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { App } from "./App";
import { todayIso } from "./format/date";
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

// Nor does it have matchMedia. Tests get the desktop layout unless they set this.
let narrowScreen = false;
window.matchMedia = () =>
  Object.assign(new EventTarget(), { matches: narrowScreen }) as MediaQueryList;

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
  narrowScreen = false;
  const summary = {
    current_price: "20.000000",
    price_date: "2020-12-13",
    units_left: "70.00000000",
    invested: "1700.00000000000000",
    average_price: "24.28571428571428571428571429",
    current_value: "1400.00000000000000",
    unrealized_gain: "-300.00000000000000",
    unrealized_pct: "-17.64705882352941176470588235",
    realized_gain: "40.00000000000000",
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
      units_left: "15.00000000",
      status: "green",
      unrealized_gain: "150",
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
  db.sales = [
    {
      id: 31,
      lot_id: 11,
      asset_id: 1,
      symbol: "ABC",
      currency: "USD",
      purchased_on: "2020-12-01",
      sold_on: "2020-12-10",
      quantity: "5.00000000",
      price: "18.000000",
      realized_gain: "40.00000000000000",
    },
  ];
  const { invested, unrealized_gain, unrealized_pct, realized_gain, current_value } = summary;
  db.portfolio = [
    {
      currency: "USD",
      invested: "1750.00000000000000", // includes a stock with no price
      unrealized_gain,
      unrealized_pct,
      realized_gain,
      current_value,
      priced_invested: invested,
    },
  ];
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
  expect(within(card).getByText("+$40.00").className).toBe("gain");
  expect(screen.getByText("−17.6% · realized +$40.00")).toBeTruthy();
  const value = screen.getByText("USD · current value").parentElement!;
  expect(within(value).getByText("$1,400.00")).toBeTruthy();
  expect(within(value).getByText("invested $1,700.00")).toBeTruthy();
  expect(await screen.findByText("Minimum margin: 5%")).toBeTruthy();
});

it("shows each lot's gain with the color the API gave it", async () => {
  openApp("/stocks/1");
  expect(await screen.findByRole("heading", { name: "ABC · $20.00" })).toBeTruthy();
  expect(await screen.findByText(/5% margin \(global\)/)).toBeTruthy();
  expect(screen.getByRole("cell", { name: "+$150.00" }).className).toContain("gain");
  expect(screen.getByText("+100.0%").className).toBe("pill green");
  expect(screen.getByText("−33.3%").className).toBe("pill red");
});

it("charts the price against each purchase price, in the color of its status", async () => {
  db.prices.push(
    { id: 22, asset_id: 1, recorded_on: "2020-12-05", price: "25.000000" },
    { id: 23, asset_id: 1, recorded_on: "2020-12-01", price: "10.000000" },
  );
  db.lots.push({ ...db.lots[0]!, id: 13 }); // same price as another lot: no second label
  openApp("/stocks/1");
  const chart = await screen.findByRole("figure", { name: "ABC price chart" });
  expect(within(chart).getByText("$10.00").getAttribute("fill")).toBe("var(--text-success)");
  expect(within(chart).getByText("$30.00").getAttribute("fill")).toBe("var(--text-danger)");
  expect(chart.querySelectorAll(".recharts-reference-line")).toHaveLength(2);
  expect(chart.querySelectorAll(".recharts-reference-dot")).toHaveLength(1);
  expect(within(chart).getByText("Dec 1, 2020")).toBeTruthy();
  expect(within(chart).getByText("Dec 13, 2020")).toBeTruthy();
  expect(within(chart).queryByText("Dec 5, 2020")).toBeNull();
});

it("shows no chart until a price is logged", async () => {
  db.prices = [];
  openApp("/stocks/1");
  expect(await screen.findByText("No prices logged yet.")).toBeTruthy();
  expect(await button("Sell Dec 1, 2020 lot")).toBeTruthy();
  expect(screen.queryByRole("figure")).toBeNull();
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

it("sells from a lot, starting from what's left at the current price", async () => {
  openApp("/stocks/1");
  expect(await screen.findByRole("cell", { name: "15 / 20" })).toBeTruthy();
  expect(screen.getByRole("cell", { name: "50" })).toBeTruthy();
  await user.click(await button("Sell Dec 1, 2020 lot"));
  const quantity = dialog().getByLabelText<HTMLInputElement>("Quantity");
  const price = dialog().getByLabelText<HTMLInputElement>("Sale price (USD)");
  expect([quantity.value, price.value]).toEqual(["15", "20"]);
  expect(dialog().getByLabelText<HTMLInputElement>("Date").value).toBe(todayIso());
  expect(dialog().getByText("+$150.00 (+100.0%)").className).toBe("gain");

  await user.clear(quantity);
  expect(dialog().getByText("—")).toBeTruthy();
  await user.type(quantity, "2.50");
  await user.clear(price);
  await user.type(price, "9");
  expect(dialog().getByText("−$2.50 (−10.0%)").className).toBe("loss");

  await user.click(dialog().getByRole("button", { name: "Confirm sale" }));
  await dialogIsClosed();
  expect(db.sales[0]).toMatchObject({ lot_id: 11, quantity: "2.50", price: "9" });
  expect(db.sales[0]?.sold_on).toBe(todayIso());
  expect(await screen.findByText("2.5 units from the Dec 1, 2020 lot at $9.00")).toBeTruthy();
});

it("keeps the sell form open when the lot doesn't have enough units", async () => {
  openApp("/stocks/1");
  await user.click(await button("Sell Dec 1, 2020 lot"));
  await user.clear(dialog().getByLabelText("Quantity"));
  await user.type(dialog().getByLabelText("Quantity"), "999");
  await user.click(dialog().getByRole("button", { name: "Confirm sale" }));
  expect((await dialog().findByRole("alert")).textContent).toBe("Only 20 units left in this lot");
});

it("lists only this stock's sales on its page", async () => {
  db.sales.push({ ...db.sales[0]!, id: 32, asset_id: 2, symbol: "XYZ", quantity: "7" });
  openApp("/stocks/1");
  expect(await screen.findByText("5 units from the Dec 1, 2020 lot at $18.00")).toBeTruthy();
  expect(screen.queryByText(/^7 units/)).toBeNull();
});

it("lists every stock's sales on the Sales page, and deletes one after confirming", async () => {
  db.sales.push({ ...db.sales[0]!, id: 32, asset_id: 2, symbol: "XYZ", quantity: "7" });
  openApp("/sales");
  expect(await screen.findByRole("link", { name: "XYZ" })).toBeTruthy();
  expect(screen.getAllByRole("cell", { name: "+$40.00" })).toHaveLength(2);

  await user.click(await button("Delete Dec 10, 2020 ABC sale"));
  expect(dialog().getByText("The Dec 1, 2020 lot gets 5 units back.")).toBeTruthy();
  await user.click(dialog().getByRole("button", { name: "Delete" }));
  await dialogIsClosed();
  expect(db.sales.map(({ id }) => id)).toEqual([32]);
  await waitFor(() => expect(screen.queryByRole("link", { name: "ABC" })).toBeNull());
});

it("deletes a lot only after confirming", async () => {
  const askToDelete = async () => {
    await user.click(await screen.findByLabelText("More actions for Dec 1, 2020 lot"));
    // Every lot's menu has this button; the first lot's comes first.
    await user.click(screen.getAllByRole("button", { name: "Delete lot" })[0]!);
  };
  openApp("/stocks/1");
  await screen.findByText(/^5 units/); // the sales have loaded
  await askToDelete();
  expect(dialog().getByText("1 sale")).toBeTruthy();
  await user.click(dialog().getByRole("button", { name: "Cancel" }));
  await dialogIsClosed();
  expect(db.lots).toHaveLength(2);

  await askToDelete();
  await user.click(dialog().getByRole("button", { name: "Delete" }));
  await dialogIsClosed();
  expect(db.lots.map(({ id }) => id)).toEqual([12]);
  expect(screen.queryByText("Dec 1, 2020")).toBeNull();
});

it("shows the lots as cards on a phone, which sell when tapped or swiped", async () => {
  narrowScreen = true;
  openApp("/stocks/1");
  const card = await button("Dec 1, 2020 · 15 / 20 u. +100.0% at $10.00 · +$150.00");
  expect(card.closest("li")?.className).toBe("lot-card green");
  expect(screen.queryByRole("columnheader", { name: "Left" })).toBeNull();

  await user.click(card);
  expect(dialog().getByRole("heading", { name: "Sell Dec 1, 2020 lot" })).toBeTruthy();
  await user.click(dialog().getByRole("button", { name: "Cancel" }));
  await dialogIsClosed();

  await user.click(await button("Sell Dec 2, 2020 lot")); // what the swipe reveals
  expect(dialog().getByRole("heading", { name: "Sell Dec 2, 2020 lot" })).toBeTruthy();
});

it("deletes a lot from its card's menu", async () => {
  narrowScreen = true;
  openApp("/stocks/1");
  await user.click(await screen.findByLabelText("More actions for Dec 1, 2020 lot"));
  await user.click(screen.getAllByRole("button", { name: "Delete lot" })[0]!);
  await user.click(dialog().getByRole("button", { name: "Delete" }));
  await dialogIsClosed();
  expect(db.lots.map(({ id }) => id)).toEqual([12]);
});

it("shows a card without gain or color until a price is logged", async () => {
  narrowScreen = true;
  db.lots = [{ ...db.lots[1]!, status: null, unrealized_gain: null, unrealized_pct: null }];
  openApp("/stocks/1");
  expect(await button("Dec 2, 2020 · 50 u. at $30.00")).toBeTruthy();
});

it("says what else goes when deleting a stock, then returns to the portfolio", async () => {
  // From a fully sold lot, which the API leaves out of the lots it sends.
  db.sales.push({ ...db.sales[0]!, id: 32, lot_id: 13 });
  openApp("/stocks/1");
  await screen.findByRole("heading", { name: "Price history" });
  await screen.findAllByText(/^5 units/); // every list loaded
  await user.click(screen.getByLabelText("More actions"));
  await user.click(await button("Delete stock"));
  expect(dialog().getByText("3 lots")).toBeTruthy();
  expect(dialog().getByText("1 price")).toBeTruthy();
  expect(dialog().getByText("2 sales")).toBeTruthy();

  await user.click(dialog().getByRole("button", { name: "Delete" }));
  expect(await screen.findByText(/No stocks yet/)).toBeTruthy();
  expect(db.assets).toEqual([]);
});

it("tells when the stock doesn't exist", async () => {
  openApp("/stocks/999");
  expect(await screen.findByRole("heading", { name: "Stock not found" })).toBeTruthy();
});
