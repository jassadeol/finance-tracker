import { useEffect, useState } from "react";
import api from "@/lib/api";

const FALLBACK = {
  Income: ["Salary", "Other Income"],
  Spending: ["Coffee", "Gas", "Groceries", "Dining", "Shopping", "Entertainment", "Subscriptions", "Other"],
  Expenses: ["Rent", "Utilities", "Insurance", "Phone", "Transport"],
  Savings: ["Transfer to Savings"],
  Investment: ["Transfer to Investment"],
  Debt: ["Loan Payment", "Credit Card Payment"],
};

export function useCategories() {
  const [categories, setCategories] = useState(FALLBACK);
  const reload = () =>
    api.get("/categories").then((r) => setCategories(r.data && Object.keys(r.data).length ? r.data : FALLBACK)).catch(() => {});
  useEffect(() => { reload(); }, []);
  return { categories, reload };
}
