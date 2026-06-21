import { useEffect, useState } from "react";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import api, { fmt } from "@/lib/api";

const LINES = [
  { key: "savings", label: "Savings", color: "#84A98C" },
  { key: "investments", label: "Investments", color: "#3D5A80" },
  { key: "debt", label: "Debt", color: "#E07A5F" },
  { key: "net_worth", label: "Net Worth", color: "#1C1917" },
];

export default function Projections({ refreshKey }) {
  const [data, setData] = useState(null);
  const [active, setActive] = useState({ savings: true, investments: true, debt: true, net_worth: true });

  useEffect(() => {
    api.get("/projections").then((r) => setData(r.data)).catch(() => {});
  }, [refreshKey]);

  const series = data?.series || [];
  const horizons = [1, 5, 10, 20, 30];

  return (
    <div className="space-y-6" data-testid="projections-section">
      <div className="bg-white border border-stone-200 rounded-xl p-6 shadow-sm">
        <div className="flex items-start justify-between flex-wrap gap-4 mb-5">
          <div>
            <h3 className="font-head text-lg font-medium text-stone-900">If your lifestyle stays the same…</h3>
            <p className="text-xs text-stone-400 mt-0.5">
              Saving {fmt(data?.monthly_savings || 0)}/mo · Investing {fmt(data?.monthly_invest || 0)}/mo
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {LINES.map((l) => (
              <button key={l.key} data-testid={`toggle-${l.key}`} onClick={() => setActive((a) => ({ ...a, [l.key]: !a[l.key] }))}
                className={`flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg border transition-all ${
                  active[l.key] ? "border-stone-300 bg-white" : "border-stone-100 bg-stone-50 opacity-50"
                }`}>
                <span className="w-2.5 h-2.5 rounded-full" style={{ background: l.color }} />{l.label}
              </button>
            ))}
          </div>
        </div>

        <ResponsiveContainer width="100%" height={340}>
          <AreaChart data={series} margin={{ left: 8, right: 8, top: 8 }}>
            <defs>
              {LINES.map((l) => (
                <linearGradient key={l.key} id={`g-${l.key}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={l.color} stopOpacity={0.25} />
                  <stop offset="100%" stopColor={l.color} stopOpacity={0} />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid vertical={false} stroke="#F0EEE9" />
            <XAxis dataKey="year" tickFormatter={(y) => `${y}y`} axisLine={false} tickLine={false} fontSize={12} stroke="#A8A29E" />
            <YAxis tickFormatter={(v) => fmt(v)} axisLine={false} tickLine={false} fontSize={11} stroke="#A8A29E" width={64} />
            <Tooltip formatter={(v, n) => [fmt(v), n]} labelFormatter={(y) => `Year ${y}`}
              contentStyle={{ borderRadius: 10, border: "1px solid #E7E5E4", fontSize: 12 }} />
            {LINES.filter((l) => active[l.key]).map((l) => (
              <Area key={l.key} type="monotone" dataKey={l.key} name={l.label} stroke={l.color} strokeWidth={2}
                fill={`url(#g-${l.key})`} />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {horizons.map((y) => {
          const row = series.find((s) => s.year === y);
          return (
            <div key={y} data-testid={`horizon-${y}`} className="bg-white border border-stone-200 rounded-xl p-5 shadow-sm">
              <div className="text-[10px] uppercase tracking-wider text-stone-400 font-medium">In {y} {y === 1 ? "year" : "years"}</div>
              <div className="font-mono text-2xl font-semibold text-stone-900 mt-2">{fmt(row?.net_worth || 0)}</div>
              <div className="text-[11px] text-stone-400 mt-1">net worth</div>
              <div className="mt-3 space-y-1 text-[11px] font-mono">
                <Row c="#84A98C" l="Save" v={row?.savings} />
                <Row c="#3D5A80" l="Inv" v={row?.investments} />
                <Row c="#E07A5F" l="Debt" v={row?.debt} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const Row = ({ c, l, v }) => (
  <div className="flex items-center justify-between">
    <span className="flex items-center gap-1.5 text-stone-500"><span className="w-2 h-2 rounded-full" style={{ background: c }} />{l}</span>
    <span className="text-stone-700">{fmt(v || 0)}</span>
  </div>
);
