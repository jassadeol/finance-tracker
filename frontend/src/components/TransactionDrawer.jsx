import { useEffect, useState } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sparkles, Trash2 } from "lucide-react";
import api, { fmtFull } from "@/lib/api";
import { toast } from "sonner";

export const CATEGORY_MAP = {
  Income: ["Salary", "Other Income"],
  Spending: ["Coffee", "Gas", "Groceries", "Dining", "Shopping", "Entertainment", "Subscriptions", "Other"],
  Expenses: ["Rent", "Utilities", "Insurance", "Phone", "Transport"],
  Savings: ["Transfer to Savings"],
  Investment: ["Transfer to Investment"],
  Debt: ["Loan Payment", "Credit Card Payment"],
};

export default function TransactionDrawer({ drill, onClose, onChanged }) {
  const [txns, setTxns] = useState([]);
  const open = !!drill;

  const load = () => {
    if (!drill) return;
    api.get(`/transactions?category=${encodeURIComponent(drill.category)}&subcategory=${encodeURIComponent(drill.subcategory)}`)
      .then((r) => setTxns(r.data)).catch(() => {});
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [drill]);

  const recategorize = async (t, value) => {
    const [category, subcategory] = value.split("||");
    await api.patch(`/transactions/${t.id}`, { category, subcategory, apply_to_merchant: true });
    toast.success(`Moved to ${subcategory}. Future ${t.merchant || "transactions"} will follow.`);
    load();
    onChanged && onChanged();
  };

  const remove = async (t) => {
    await api.delete(`/transactions/${t.id}`);
    load();
    onChanged && onChanged();
  };

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full sm:max-w-xl overflow-y-auto" data-testid="txn-drawer">
        <SheetHeader>
          <SheetTitle className="font-head">
            {drill?.subcategory} <span className="text-stone-400 font-normal text-sm">/ {drill?.category}</span>
          </SheetTitle>
        </SheetHeader>

        <div className="mt-2 mb-4 flex items-center gap-2 text-xs text-stone-500 bg-[#84A98C]/10 px-3 py-2 rounded-lg">
          <Sparkles className="w-3.5 h-3.5 text-[#84A98C]" />
          Re-categorize a row and the app remembers that merchant forever.
        </div>

        <div className="border border-stone-200 rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-stone-50 text-[11px] uppercase tracking-wider text-stone-400">
                <th className="text-left font-medium px-3 py-2">Date</th>
                <th className="text-left font-medium px-3 py-2">Merchant</th>
                <th className="text-right font-medium px-3 py-2">Amount</th>
                <th className="px-2"></th>
              </tr>
            </thead>
            <tbody>
              {txns.map((t) => (
                <tr key={t.id} data-testid={`txn-row-${t.id}`} className="border-t border-stone-100">
                  <td className="px-3 py-2.5 font-mono text-xs text-stone-500 whitespace-nowrap">{t.date}</td>
                  <td className="px-3 py-2.5">
                    <div className="font-medium text-stone-800">{t.merchant || t.description}</div>
                    <div className="text-[11px] text-stone-400 capitalize">{t.account}</div>
                    <Select onValueChange={(v) => recategorize(t, v)}>
                      <SelectTrigger data-testid={`recat-${t.id}`} className="h-7 text-[11px] mt-1.5 w-44">
                        <SelectValue placeholder="Recategorize…" />
                      </SelectTrigger>
                      <SelectContent>
                        {Object.entries(CATEGORY_MAP).map(([cat, subs]) =>
                          subs.map((sub) => (
                            <SelectItem key={`${cat}-${sub}`} value={`${cat}||${sub}`} className="text-xs">
                              {cat} · {sub}
                            </SelectItem>
                          ))
                        )}
                      </SelectContent>
                    </Select>
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono font-medium text-stone-800 whitespace-nowrap">{fmtFull(t.amount)}</td>
                  <td className="px-2">
                    <button data-testid={`del-txn-${t.id}`} onClick={() => remove(t)} className="text-stone-300 hover:text-[#E07A5F] transition-colors">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
              {txns.length === 0 && (
                <tr><td colSpan={4} className="text-center text-stone-400 py-8 text-sm">No transactions</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </SheetContent>
    </Sheet>
  );
}
