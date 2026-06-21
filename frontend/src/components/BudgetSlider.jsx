import { useEffect, useRef, useState } from "react";
import api, { fmt } from "@/lib/api";
import { toast } from "sonner";
import { Save } from "lucide-react";

export default function BudgetSlider({ onChange, period }) {
  const [income, setIncome] = useState(5200);
  const [cats, setCats] = useState([]);
  const [actual, setActual] = useState({ categories: [], total: 0 });
  const [dragging, setDragging] = useState(null);
  const barRef = useRef(null);

  const loadActual = () => api.get(`/budget/actual?period=${period || "all"}`).then((r) => setActual(r.data)).catch(() => {});

  useEffect(() => {
    api.get("/budget").then((r) => { setIncome(r.data.monthly_income); setCats(r.data.categories); }).catch(() => {});
  }, []);
  useEffect(() => { loadActual(); /* eslint-disable-next-line */ }, [period]);

  const setPct = (next) => setCats((c) => c.map((x, i) => ({ ...x, target_pct: next[i] })));

  const rebalance = (idx, newPct) => {
    newPct = Math.max(0, Math.min(100, newPct));
    const others = cats.reduce((s, c, i) => (i === idx ? s : s + c.target_pct), 0);
    const targetOthers = 100 - newPct;
    const next = cats.map((c, i) => {
      if (i === idx) return newPct;
      if (others > 0) return (c.target_pct / others) * targetOthers;
      return targetOthers / (cats.length - 1);
    });
    setPct(next.map((v) => Math.round(v * 10) / 10));
  };

  const onMove = (e) => {
    if (dragging === null || !barRef.current) return;
    const rect = barRef.current.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    let P = ((clientX - rect.left) / rect.width) * 100;
    const i = dragging;
    const prefix = cats.slice(0, i).reduce((s, c) => s + c.target_pct, 0);
    const pair = cats[i].target_pct + cats[i + 1].target_pct;
    let pctI = Math.round(P - prefix);
    pctI = Math.max(1, Math.min(pair - 1, pctI));
    const next = cats.map((c) => c.target_pct);
    next[i] = pctI;
    next[i + 1] = pair - pctI;
    setPct(next);
  };

  useEffect(() => {
    if (dragging === null) return;
    const up = () => setDragging(null);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", up);
    return () => { window.removeEventListener("pointermove", onMove); window.removeEventListener("pointerup", up); };
  });

  const save = async () => {
    const total = Math.round(cats.reduce((s, c) => s + c.target_pct, 0));
    if (total !== 100) return toast.error(`Targets must total 100% (now ${total}%)`);
    await api.put("/budget", { monthly_income: Number(income), categories: cats });
    toast.success("Budget targets saved");
    onChange && onChange();
  };

  let cum = 0;
  const bounds = cats.slice(0, -1).map((c) => (cum += c.target_pct));

  return (
    <div className="bg-white border border-stone-200 rounded-xl p-6 shadow-sm h-full" data-testid="budget-card">
      <div className="flex items-center justify-between mb-1">
        <h3 className="font-head text-lg font-medium text-stone-900">Budget Allocation</h3>
        <button data-testid="save-budget-btn" onClick={save}
          className="flex items-center gap-1.5 text-xs font-medium bg-stone-900 text-white px-3 py-1.5 rounded-lg hover:bg-stone-700 transition-colors">
          <Save className="w-3.5 h-3.5" /> Save
        </button>
      </div>
      <div className="flex items-center gap-2 mb-5">
        <span className="text-xs text-stone-400">Monthly income</span>
        <input data-testid="income-input" type="number" value={income}
          onChange={(e) => setIncome(Number(e.target.value))}
          className="font-mono text-sm w-28 px-2 py-1 border border-stone-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#84A98C]" />
      </div>

      {/* TARGET (ideal, editable) */}
      <div className="text-[11px] uppercase tracking-[0.1em] text-stone-400 font-medium mb-2">Target — what you want</div>
      <div ref={barRef} className="relative h-7 rounded-full overflow-visible select-none" data-testid="budget-slider">
        <div className="absolute inset-0 flex rounded-full overflow-hidden">
          {cats.map((s, i) => (<div key={i} style={{ width: `${s.target_pct}%`, background: s.color }} className="h-full" />))}
        </div>
        {bounds.map((pos, i) => (
          <div key={i} onPointerDown={() => setDragging(i)} data-testid={`slider-handle-${i}`}
            style={{ left: `${pos}%` }}
            className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-5 h-9 bg-white border-2 border-stone-300 rounded-md shadow cursor-ew-resize hover:border-stone-500 transition-colors z-10" />
        ))}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6">
        {cats.map((s, i) => (
          <div key={i} data-testid={`budget-${s.name.toLowerCase()}`} className="rounded-lg p-3 border border-stone-100" style={{ background: s.color + "10" }}>
            <div className="flex items-center gap-1.5 mb-1.5">
              <span className="w-2.5 h-2.5 rounded-full" style={{ background: s.color }} />
              <span className="text-xs font-medium text-stone-600 truncate">{s.name}</span>
            </div>
            <div className="flex items-center gap-1">
              <input data-testid={`pct-${s.name.toLowerCase()}`} type="number" value={Math.round(s.target_pct)}
                onChange={(e) => rebalance(i, Number(e.target.value))}
                className="font-mono text-sm w-12 px-1.5 py-1 border border-stone-200 rounded-md focus:outline-none focus:ring-1 focus:ring-[#84A98C]" />
              <span className="text-xs text-stone-400">%</span>
            </div>
            <div className="flex items-center gap-1 mt-1">
              <span className="text-[10px] text-stone-400">$</span>
              <input data-testid={`amt-${s.name.toLowerCase()}`} type="number" value={Math.round((income * s.target_pct) / 100)}
                onChange={(e) => rebalance(i, (Number(e.target.value) / income) * 100)}
                className="font-mono text-xs w-20 px-1.5 py-0.5 border border-stone-100 rounded text-stone-500 focus:outline-none focus:ring-1 focus:ring-[#84A98C]" />
            </div>
          </div>
        ))}
      </div>

      {/* ACTUAL (real spending) */}
      <div className="text-[11px] uppercase tracking-[0.1em] text-stone-400 font-medium mt-7 mb-2">Actual — where it really went</div>
      <div className="h-7 rounded-full overflow-hidden flex bg-stone-100" data-testid="actual-bar">
        {actual.categories.filter((c) => c.amount > 0).map((c, i) => (
          <div key={i} style={{ width: `${c.pct}%`, background: c.color }} className="h-full" title={`${c.name} ${c.pct}%`} />
        ))}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3">
        {actual.categories.map((c, i) => {
          const target = cats.find((x) => x.name === c.name)?.target_pct;
          const over = target != null && c.pct > target;
          return (
            <div key={i} className="flex items-center gap-1.5 text-xs">
              <span className="w-2.5 h-2.5 rounded-full" style={{ background: c.color }} />
              <span className="text-stone-600">{c.name}</span>
              <span className="font-mono text-stone-800">{c.pct}%</span>
              {target != null && (
                <span className={`font-mono text-[10px] ${over ? "text-[#E07A5F]" : "text-[#84A98C]"}`}>
                  {over ? "▲" : "▼"} vs {Math.round(target)}%
                </span>
              )}
            </div>
          );
        })}
        {actual.total === 0 && <span className="text-xs text-stone-400">No spending in this period yet.</span>}
      </div>
    </div>
  );
}
