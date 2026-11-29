import { useEffect, useMemo, useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Plus, WalletCards } from "lucide-react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { loadExpenses, saveExpenses } from "@/storage.js";
import { CartesianGrid, Cell, Dot, Line, LineChart, Pie, PieChart, XAxis, YAxis } from "recharts";

const categories = ["Food", "Transport", "Education", "Bills", "Shopping", "Other"] as const;

// Income has its own categories; expense categories stay the same.
const incomeCategories = ["Salary", "Pocket Money", "Gift", "Other Income"] as const;

type Category = (typeof categories)[number];
type RecordType = "expense" | "income";

type Expense = {
  id: number;
  type: RecordType;
  amount: number;
  category: string;
  date: string;
  note: string;
};

type CategoryTotal = {
  category: Category;
  amount: number;
  fill: string;
  markerClass: string;
  isHighest: boolean;
};

type DailyTotal = {
  day: number;
  amount: number;
};

const categoryColors: Record<Category, { fill: string; markerClass: string }> = {
  Food: { fill: "var(--chart-1)", markerClass: "bg-chart-1" },
  Transport: { fill: "var(--chart-2)", markerClass: "bg-chart-2" },
  Education: { fill: "var(--chart-3)", markerClass: "bg-chart-3" },
  Bills: { fill: "var(--chart-4)", markerClass: "bg-chart-4" },
  Shopping: { fill: "var(--chart-5)", markerClass: "bg-chart-5" },
  Other: { fill: "var(--chart-6)", markerClass: "bg-chart-6" },
};

const chartConfig = { amount: { label: "Amount", color: "var(--chart-1)" } };

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Expense Tracker | PKR spending" },
      {
        name: "description",
        content: "Keep a simple record of expenses in PKR.",
      },
      { property: "og:title", content: "Expense Tracker | PKR spending" },
      {
        property: "og:description",
        content: "Keep a simple record of expenses in PKR.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

function Index() {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [selectedMonth, setSelectedMonth] = useState("");
  const [isLoaded, setIsLoaded] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [expenseToDelete, setExpenseToDelete] = useState<Expense | null>(null);

  useEffect(() => {
    // Old records saved without a type are treated as expenses.
    setExpenses(
      loadExpenses().map((record) => ({ ...record, type: record.type === "income" ? "income" : "expense" })),
    );
    setSelectedMonth(getCurrentMonth());
    setIsLoaded(true);
  }, []);

  useEffect(() => {
    if (isLoaded) saveExpenses(expenses);
  }, [expenses, isLoaded]);

  // All records (income and expense) in the selected month, for the table.
  const monthlyRecords = useMemo(
    () => expenses.filter((expense) => expense.date.slice(0, 7) === selectedMonth),
    [expenses, selectedMonth],
  );

  // Charts and category totals use expenses only.
  const monthlyExpenses = useMemo(
    () => monthlyRecords.filter((record) => record.type === "expense"),
    [monthlyRecords],
  );

  const newestFirst = useMemo(
    () => [...monthlyRecords].sort((first, second) => second.date.localeCompare(first.date)),
    [monthlyRecords],
  );

  const totalThisMonth = monthlyExpenses.reduce((total, expense) => total + expense.amount, 0);
  const totalIncome = monthlyRecords
    .filter((record) => record.type === "income")
    .reduce((total, record) => total + record.amount, 0);

  const categoryTotals = useMemo(() => {
    const totals = categories.map((category) => ({
      category,
      amount: monthlyExpenses.reduce(
        (total, expense) => (expense.category === category ? total + expense.amount : total),
        0,
      ),
    }));
    const highestTotal = Math.max(0, ...totals.map((entry) => entry.amount));

    return totals.map((entry): CategoryTotal => {
      const isHighest = monthlyExpenses.length > 0 && entry.amount === highestTotal;
      const color = categoryColors[entry.category];

      return {
        ...entry,
        fill: isHighest ? "var(--chart-highlight)" : color.fill,
        markerClass: isHighest ? "bg-chart-highlight" : color.markerClass,
        isHighest,
      };
    });
  }, [monthlyExpenses]);

  const dailyTotals = useMemo(() => {
    const totalsByDay = new Map<number, number>();
    monthlyExpenses.forEach((expense) => {
      // Split "YYYY-MM-DD" instead of using new Date() to avoid timezone shifts.
      const day = Number(expense.date.split("-")[2]);
      totalsByDay.set(day, (totalsByDay.get(day) ?? 0) + expense.amount);
    });

    return Array.from({ length: getDaysInMonth(selectedMonth) }, (_, index) => ({
      day: index + 1,
      amount: totalsByDay.get(index + 1) ?? 0,
    }));
  }, [monthlyExpenses, selectedMonth]);

  const highestDailyAmount = Math.max(0, ...dailyTotals.map((entry) => entry.amount));
  const highestDays = dailyTotals
    .filter((entry) => highestDailyAmount > 0 && entry.amount === highestDailyAmount)
    .map((entry) => entry.day);
  const hasMonthlyExpenses = monthlyExpenses.length > 0;

  function addExpense(expense: Omit<Expense, "id">) {
    setExpenses((currentExpenses) => {
      const id =
        currentExpenses.reduce((highestId, current) => Math.max(highestId, current.id), 0) + 1;
      return [...currentExpenses, { ...expense, id }];
    });
  }

  function updateExpense(expense: Expense) {
    setExpenses((currentExpenses) =>
      currentExpenses.map((current) => (current.id === expense.id ? expense : current)),
    );
    setEditingExpense(null);
  }

  function deleteExpense(expenseId: number) {
    setExpenses((currentExpenses) => currentExpenses.filter((expense) => expense.id !== expenseId));
    if (editingExpense?.id === expenseId) setEditingExpense(null);
    setExpenseToDelete(null);
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="bg-primary text-primary-foreground">
        <div className="mx-auto flex min-h-20 max-w-7xl items-center gap-3 px-5 sm:px-8">
          <div className="flex size-10 items-center justify-center rounded-md bg-primary-foreground/10">
            <WalletCards aria-hidden="true" className="size-5" />
          </div>
          <h1 className="text-xl font-semibold">Expense Tracker</h1>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-5 py-8 sm:px-8 lg:grid-cols-[minmax(280px,0.82fr)_minmax(0,1.8fr)] lg:gap-8 lg:py-10">
        <section aria-labelledby="add-expense-heading" className="min-w-0">
          <div className="rounded-md border border-border bg-card p-5 sm:p-6">
            <h2 id="add-expense-heading" className="text-lg font-semibold">
              {editingExpense ? "Edit expense" : "Add expense"}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">Enter the details below.</p>
            <AddExpenseForm
              key={editingExpense?.id ?? "new"}
              editingExpense={editingExpense}
              onAdd={addExpense}
              onCancelEdit={() => setEditingExpense(null)}
              onUpdate={updateExpense}
            />
          </div>
        </section>

        <section aria-label="Monthly expenses" className="min-w-0 space-y-6">
          <MonthlySummary
            categoryTotals={categoryTotals}
            hasExpenses={hasMonthlyExpenses}
            month={selectedMonth}
            onMonthChange={setSelectedMonth}
            total={totalThisMonth}
            totalIncome={totalIncome}
          />
          {hasMonthlyExpenses && (
            <DailySpendingChart data={dailyTotals} highestDays={highestDays} />
          )}
          <div className="rounded-md border border-border bg-card">
            <div className="border-b border-border px-5 py-5 sm:px-6">
              <h2 id="expense-list-heading" className="text-lg font-semibold">
                Expenses
              </h2>
            </div>
            <ExpenseTable
              expenses={newestFirst}
              onDelete={setExpenseToDelete}
              onEdit={setEditingExpense}
            />
          </div>
        </section>
      </main>

      <AlertDialog
        open={expenseToDelete !== null}
        onOpenChange={(open) => {
          if (!open) setExpenseToDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this expense?</AlertDialogTitle>
            <AlertDialogDescription>This cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (expenseToDelete) deleteExpense(expenseToDelete.id);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function MonthlySummary({
  categoryTotals,
  hasExpenses,
  month,
  onMonthChange,
  total,
  totalIncome,
}: {
  categoryTotals: CategoryTotal[];
  hasExpenses: boolean;
  month: string;
  onMonthChange: (month: string) => void;
  total: number;
  totalIncome: number;
}) {
  return (
    <section
      aria-labelledby="monthly-summary-heading"
      className="rounded-md border border-border bg-card"
    >
      <div className="flex flex-col gap-3 border-b border-border px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <h2 id="monthly-summary-heading" className="text-lg font-semibold">
          Monthly summary
        </h2>
        <div className="w-full sm:w-auto">
          <label className="mb-1.5 block text-sm font-medium" htmlFor="selected-month">
            Month
          </label>
          <input
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-ring sm:w-48"
            id="selected-month"
            onChange={(event) => onMonthChange(event.currentTarget.value)}
            type="month"
            value={month}
          />
        </div>
      </div>

      <div className="grid gap-6 p-5 sm:p-6 md:grid-cols-2">
        <div className="min-w-0">
          <dl className="grid grid-cols-3 gap-3">
            <div className="min-w-0">
              <dt className="text-sm text-muted-foreground">Total Income</dt>
              <dd className="mt-1 text-lg font-semibold tabular-nums text-green-600">
                PKR {formatAmount(totalIncome)}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-sm text-muted-foreground">Total Expenses</dt>
              <dd className="mt-1 text-lg font-semibold tabular-nums">PKR {formatAmount(total)}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-sm text-muted-foreground">Balance</dt>
              <dd className="mt-1 text-lg font-semibold tabular-nums">
                PKR {formatAmount(totalIncome - total)}
              </dd>
            </div>
          </dl>

          <div className="mt-6 border-t border-border pt-5">
            <h3 className="text-sm font-semibold">Spending per category</h3>
            <ul aria-label="Category totals" className="mt-3 space-y-3">
              {categoryTotals.map((entry) => (
                <li
                  className="flex items-center justify-between gap-3 text-sm"
                  key={entry.category}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      aria-hidden="true"
                      className={`size-2 shrink-0 rounded-full ${entry.markerClass}`}
                    />
                    <span className={entry.isHighest ? "font-medium text-chart-highlight" : ""}>
                      {entry.category}
                    </span>
                  </span>
                  <span className="whitespace-nowrap tabular-nums text-muted-foreground">
                    PKR {formatAmount(entry.amount)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="min-w-0 border-t border-border pt-5 md:border-l md:border-t-0 md:pl-6 md:pt-0">
          {hasExpenses ? (
            <CategoryPieChart data={categoryTotals} />
          ) : (
            <div className="flex min-h-[260px] items-center justify-center text-sm text-muted-foreground">
              No data to display
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function CategoryPieChart({ data }: { data: CategoryTotal[] }) {
  return (
    <div className="min-w-0">
      <h3 className="text-sm font-semibold">Spending by category</h3>
      <ChartContainer
        aria-label="Spending by category chart"
        className="mx-auto aspect-auto h-[210px] w-full max-w-[320px]"
        config={chartConfig}
        role="img"
      >
        <PieChart>
          <Pie
            data={data}
            dataKey="amount"
            isAnimationActive={false}
            nameKey="category"
            outerRadius={82}
          >
            {data.map((entry) => (
              <Cell fill={entry.fill} key={entry.category} stroke="var(--card)" strokeWidth={2} />
            ))}
          </Pie>
          <ChartTooltip
            content={
              <ChartTooltipContent
                formatter={(value, name) => (
                  <>
                    <span>{name}</span>
                    <span className="font-medium tabular-nums text-foreground">
                      PKR {formatAmount(Number(value))}
                    </span>
                  </>
                )}
                hideLabel
              />
            }
          />
        </PieChart>
      </ChartContainer>
      <ul
        aria-label="Category legend"
        className="mx-auto flex max-w-[340px] flex-wrap justify-center gap-x-4 gap-y-2 px-2 text-xs"
      >
        {data.map((entry) => (
          <li className="flex items-center gap-1.5" key={entry.category}>
            <span aria-hidden="true" className={`size-2 rounded-full ${entry.markerClass}`} />
            <span>{entry.category}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function DailySpendingChart({ data, highestDays }: { data: DailyTotal[]; highestDays: number[] }) {
  return (
    <section
      aria-labelledby="daily-spending-heading"
      className="rounded-md border border-border bg-card p-5 sm:p-6"
    >
      <h2 id="daily-spending-heading" className="text-base font-semibold">
        Spending per day (PKR)
      </h2>
      <ChartContainer
        aria-label="Daily spending chart"
        className="mt-4 aspect-auto h-[260px] w-full"
        config={chartConfig}
        role="img"
      >
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}>
          <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
          <XAxis
            allowDecimals={false}
            axisLine={false}
            dataKey="day"
            domain={[1, data.length]}
            interval={0}
            tick={{ fontSize: 10 }}
            tickLine={false}
            ticks={data.map((entry) => entry.day)}
            tickMargin={8}
            type="number"
          />
          <YAxis
            axisLine={false}
            domain={[0, "auto"]}
            tickFormatter={(value) => formatAmount(Number(value))}
            tickLine={false}
            tickMargin={6}
            width={74}
          />
          <ChartTooltip
            content={
              <ChartTooltipContent
                formatter={(value, _name, item) => (
                  <span className="tabular-nums text-foreground">
                    Day {(item.payload as DailyTotal).day}:{" "}
                    <span className="font-medium">PKR {formatAmount(Number(value))}</span>
                  </span>
                )}
                hideLabel
              />
            }
            cursor={{ stroke: "var(--border)", strokeDasharray: "3 3" }}
          />
          <Line
            dataKey="amount"
            dot={(props) => {
              const point = props.payload as DailyTotal | undefined;
              const isHighest = point !== undefined && highestDays.includes(point.day);

              return (
                <Dot
                  {...props}
                  fill={isHighest ? "#f87171" : "#3b82f6"}
                  r={4}
                  stroke="var(--card)"
                  strokeWidth={2}
                />
              );
            }}
            isAnimationActive={false}
            stroke="#3b82f6"
            strokeWidth={2}
            type="monotone"
          />
        </LineChart>
      </ChartContainer>
    </section>
  );
}

function AddExpenseForm({
  editingExpense,
  onAdd,
  onCancelEdit,
  onUpdate,
}: {
  editingExpense: Expense | null;
  onAdd: (expense: Omit<Expense, "id">) => void;
  onCancelEdit: () => void;
  onUpdate: (expense: Expense) => void;
}) {
  const [error, setError] = useState("");
  // Type decides which category list is shown.
  const [recordType, setRecordType] = useState<RecordType>(editingExpense?.type ?? "expense");
  const categoryOptions: readonly string[] = recordType === "income" ? incomeCategories : categories;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const amountValue = Number(values.get("amount"));
    const categoryValue = values.get("category");
    const dateValue = values.get("date");
    const noteValue = values.get("note");

    // Amount must be more than 0 and at most 1,000,000 PKR.
    if (!Number.isFinite(amountValue) || amountValue <= 0 || amountValue > 1_000_000) {
      setError("Amount must be between 1 and 1,000,000 PKR");
      return;
    }

    if (typeof categoryValue !== "string" || !categoryOptions.includes(categoryValue)) {
      setError("Choose a category from the list.");
      return;
    }

    if (typeof dateValue !== "string" || dateValue === "") {
      setError("Choose a date.");
      return;
    }

    if (typeof noteValue !== "string" || noteValue.length > 100) {
      setError("Keep the note to 100 characters or fewer.");
      return;
    }

    const updatedValues = {
      type: recordType,
      amount: amountValue,
      category: categoryValue,
      date: dateValue,
      note: noteValue,
    };

    if (editingExpense) onUpdate({ ...editingExpense, ...updatedValues });
    else onAdd(updatedValues);
    setError("");
    form.reset();
    setRecordType("expense");
  }

  return (
    <>
      <form
        aria-label={editingExpense ? "Edit expense" : "Add expense"}
        className="mt-6 space-y-5"
        noValidate
        onSubmit={handleSubmit}
      >
        <div className="space-y-2">
          <label className="block text-sm font-medium" htmlFor="type">
            Type
          </label>
          <select
            className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-ring"
            id="type"
            name="type"
            onChange={(event) => setRecordType(event.currentTarget.value as RecordType)}
            value={recordType}
          >
            <option value="expense">Expense</option>
            <option value="income">Income</option>
          </select>
        </div>

        <div className="space-y-2">
          <label className="block text-sm font-medium" htmlFor="amount">
            Amount (PKR)
          </label>
          <input
            autoComplete="off"
            className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-ring"
            id="amount"
            min="0.01"
            name="amount"
            defaultValue={editingExpense?.amount ?? ""}
            required
            step="any"
            type="number"
          />
        </div>

        <div className="space-y-2">
          <label className="block text-sm font-medium" htmlFor="category">
            Category
          </label>
          <select
            className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-ring"
            defaultValue={editingExpense?.category ?? categoryOptions[0]}
            id="category"
            key={recordType}
            name="category"
            required
          >
            {categoryOptions.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-2">
          <label className="block text-sm font-medium" htmlFor="date">
            Date
          </label>
          <input
            className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-ring"
            id="date"
            name="date"
            defaultValue={editingExpense?.date ?? ""}
            required
            type="date"
          />
        </div>

        <div className="space-y-2">
          <label className="block text-sm font-medium" htmlFor="note">
            Note <span className="font-normal text-muted-foreground">(optional)</span>
          </label>
          <input
            className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-ring"
            id="note"
            maxLength={100}
            name="note"
            defaultValue={editingExpense?.note ?? ""}
            type="text"
          />
        </div>

        {editingExpense ? (
          <div className="flex gap-2">
            <Button className="flex-1" type="submit">
              Update
            </Button>
            <Button onClick={onCancelEdit} type="button" variant="outline">
              Cancel
            </Button>
          </div>
        ) : (
          <Button className="w-full" type="submit">
            <Plus aria-hidden="true" className="size-4" />
            Add expense
          </Button>
        )}
      </form>
      {error && (
        <p
          className="mt-4 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          role="alert"
        >
          {error}
        </p>
      )}
    </>
  );
}

function ExpenseTable({
  expenses,
  onDelete,
  onEdit,
}: {
  expenses: Expense[];
  onDelete: (expense: Expense) => void;
  onEdit: (expense: Expense) => void;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[700px] border-collapse text-left text-sm" role="table">
        <thead>
          <tr className="bg-muted/50 text-muted-foreground">
            <th className="px-5 py-3.5 font-medium sm:px-6" scope="col">
              Date
            </th>
            <th className="px-4 py-3.5 font-medium" scope="col">
              Type
            </th>
            <th className="px-4 py-3.5 font-medium" scope="col">
              Category
            </th>
            <th className="px-4 py-3.5 font-medium" scope="col">
              Note
            </th>
            <th className="px-5 py-3.5 text-right font-medium sm:px-6" scope="col">
              Amount
            </th>
            <th className="px-5 py-3.5 text-right font-medium sm:px-6" scope="col">
              Actions
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {expenses.length === 0 ? (
            <tr>
              <td className="px-5 py-12 text-center text-muted-foreground sm:px-6" colSpan={6}>
                No expenses yet
              </td>
            </tr>
          ) : (
            expenses.map((expense) => (
              <tr className="text-foreground" key={expense.id}>
                <td className="whitespace-nowrap px-5 py-4 sm:px-6">{formatDate(expense.date)}</td>
                <td className="px-4 py-4">{expense.type === "income" ? "Income" : "Expense"}</td>
                <td className="px-4 py-4">{expense.category}</td>
                <td className="max-w-56 truncate px-4 py-4 text-muted-foreground">
                  {expense.note || "—"}
                </td>
                <td
                  className={`whitespace-nowrap px-5 py-4 text-right font-medium tabular-nums sm:px-6 ${
                    expense.type === "income" ? "text-green-600" : ""
                  }`}
                >
                  PKR {formatAmount(expense.amount)}
                </td>
                <td className="px-4 py-4 sm:px-6">
                  <div className="flex justify-end gap-2">
                    <Button
                      onClick={() => onEdit(expense)}
                      size="sm"
                      type="button"
                      variant="outline"
                    >
                      Edit
                    </Button>
                    <Button
                      onClick={() => onDelete(expense)}
                      size="sm"
                      type="button"
                      variant="outline"
                    >
                      Delete
                    </Button>
                  </div>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

// Thousands separators, e.g. 12,500 (decimals only when present).
function formatAmount(amount: number) {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(amount);
}

// Number of days in a "YYYY-MM" month, parsed by splitting the string.
function getDaysInMonth(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  if (!year || !monthNumber) return 31;
  return new Date(year, monthNumber, 0).getDate();
}

function getCurrentMonth() {
  const currentDate = new Date();
  const month = String(currentDate.getMonth() + 1).padStart(2, "0");
  return `${currentDate.getFullYear()}-${month}`;
}

function formatDate(date: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(`${date}T12:00:00`));
}
