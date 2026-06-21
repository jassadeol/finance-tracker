import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus } from "lucide-react";
import api from "@/lib/api";
import { toast } from "sonner";
import { useCategories } from "@/lib/useCategories";

const today = () => new Date().toISOString().slice(0, 10);
const blank = () => ({ date: today(), description: "", merchant: "", amount: "", type: "expense", catsub: "", account: "checking" });

export default function AddTransaction({ onAdded }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(blank());
  const { categories } = useCategories();
  const expenseCats = Object.entries(categories).filter(([c]) => c !== "Income");

  const submit = async () => {
    if (!f.description || !f.amount) return toast.error("Description and amount are required");
    let category = "Income", subcategory = "Salary";
    if (f.type === "expense") {
      if (!f.catsub) return toast.error("Pick a category");
      [category, subcategory] = f.catsub.split("||");
    }
    await api.post("/transactions", {
      date: f.date, description: f.description, merchant: f.merchant || f.description,
      amount: Math.abs(Number(f.amount)), type: f.type, category, subcategory, account: f.account,
    });
    toast.success("Transaction added");
    setF(blank());
    setOpen(false);
    onAdded && onAdded();
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button data-testid="add-txn-btn"
          className="flex items-center gap-1.5 text-sm font-medium bg-stone-900 text-white px-4 py-2 rounded-lg hover:bg-stone-700 transition-colors">
          <Plus className="w-4 h-4" /> Add Transaction
        </button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md" data-testid="add-txn-dialog">
        <DialogHeader><DialogTitle className="font-head">Add a Transaction</DialogTitle>
          <DialogDescription>Manually record income or an expense.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <L label="Date" req><input data-testid="txn-date" type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} className={inp} /></L>
            <L label="Amount" req><input data-testid="txn-amount" type="number" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} className={`${inp} font-mono`} placeholder="0.00" /></L>
          </div>
          <L label="Description" req><input data-testid="txn-desc" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} className={inp} placeholder="e.g. Williams Cafe" /></L>
          <L label="Merchant (optional)"><input data-testid="txn-merchant" value={f.merchant} onChange={(e) => setF({ ...f, merchant: e.target.value })} className={inp} placeholder="e.g. Williams Cafe" /></L>
          <div className="grid grid-cols-2 gap-3">
            <L label="Type" req>
              <Select value={f.type} onValueChange={(v) => setF({ ...f, type: v })}>
                <SelectTrigger data-testid="txn-type" className="h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="expense">Expense</SelectItem>
                  <SelectItem value="income">Income</SelectItem>
                </SelectContent>
              </Select>
            </L>
            <L label="Account" req>
              <Select value={f.account} onValueChange={(v) => setF({ ...f, account: v })}>
                <SelectTrigger data-testid="txn-account" className="h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="checking">Checking</SelectItem>
                  <SelectItem value="credit">Credit</SelectItem>
                  <SelectItem value="savings">Savings</SelectItem>
                </SelectContent>
              </Select>
            </L>
          </div>
          {f.type === "expense" && (
            <L label="Category" req>
              <Select value={f.catsub} onValueChange={(v) => setF({ ...f, catsub: v })}>
                <SelectTrigger data-testid="txn-category" className="h-9"><SelectValue placeholder="Select category" /></SelectTrigger>
                <SelectContent>
                  {expenseCats.map(([cat, subs]) =>
                    subs.map((sub) => (<SelectItem key={`${cat}-${sub}`} value={`${cat}||${sub}`}>{cat} · {sub}</SelectItem>))
                  )}
                </SelectContent>
              </Select>
            </L>
          )}
        </div>
        <DialogFooter>
          <button data-testid="submit-txn-btn" onClick={submit}
            className="w-full bg-stone-900 text-white py-2.5 rounded-lg text-sm font-medium hover:bg-stone-700 transition-colors">
            Save Transaction
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const inp = "w-full px-3 py-2 border border-stone-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#84A98C]";
const L = ({ label, children, req }) => (
  <div>
    <label className="text-[11px] uppercase tracking-wider text-stone-400 font-medium">
      {label}{req && <span className="text-[#E07A5F] ml-0.5">*</span>}
    </label>
    <div className="mt-1">{children}</div>
  </div>
);
