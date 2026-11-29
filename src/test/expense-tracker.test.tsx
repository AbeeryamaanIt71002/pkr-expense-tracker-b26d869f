import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { loadExpenses, saveExpenses } from "@/storage.js";
import { Route } from "@/routes/index";

function renderTracker() {
  const Tracker = Route.options.component;
  if (!Tracker) throw new Error("The home page is missing its component.");
  return render(<Tracker />);
}

function openTracker() {
  const tracker = renderTracker();
  fireEvent.change(screen.getByLabelText("Month"), { target: { value: "2025-03" } });
  return tracker;
}

function expectMonthlyTotal(amount: string) {
  const summary = screen.getByRole("region", { name: "Monthly summary" });
  expect(within(summary).getByText(`PKR ${amount}`, { selector: "p" })).toBeInTheDocument();
}

function fillExpense({
  amount = "125",
  category = "Food",
  date = "2025-03-09",
  note = "Lunch",
}: {
  amount?: string;
  category?: string;
  date?: string;
  note?: string;
} = {}) {
  fireEvent.change(screen.getByLabelText("Amount (PKR)"), { target: { value: amount } });
  fireEvent.change(screen.getByLabelText("Category"), { target: { value: category } });
  fireEvent.change(screen.getByLabelText("Date"), { target: { value: date } });
  fireEvent.change(screen.getByLabelText("Note (optional)"), { target: { value: note } });
}

function submitExpense() {
  fireEvent.submit(screen.getByRole("form"));
}

describe("Expense Tracker", () => {
  beforeEach(() => {
    saveExpenses([]);
  });

  afterEach(() => {
    saveExpenses([]);
  });

  it("rejects an amount of zero without saving it", () => {
    openTracker();
    fillExpense({ amount: "0" });
    submitExpense();

    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(loadExpenses()).toHaveLength(0);
  });

  it("offers only the six requested categories", () => {
    openTracker();

    const options = within(screen.getByLabelText("Category"))
      .getAllByRole("option")
      .map((option) => option.textContent);

    expect(options).toEqual(["Food", "Transport", "Education", "Bills", "Shopping", "Other"]);
  });

  it("requires a date before saving", () => {
    openTracker();
    fillExpense({ date: "" });
    submitExpense();

    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(loadExpenses()).toHaveLength(0);
  });

  it("rejects notes longer than 100 characters", () => {
    openTracker();
    fillExpense({ note: "x".repeat(101) });
    submitExpense();

    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(loadExpenses()).toHaveLength(0);
  });

  it("accepts a small positive amount and a 100-character note", () => {
    openTracker();
    fillExpense({ amount: "0.01", note: "x".repeat(100) });
    submitExpense();

    expect(loadExpenses()[0]).toMatchObject({ amount: 0.01, note: "x".repeat(100) });
  });

  it("allows the optional note to be left empty", () => {
    openTracker();
    fillExpense({ note: "" });
    submitExpense();

    expect(loadExpenses()[0]).toMatchObject({ note: "" });
  });

  it("saves an expense and loads it again when the tracker opens", async () => {
    const tracker = openTracker();
    fillExpense();
    submitExpense();

    expect(loadExpenses()).toEqual([
      { id: expect.any(Number), amount: 125, category: "Food", date: "2025-03-09", note: "Lunch" },
    ]);

    tracker.unmount();
    openTracker();
    await waitFor(() => expect(screen.getByText("Lunch")).toBeInTheDocument());
  });

  it("shows later dates first", () => {
    openTracker();
    fillExpense({ date: "2025-03-01", note: "Earlier" });
    submitExpense();
    fillExpense({ date: "2025-03-04", note: "Later" });
    submitExpense();

    const rows = within(screen.getByRole("table")).getAllByRole("row");
    expect(rows[1]).toHaveTextContent("Later");
    expect(rows[2]).toHaveTextContent("Earlier");
  });

  it("assigns each expense a unique numeric ID", () => {
    openTracker();
    fillExpense({ note: "First" });
    submitExpense();
    fillExpense({ note: "Second" });
    submitExpense();

    const ids = loadExpenses().map((expense) => expense.id);
    expect(ids.every((id) => typeof id === "number")).toBe(true);
    expect(new Set(ids).size).toBe(2);
  });

  it("defaults the month selector to the current month", () => {
    renderTracker();
    const currentDate = new Date();
    const currentMonth = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, "0")}`;

    expect(screen.getByLabelText("Month")).toHaveValue(currentMonth);
  });

  it("sums category totals and shows only expenses from the selected month", () => {
    openTracker();
    fillExpense({ amount: "125", category: "Food", note: "March food" });
    submitExpense();
    fillExpense({ amount: "250", category: "Transport", date: "2025-03-20", note: "March bus" });
    submitExpense();
    fillExpense({ amount: "400", category: "Education", date: "2025-04-04", note: "April book" });
    submitExpense();

    const summary = screen.getByRole("region", { name: "Monthly summary" });
    const categoryList = within(summary).getByRole("list", { name: "Category totals" });
    expectMonthlyTotal("375.00");
    expect(within(categoryList).getByText("PKR 125.00")).toBeInTheDocument();
    expect(within(categoryList).getByText("PKR 250.00")).toBeInTheDocument();
    expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(3);
    expect(screen.queryByText("April book")).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Month"), { target: { value: "2025-04" } });
    expectMonthlyTotal("400.00");
    expect(screen.getByText("April book")).toBeInTheDocument();
    expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(2);

    fireEvent.change(screen.getByLabelText("Month"), { target: { value: "2025-05" } });
    expectMonthlyTotal("0.00");
    expect(
      screen.queryByRole("img", { name: "Spending by category chart" }),
    ).not.toBeInTheDocument();
    expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(2);
  });

  it("updates the selected month's summary after add, edit, and confirmed delete", () => {
    openTracker();
    fillExpense({ amount: "125" });
    submitExpense();
    expectMonthlyTotal("125.00");

    const row = within(screen.getByRole("table")).getByRole("row", { name: /Lunch/ });
    fireEvent.click(within(row).getByRole("button", { name: "Edit" }));
    fillExpense({ amount: "350" });
    submitExpense();
    expectMonthlyTotal("350.00");

    const updatedRow = within(screen.getByRole("table")).getByRole("row", { name: /Lunch/ });
    fireEvent.click(within(updatedRow).getByRole("button", { name: "Delete" }));
    fireEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", { name: "Delete" }),
    );

    expectMonthlyTotal("0.00");
    expect(
      screen.queryByRole("img", { name: "Spending by category chart" }),
    ).not.toBeInTheDocument();
  });

  it("prefills and saves edited expense values without changing its ID", () => {
    openTracker();
    fillExpense();
    submitExpense();
    const original = loadExpenses()[0];
    if (!original) throw new Error("The test expense was not saved.");

    const row = within(screen.getByRole("table")).getByRole("row", { name: /Lunch/ });
    fireEvent.click(within(row).getByRole("button", { name: "Edit" }));

    expect(screen.getByLabelText("Amount (PKR)")).toHaveValue(125);
    expect(screen.getByLabelText("Category")).toHaveValue("Food");
    expect(screen.getByLabelText("Date")).toHaveValue("2025-03-09");
    expect(screen.getByLabelText("Note (optional)")).toHaveValue("Lunch");

    fillExpense({ amount: "350", category: "Bills", date: "2025-03-10", note: "Updated note" });
    submitExpense();

    expect(loadExpenses()).toEqual([
      {
        id: original.id,
        amount: 350,
        category: "Bills",
        date: "2025-03-10",
        note: "Updated note",
      },
    ]);
  });

  it("cancels editing without changing the saved expense", () => {
    openTracker();
    fillExpense();
    submitExpense();
    const original = loadExpenses()[0];
    if (!original) throw new Error("The test expense was not saved.");

    const row = within(screen.getByRole("table")).getByRole("row", { name: /Lunch/ });
    fireEvent.click(within(row).getByRole("button", { name: "Edit" }));
    fillExpense({ amount: "400", note: "Not saved" });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(loadExpenses()).toEqual([original]);
    expect(screen.getByLabelText("Amount (PKR)")).toHaveValue(null);
  });

  it("keeps the original expense when edit validation fails", () => {
    openTracker();
    fillExpense();
    submitExpense();
    const original = loadExpenses()[0];
    if (!original) throw new Error("The test expense was not saved.");

    const row = within(screen.getByRole("table")).getByRole("row", { name: /Lunch/ });
    fireEvent.click(within(row).getByRole("button", { name: "Edit" }));
    fillExpense({ amount: "0" });
    submitExpense();

    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(loadExpenses()).toEqual([original]);
  });

  it("deletes only after confirmation and preserves the expense on cancel", () => {
    openTracker();
    fillExpense();
    submitExpense();

    const row = within(screen.getByRole("table")).getByRole("row", { name: /Lunch/ });
    fireEvent.click(within(row).getByRole("button", { name: "Delete" }));
    const dialog = screen.getByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));

    expect(loadExpenses()).toHaveLength(1);

    fireEvent.click(within(row).getByRole("button", { name: "Delete" }));
    fireEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", { name: "Delete" }),
    );

    expect(loadExpenses()).toHaveLength(0);
    expect(screen.queryByText("Lunch")).not.toBeInTheDocument();
  });
});
