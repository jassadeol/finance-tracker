import { useEffect, useState } from "react";
import { Plus, Trash2, TrendingUp, AlertTriangle, Save } from "lucide-react";
import api, { fmt } from "@/lib/api";
import { toast } from "sonner";

const empty = { platform: "", name: "", value: 0, monthly_contribution: 0, uninvested_cash: 0 };

export default function Investments({ onChange }) {
  const [items, setItems] = useState([]);
  const [form, setForm] = useState(empty);

  const load = () => api.get("/investments").then((r) => setItems(r.data)).catch(() => {});
  useEffect(() => { load(); }, []);

  const add = async () => {
    if (!form.platform) return toast.error("Add a platform name");
    await api.post("/investments", form);
    setForm(empty);
    toast.success("Investment added");
    load();
    onChange && onChange();
  };

  const updateField = (it, field, val) => {
    setItems((arr) => arr.map((x) => (x.id === it.id ? { ...x, [field]: val } : x)));
  };
  const saveItem = async (it) => {
    await api.put(`/investments/${it.id}`, it);
    toast.success("Updated");
    load();
    onChange && onChange();
  };
  const remove = async (id) => { await api.delete(`/investments/${id}`); load(); onChange && onChange(); };

  const total = items.reduce((s, i) => s + Number(i.value), 0);
  const uninvested = items.reduce((s, i) => s + Number(i.uninvested_cash), 0);
  const monthly = items.reduce((s, i) => s + Number(i.monthly_contribution), 0);

  return (
    <div className="space-y-6" data-testid="investments-section">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Stat label="Portfolio Value" value={total} color="#3D5A80" />
        <Stat label="Monthly Contribution" value={monthly} color="#84A98C" />
        <Stat label="Uninvested Cash" value={uninvested} color="#F4A261" warn={uninvested > 0} />
      </div>

      {uninvested > 0 && (
        <div data-testid="uninvested-alert" className="flex items-center gap-2 text-sm text-[#9C6644] bg-[#F4A261]/15 border border-[#F4A261]/30 px-4 py-3 rounded-xl">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          You have <span className="font-mono font-semibold">{fmt(uninvested)}</span> sitting uninvested across platforms — money not working for you.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-stone-200 rounded-xl p-6 shadow-sm">
          <h4 className="font-head font-medium text-stone-800 mb-3">Consolidated Portfolio</h4>
          <div className="space-y-2">
            {items.map((it) => (
              <div key={it.id} data-testid={`inv-${it.id}`} className="p-3 border border-stone-100 rounded-lg">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-lg flex items-center justify-center" style={{ background: "#3D5A8022" }}>
                      <TrendingUp className="w-4 h-4 text-[#3D5A80]" />
                    </div>
                    <div>
                      <div className="font-medium text-stone-800 text-sm">{it.platform}</div>
                      <div className="text-[11px] text-stone-400">{it.name || "Investment account"}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button data-testid={`save-inv-${it.id}`} onClick={() => saveItem(it)} className="text-stone-400 hover:text-[#84A98C]"><Save className="w-4 h-4" /></button>
                    <button data-testid={`del-inv-${it.id}`} onClick={() => remove(it.id)} className="text-stone-300 hover:text-[#E07A5F]"><Trash2 className="w-4 h-4" /></button>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <MiniField label="Value" value={it.value} onChange={(v) => updateField(it, "value", v)} testid={`inv-value-${it.id}`} />
                  <MiniField label="Monthly" value={it.monthly_contribution} onChange={(v) => updateField(it, "monthly_contribution", v)} testid={`inv-monthly-${it.id}`} />
                  <MiniField label="Uninvested" value={it.uninvested_cash} onChange={(v) => updateField(it, "uninvested_cash", v)} testid={`inv-cash-${it.id}`} />
                </div>
              </div>
            ))}
            {items.length === 0 && <p className="text-sm text-stone-400 text-center py-6">No investments yet. Add your scattered pockets below.</p>}
          </div>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-6 shadow-sm">
          <h4 className="font-head font-medium text-stone-800 mb-3">Add Account</h4>
          <div className="space-y-3">
            <Field label="Platform (e.g. Wealthsimple)" testid="inv-platform" value={form.platform} onChange={(v) => setForm({ ...form, platform: v })} type="text" />
            <Field label="Account name (optional)" testid="inv-name" value={form.name} onChange={(v) => setForm({ ...form, name: v })} type="text" />
            <Field label="Current Value" testid="inv-form-value" value={form.value} onChange={(v) => setForm({ ...form, value: v })} />
            <Field label="Monthly Contribution" testid="inv-form-monthly" value={form.monthly_contribution} onChange={(v) => setForm({ ...form, monthly_contribution: v })} />
            <Field label="Uninvested Cash" testid="inv-form-cash" value={form.uninvested_cash} onChange={(v) => setForm({ ...form, uninvested_cash: v })} />
            <button data-testid="add-inv-btn" onClick={add}
              className="w-full flex items-center justify-center gap-1.5 bg-stone-900 text-white py-2.5 rounded-lg text-sm font-medium hover:bg-stone-700 transition-colors">
              <Plus className="w-4 h-4" /> Add Account
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

const Stat = ({ label, value, color, warn }) => (
  <div className="bg-white border border-stone-200 rounded-xl p-5 shadow-sm">
    <div className="text-[10px] uppercase tracking-wider text-stone-400 font-medium">{label}</div>
    <div className="font-mono text-2xl font-semibold mt-2" style={{ color: warn ? "#E07A5F" : "#1C1917" }}>{fmt(value)}</div>
    <div className="h-1 rounded-full mt-3" style={{ background: color }} />
  </div>
);

function MiniField({ label, value, onChange, testid }) {
  return (
    <div>
      <label className="text-[10px] text-stone-400">{label}</label>
      <input data-testid={testid} type="number" value={value} onChange={(e) => onChange(e.target.value)}
        className="w-full mt-0.5 px-2 py-1.5 border border-stone-200 rounded-md text-xs font-mono focus:outline-none focus:ring-2 focus:ring-[#3D5A80]" />
    </div>
  );
}
function Field({ label, value, onChange, type = "number", testid }) {
  return (
    <div>
      <label className="text-[11px] uppercase tracking-wider text-stone-400 font-medium">{label}</label>
      <input data-testid={testid} type={type} value={value} onChange={(e) => onChange(e.target.value)}
        className="w-full mt-1 px-3 py-2 border border-stone-200 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#3D5A80]" />
    </div>
  );
}
