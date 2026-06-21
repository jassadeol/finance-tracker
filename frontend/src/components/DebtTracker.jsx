import { useEffect, useState } from "react";
import { Plus, Trash2, CreditCard } from "lucide-react";
import api, { fmt } from "@/lib/api";
import { toast } from "sonner";

const empty = { name: "", balance: 0, original_amount: 0, interest_rate: 0, monthly_payment: 0 };

export default function DebtTracker({ onChange }) {
  const [debts, setDebts] = useState([]);
  const [form, setForm] = useState(empty);

  const load = () => api.get("/debts").then((r) => setDebts(r.data)).catch(() => {});
  useEffect(() => { load(); }, []);

  const add = async () => {
    if (!form.name) return toast.error("Give the debt a name");
    const payload = { ...form, original_amount: Number(form.original_amount) || Number(form.balance) };
    await api.post("/debts", payload);
    setForm(empty);
    toast.success("Debt added");
    load();
    onChange && onChange();
  };

  const remove = async (id) => {
    await api.delete(`/debts/${id}`);
    load();
    onChange && onChange();
  };

  const total = debts.reduce((s, d) => s + Number(d.balance), 0);
  const totalOrig = debts.reduce((s, d) => s + Number(d.original_amount || d.balance), 0);
  const paid = Math.max(0, totalOrig - total);
  const pct = totalOrig ? (paid / totalOrig) * 100 : 0;
  const monthly = debts.reduce((s, d) => s + Number(d.monthly_payment), 0);

  return (
    <div className="space-y-6" data-testid="debt-section">
      <div className="bg-white border border-stone-200 rounded-xl p-6 shadow-sm">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <h3 className="font-head text-lg font-medium text-stone-900">Debt Overview</h3>
            <p className="text-xs text-stone-400 mt-0.5">{fmt(monthly)}/mo across {debts.length} accounts</p>
          </div>
          <div className="text-right">
            <div className="text-[10px] uppercase tracking-wider text-stone-400">Remaining Balance</div>
            <div className="font-mono text-3xl font-semibold text-[#E07A5F]">{fmt(total)}</div>
          </div>
        </div>
        <div className="mt-4">
          <div className="flex justify-between text-xs text-stone-500 mb-1.5">
            <span>{fmt(paid)} paid off</span><span>{Math.round(pct)}%</span>
          </div>
          <div className="h-3 bg-stone-100 rounded-full overflow-hidden">
            <div className="h-full rounded-full transition-all duration-500" style={{ width: `${pct}%`, background: "#84A98C" }} />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-stone-200 rounded-xl p-6 shadow-sm">
          <h4 className="font-head font-medium text-stone-800 mb-3">Your Debts</h4>
          <div className="space-y-2">
            {debts.map((d) => (
              <div key={d.id} data-testid={`debt-${d.id}`} className="flex items-center justify-between p-3 border border-stone-100 rounded-lg">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg flex items-center justify-center" style={{ background: "#E07A5F22" }}>
                    <CreditCard className="w-4 h-4 text-[#E07A5F]" />
                  </div>
                  <div>
                    <div className="font-medium text-stone-800 text-sm">{d.name}</div>
                    <div className="text-[11px] text-stone-400 font-mono">{d.interest_rate}% APR · {fmt(d.monthly_payment)}/mo</div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono font-medium text-stone-800">{fmt(d.balance)}</span>
                  <button data-testid={`del-debt-${d.id}`} onClick={() => remove(d.id)} className="text-stone-300 hover:text-[#E07A5F]"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
            ))}
            {debts.length === 0 && <p className="text-sm text-stone-400 text-center py-6">No debts tracked yet.</p>}
          </div>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-6 shadow-sm">
          <h4 className="font-head font-medium text-stone-800 mb-3">Add Debt</h4>
          <div className="space-y-3">
            <Field label="Name (e.g. Student Loan)" testid="debt-name" value={form.name} onChange={(v) => setForm({ ...form, name: v })} type="text" />
            <Field label="Current Balance" testid="debt-balance" value={form.balance} onChange={(v) => setForm({ ...form, balance: v })} />
            <Field label="Original Amount" testid="debt-original" value={form.original_amount} onChange={(v) => setForm({ ...form, original_amount: v })} />
            <Field label="Interest Rate %" testid="debt-rate" value={form.interest_rate} onChange={(v) => setForm({ ...form, interest_rate: v })} />
            <Field label="Monthly Payment" testid="debt-payment" value={form.monthly_payment} onChange={(v) => setForm({ ...form, monthly_payment: v })} />
            <button data-testid="add-debt-btn" onClick={add}
              className="w-full flex items-center justify-center gap-1.5 bg-stone-900 text-white py-2.5 rounded-lg text-sm font-medium hover:bg-stone-700 transition-colors">
              <Plus className="w-4 h-4" /> Add Debt
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Field({ label, value, onChange, type = "number", testid }) {
  return (
    <div>
      <label className="text-[11px] uppercase tracking-wider text-stone-400 font-medium">{label}</label>
      <input data-testid={testid} type={type} value={value} onChange={(e) => onChange(e.target.value)}
        className="w-full mt-1 px-3 py-2 border border-stone-200 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#84A98C]" />
    </div>
  );
}
