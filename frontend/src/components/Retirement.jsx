import { useEffect, useState } from "react";
import { Target, Save, Flag } from "lucide-react";
import api, { fmt } from "@/lib/api";
import { toast } from "sonner";

export default function Retirement({ dash, onChange }) {
  const [settings, setSettings] = useState(null);
  const [series, setSeries] = useState([]);

  useEffect(() => {
    api.get("/settings").then((r) => setSettings(r.data)).catch(() => {});
    api.get("/projections").then((r) => setSeries(r.data.series)).catch(() => {});
  }, []);

  const save = async () => {
    await api.put("/settings", settings);
    toast.success("Retirement settings saved");
    onChange && onChange();
    api.get("/projections").then((r) => setSeries(r.data.series)).catch(() => {});
  };

  if (!settings) return null;
  const goal = settings.retirement_goal || 1000000;
  const current = (dash?.net_worth) || 0;
  const pct = Math.min(100, (current / goal) * 100);
  const hit = series.find((s) => s.net_worth >= goal);

  return (
    <div className="space-y-6" data-testid="retirement-section">
      <div className="bg-white border border-stone-200 rounded-xl p-8 shadow-sm">
        <div className="flex items-center gap-2 text-stone-500 mb-1">
          <Target className="w-4 h-4 text-[#84A98C]" />
          <span className="text-xs uppercase tracking-[0.12em] font-medium">Retirement Goal</span>
        </div>
        <div className="flex items-end justify-between flex-wrap gap-4">
          <div>
            <div className="font-mono text-4xl sm:text-5xl font-semibold tracking-tight text-stone-900">{fmt(current)}</div>
            <div className="text-sm text-stone-400 mt-1">of {fmt(goal)} target</div>
          </div>
          <div className="text-right">
            <div className="font-mono text-3xl font-semibold" style={{ color: "#84A98C" }}>{pct.toFixed(1)}%</div>
            {hit ? (
              <div className="text-xs text-stone-500 mt-1 flex items-center gap-1 justify-end">
                <Flag className="w-3.5 h-3.5 text-[#84A98C]" /> On track in ~{hit.year} years
              </div>
            ) : (
              <div className="text-xs text-stone-400 mt-1">Beyond 30-yr horizon at current pace</div>
            )}
          </div>
        </div>
        <div className="h-4 bg-stone-100 rounded-full overflow-hidden mt-5">
          <div className="h-full rounded-full transition-all duration-700" style={{ width: `${pct}%`, background: "linear-gradient(90deg,#84A98C,#6B9080)" }} />
        </div>
      </div>

      <div className="bg-white border border-stone-200 rounded-xl p-6 shadow-sm max-w-xl">
        <h4 className="font-head font-medium text-stone-800 mb-4">Assumptions</h4>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Retirement Goal" testid="set-goal" value={settings.retirement_goal} onChange={(v) => setSettings({ ...settings, retirement_goal: Number(v) })} />
          <Field label="Current Savings" testid="set-savings" value={settings.current_savings} onChange={(v) => setSettings({ ...settings, current_savings: Number(v) })} />
          <Field label="Savings Return %" testid="set-sreturn" value={settings.savings_return} onChange={(v) => setSettings({ ...settings, savings_return: Number(v) })} />
          <Field label="Investment Return %" testid="set-ireturn" value={settings.investment_return} onChange={(v) => setSettings({ ...settings, investment_return: Number(v) })} />
        </div>
        <button data-testid="save-settings-btn" onClick={save}
          className="mt-5 flex items-center justify-center gap-1.5 bg-stone-900 text-white px-5 py-2.5 rounded-lg text-sm font-medium hover:bg-stone-700 transition-colors">
          <Save className="w-4 h-4" /> Save Assumptions
        </button>
      </div>
    </div>
  );
}

function Field({ label, value, onChange, testid }) {
  return (
    <div>
      <label className="text-[11px] uppercase tracking-wider text-stone-400 font-medium">{label}</label>
      <input data-testid={testid} type="number" value={value} onChange={(e) => onChange(e.target.value)}
        className="w-full mt-1 px-3 py-2 border border-stone-200 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#84A98C]" />
    </div>
  );
}
