import { useEffect, useRef, useState } from "react";
import api, { fmt } from "@/lib/api";
import { toast } from "sonner";
import { Save } from "lucide-react";

const SEGS = [
  { key: "savings_pct", label: "Savings", color: "#84A98C" },
  { key: "investment_pct", label: "Investment", color: "#3D5A80" },
  { key: "expenses_pct", label: "Expenses", color: "#E07A5F" },
  { key: "spending_pct", label: "Spending", color: "#F4A261" },
];

export default function BudgetSlider({ onChange }) {
  const [b, setB] = useState({ monthly_income: 5200, savings_pct: 35, investment_pct: 10, expenses_pct: 20, spending_pct: 35 });
  const [dragging, setDragging] = useState(null);
  const barRef = useRef(null);

  useEffect(() => {
    api.get("/budget").then((r) => setB(r.data)).catch(() => {});
  }, []);

  const vals = SEGS.map((s) => b[s.key]);
  const bounds = [vals[0], vals[0] + vals[1], vals[0] + vals[1] + vals[2]];

  const onMove = (e) => {
    if (dragging === null || !barRef.current) return;
    const rect = barRef.current.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    let pct = Math.round(((clientX - rect.left) / rect.width) * 100);
    const lower = dragging === 0 ? 0 : bounds[dragging - 1];
    const upper = dragging === 2 ? 100 : bounds[dragging + 1];
    pct = Math.max(lower + 1, Math.min(upper - 1, pct));
    const newBounds = [...bounds];
    newBounds[dragging] = pct;
    setB((prev) => ({
      ...prev,
      savings_pct: newBounds[0],
      investment_pct: newBounds[1] - newBounds[0],
      expenses_pct: newBounds[2] - newBounds[1],
      spending_pct: 100 - newBounds[2],
    }));
  };

  useEffect(() => {
    if (dragging === null) return;
    const up = () => setDragging(null);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", up);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", up);
    };
  });

  const save = async () => {
    await api.put("/budget", b);
    toast.success("Budget allocation saved");
    onChange && onChange();
  };

  const income = b.monthly_income;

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
          onChange={(e) => setB({ ...b, monthly_income: Number(e.target.value) })}
          className="font-mono text-sm w-28 px-2 py-1 border border-stone-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#84A98C]" />
      </div>

      <div ref={barRef} className="relative h-7 rounded-full overflow-visible select-none" data-testid="budget-slider">
        <div className="absolute inset-0 flex rounded-full overflow-hidden">
          {SEGS.map((s) => (
            <div key={s.key} style={{ width: `${b[s.key]}%`, background: s.color }} className="h-full transition-[width] duration-75" />
          ))}
        </div>
        {bounds.map((pos, i) => (
          <div key={i} onPointerDown={() => setDragging(i)} data-testid={`slider-handle-${i}`}
            style={{ left: `${pos}%` }}
            className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-5 h-9 bg-white border-2 border-stone-300 rounded-md shadow cursor-ew-resize hover:border-stone-500 transition-colors z-10" />
        ))}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6">
        {SEGS.map((s) => (
          <div key={s.key} data-testid={`budget-${s.label.toLowerCase()}`} className="rounded-lg p-3 border border-stone-100" style={{ background: s.color + "10" }}>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full" style={{ background: s.color }} />
              <span className="text-xs font-medium text-stone-600">{s.label}</span>
            </div>
            <div className="font-mono text-lg font-semibold text-stone-900 mt-1">{Math.round(b[s.key])}%</div>
            <div className="font-mono text-xs text-stone-400">{fmt((income * b[s.key]) / 100)}/mo</div>
          </div>
        ))}
      </div>
    </div>
  );
}
