export const expenseTracker = {
  goalId: "software_developer",
  title: "Expense tracker",
  filename: "expense_tracker.py",
  stages: ["capstone-dev-1", "capstone-dev-2", "capstone-dev-3", "capstone-dev-4"],
  demo: `

if __name__ == "__main__":
    expenses = []
    add_expense(expenses, "food", 100)
    add_expense(expenses, "books", 50)
    add_expense(expenses, "food", 50)
    print(summarize(expenses))
`,
};

export function completedCapstoneStages(passedIds: readonly string[]) {
  const firstPending = expenseTracker.stages.findIndex((id) => !passedIds.includes(id));
  return firstPending === -1 ? expenseTracker.stages.length : firstPending;
}
