const STORAGE_KEY = "expense-tracker-expenses";

export function loadExpenses() {
  const savedExpenses = window.localStorage.getItem(STORAGE_KEY);
  if (!savedExpenses) return [];

  try {
    const expenses = JSON.parse(savedExpenses);
    return Array.isArray(expenses) ? expenses : [];
  } catch {
    return [];
  }
}

export function saveExpenses(list) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
}
