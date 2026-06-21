import { useEffect, useState } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Inbox, CheckCircle2, Sparkles } from "lucide-react";
import api, { fmtFull } from "@/lib/api";
import { toast } from "sonner";
import { useCategories } from "@/lib/useCategories";

export default function Backlog({ onChange }) {
  const [txns, setTxns] = useState([]);
  const { categories } = useCategories();

  const load = () => api.get("/backlog").then((r) => setTxns(r.data.transactions)).catch(() => {});
  useEffect(() => { load(); }, []);

  const assign = async (t, value) => {
    const [category, subcategory] = value.split("||");
    await api.patch(`/transactions/${t.id}`, { category, subcategory, apply_to_merchant: true });
    toast.success(`Filed under ${subcategory}. ${t.merchant || "This merchant"} will auto-file next time.`);
    load();
    onChange && onChange();
  };

  const assignable = Object.entries(categories).filter(([c]) => c !== "Income");

  return (
    <div className="bg-white border border-stone-200 rounded-xl p-6 shadow-sm" data-testid="backlog-section">
      <div className="flex items-center justify-between mb-1">
        <div className="flex items-center gap-2">
          <Inbox className="w-5 h-5 text-[#F4A261]" strokeWidth={1.8} />
          <h3 className="font-head text-lg font-medium text-stone-900">Review Backlog</h3>
        </div>
        <span data-testid="backlog-count" className="font-mono text-sm text-stone-500">{txns.length} to review</span>
      </div>
      <p className="text-xs text-stone-400 mb-5 flex items-center gap-1.5">
        <Sparkles className="w-3.5 h-3.5 text-[#84A98C]" />
        Transactions we couldn't auto-categorize. File each one once — we learn the merchant for next time.
      </p>

      {txns.length === 0 ? (
        <div className="py-12 text-center" data-testid="backlog-empty">
          <CheckCircle2 className="w-10 h-10 text-[#84A98C] mx-auto mb-2" strokeWidth={1.5} />
          <p className="text-sm text-stone-500">All caught up — nothing to review.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {txns.map((t) => (
            <div key={t.id} data-testid={`backlog-row-${t.id}`} className="flex items-center justify-between gap-4 p-3 border border-stone-100 rounded-lg">
              <div className="min-w-0">
                <div className="font-medium text-stone-800 text-sm truncate">{t.merchant || t.description}</div>
                <div className="text-[11px] text-stone-400 font-mono">{t.date} · {t.account}</div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className="font-mono text-sm font-medium text-stone-800">{fmtFull(t.amount)}</span>
                <Select onValueChange={(v) => assign(t, v)}>
                  <SelectTrigger data-testid={`backlog-assign-${t.id}`} className="h-8 text-xs w-48"><SelectValue placeholder="Categorize…" /></SelectTrigger>
                  <SelectContent>
                    {assignable.map(([cat, subs]) =>
                      subs.map((sub) => (<SelectItem key={`${cat}-${sub}`} value={`${cat}||${sub}`} className="text-xs">{cat} · {sub}</SelectItem>))
                    )}
                  </SelectContent>
                </Select>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
