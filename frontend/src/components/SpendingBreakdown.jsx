import { useEffect, useState } from "react";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";
import { ChevronRight, Bookmark, BookmarkPlus, Check, X } from "lucide-react";
import api, { fmt, CAT_COLORS } from "@/lib/api";
import TransactionDrawer from "@/components/TransactionDrawer";
import { toast } from "sonner";

const SUB_COLORS = ["#84A98C", "#3D5A80", "#E07A5F", "#F4A261", "#6B9080", "#9C6644", "#52796F", "#BC6C25", "#A8A29E"];

export default function SpendingBreakdown({ onChange, compact, period, refreshKey }) {
  const [summary, setSummary] = useState(null);
  const [drill, setDrill] = useState(null);
  const [selected, setSelected] = useState(null); // null = all
  const [views, setViews] = useState([]);

  const load = () => api.get(`/summary?period=${period || "all"}`).then((r) => setSummary(r.data)).catch(() => {});
  const loadViews = () => api.get("/views").then((r) => setViews(r.data)).catch(() => {});
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [period, refreshKey]);
  useEffect(() => { loadViews(); }, []);

  const cats = summary?.by_category || [];
  const subs = summary?.by_subcategory || [];
  const allNames = cats.map((c) => c.category);

  const isOn = (name) => selected === null || selected.includes(name);
  const toggle = (name) => {
    const base = selected === null ? allNames : selected;
    setSelected(base.includes(name) ? base.filter((n) => n !== name) : [...base, name]);
  };

  const fCats = cats.filter((c) => isOn(c.category));
  const fSubs = subs.filter((s) => isOn(s.category));
  const visibleSubs = compact ? fSubs.slice(0, 8) : fSubs;
  const totalOut = fCats.reduce((s, c) => s + c.total, 0);

  const saveView = async () => {
    const name = window.prompt("Name this view (e.g. Essentials, Discretionary)");
    if (!name) return;
    await api.post("/views", { name, categories: selected === null ? allNames : selected });
    toast.success(`View "${name}" saved`);
    loadViews();
  };
  const applyView = (v) => setSelected(v.categories);
  const delView = async (v) => { await api.delete(`/views/${v.id}`); loadViews(); };

  return (
    <div className="bg-white border border-stone-200 rounded-xl p-6 shadow-sm" data-testid="spending-breakdown">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="font-head text-lg font-medium text-stone-900">Spending Breakdown</h3>
          <p className="text-xs text-stone-400 mt-0.5">Click any subcategory to see the transactions</p>
        </div>
        {summary && (
          <div className="text-right">
            <div className="text-[10px] uppercase tracking-wider text-stone-400">Total Out</div>
            <div className="font-mono text-xl font-semibold text-[#E07A5F]">{fmt(totalOut)}</div>
          </div>
        )}
      </div>

      {!compact && cats.length > 0 && (
        <div className="mb-5 pb-4 border-b border-stone-100" data-testid="view-filters">
          <div className="flex flex-wrap items-center gap-2 mb-2">
            {allNames.map((name) => (
              <button key={name} data-testid={`filter-cat-${name}`} onClick={() => toggle(name)}
                className={`flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg border transition-all ${
                  isOn(name) ? "border-stone-300 bg-white text-stone-700" : "border-stone-100 bg-stone-50 text-stone-400"
                }`}>
                <span className="w-4 h-4 rounded flex items-center justify-center border" style={{ borderColor: isOn(name) ? CAT_COLORS[name] || "#A8A29E" : "#D6D3D1", background: isOn(name) ? (CAT_COLORS[name] || "#A8A29E") : "transparent" }}>
                  {isOn(name) && <Check className="w-3 h-3 text-white" />}
                </span>
                {name}
              </button>
            ))}
            <button data-testid="save-view-btn" onClick={saveView}
              className="flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg border border-dashed border-stone-300 text-stone-500 hover:border-stone-500">
              <BookmarkPlus className="w-3.5 h-3.5" /> Save view
            </button>
          </div>
          {views.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <Bookmark className="w-3.5 h-3.5 text-stone-400" />
              {views.map((v) => (
                <span key={v.id} data-testid={`view-${v.id}`} className="inline-flex items-center gap-1 bg-stone-100 text-stone-600 text-xs px-2 py-1 rounded-md">
                  <button data-testid={`apply-view-${v.id}`} onClick={() => applyView(v)} className="hover:text-stone-900">{v.name}</button>
                  <button data-testid={`del-view-${v.id}`} onClick={() => delView(v)} className="text-stone-400 hover:text-[#E07A5F]"><X className="w-3 h-3" /></button>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {(!summary || summary.transaction_count === 0) ? (
        <div className="py-12 text-center text-sm text-stone-400" data-testid="spending-empty">
          No transactions yet. Upload a statement to populate your spending map.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <div className="lg:col-span-2 flex flex-col items-center justify-center">
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie data={fCats} dataKey="total" nameKey="category" innerRadius={58} outerRadius={88} paddingAngle={2} stroke="none">
                  {fCats.map((c) => (<Cell key={c.category} fill={CAT_COLORS[c.category] || "#A8A29E"} />))}
                </Pie>
                <Tooltip formatter={(v, n) => [fmt(v), n]} contentStyle={{ borderRadius: 10, border: "1px solid #E7E5E4", fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
            <div className="flex flex-wrap justify-center gap-x-4 gap-y-1.5 mt-2">
              {fCats.map((c) => (
                <div key={c.category} className="flex items-center gap-1.5 text-xs text-stone-600">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ background: CAT_COLORS[c.category] || "#A8A29E" }} />
                  {c.category} <span className="font-mono text-stone-400">{fmt(c.total)}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-3 space-y-1.5">
            {visibleSubs.map((s, i) => (
              <button key={`${s.category}-${s.subcategory}`} data-testid={`sub-row-${s.subcategory}`}
                onClick={() => setDrill(s)}
                className="w-full flex items-center justify-between py-2.5 px-3 rounded-lg hover:bg-stone-50 transition-colors group text-left border-b border-stone-100 last:border-0">
                <div className="flex items-center gap-3">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: SUB_COLORS[i % SUB_COLORS.length] }} />
                  <div>
                    <div className="text-sm font-medium text-stone-800">{s.subcategory}</div>
                    <div className="text-[11px] text-stone-400">{s.category}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-medium text-stone-800">{fmt(s.total)}</span>
                  <ChevronRight className="w-4 h-4 text-stone-300 group-hover:text-stone-500 transition-colors" />
                </div>
              </button>
            ))}
            {visibleSubs.length === 0 && <p className="text-sm text-stone-400 text-center py-6">No spending in the selected categories.</p>}
          </div>
        </div>
      )}

      <TransactionDrawer drill={drill} onClose={() => setDrill(null)} onChanged={() => { load(); onChange && onChange(); }} />
    </div>
  );
}
