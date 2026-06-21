import { useEffect, useState } from "react";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";
import { ChevronRight } from "lucide-react";
import api, { fmt, CAT_COLORS } from "@/lib/api";
import TransactionDrawer from "@/components/TransactionDrawer";

const SUB_COLORS = ["#84A98C", "#3D5A80", "#E07A5F", "#F4A261", "#6B9080", "#9C6644", "#52796F", "#BC6C25", "#A8A29E"];

export default function SpendingBreakdown({ onChange, compact, period }) {
  const [summary, setSummary] = useState(null);
  const [drill, setDrill] = useState(null);

  const load = () => api.get(`/summary?period=${period || "all"}`).then((r) => setSummary(r.data)).catch(() => {});
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [period]);

  const cats = summary?.by_category || [];
  const subs = summary?.by_subcategory || [];
  const visibleSubs = compact ? subs.slice(0, 8) : subs;

  return (
    <div className="bg-white border border-stone-200 rounded-xl p-6 shadow-sm" data-testid="spending-breakdown">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h3 className="font-head text-lg font-medium text-stone-900">Spending Breakdown</h3>
          <p className="text-xs text-stone-400 mt-0.5">Click any subcategory to see the transactions</p>
        </div>
        {summary && (
          <div className="text-right">
            <div className="text-[10px] uppercase tracking-wider text-stone-400">Total Out</div>
            <div className="font-mono text-xl font-semibold text-[#E07A5F]">{fmt(summary.total_spending)}</div>
          </div>
        )}
      </div>

      {(!summary || summary.transaction_count === 0) ? (
        <div className="py-12 text-center text-sm text-stone-400" data-testid="spending-empty">
          No transactions yet. Upload a statement to populate your spending map.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <div className="lg:col-span-2 flex flex-col items-center justify-center">
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie data={cats} dataKey="total" nameKey="category" innerRadius={58} outerRadius={88} paddingAngle={2} stroke="none">
                  {cats.map((c) => (<Cell key={c.category} fill={CAT_COLORS[c.category] || "#A8A29E"} />))}
                </Pie>
                <Tooltip formatter={(v, n) => [fmt(v), n]} contentStyle={{ borderRadius: 10, border: "1px solid #E7E5E4", fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
            <div className="flex flex-wrap justify-center gap-x-4 gap-y-1.5 mt-2">
              {cats.map((c) => (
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
          </div>
        </div>
      )}

      <TransactionDrawer drill={drill} onClose={() => setDrill(null)} onChanged={() => { load(); onChange && onChange(); }} />
    </div>
  );
}
