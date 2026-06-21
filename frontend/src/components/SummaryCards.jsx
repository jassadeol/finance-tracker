import { ArrowUpRight, ArrowDownRight, Wallet, TrendingUp, Landmark, CreditCard } from "lucide-react";
import { fmt } from "@/lib/api";

const Card = ({ label, value, sub, color, icon: Icon, testid, danger }) => (
  <div
    data-testid={testid}
    className="bg-white border border-stone-200 rounded-xl p-5 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all"
  >
    <div className="flex items-center justify-between">
      <span className="text-[10px] uppercase tracking-[0.12em] text-stone-400 font-medium">{label}</span>
      <div className="w-7 h-7 rounded-md flex items-center justify-center" style={{ background: color + "22" }}>
        <Icon className="w-4 h-4" style={{ color }} strokeWidth={1.8} />
      </div>
    </div>
    <div className={`font-mono text-2xl sm:text-3xl font-semibold tracking-tight mt-3 ${danger ? "text-[#E07A5F]" : "text-stone-900"}`}>
      {fmt(value)}
    </div>
    {sub && <div className="text-xs text-stone-400 mt-1">{sub}</div>}
  </div>
);

export default function SummaryCards({ dash }) {
  const d = dash || {};
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4" data-testid="summary-cards">
      <Card testid="card-savings" label="Savings" value={d.current_savings} color="#84A98C" icon={Landmark} sub="Cash on hand" />
      <Card testid="card-investments" label="Investments" value={d.total_investments} color="#3D5A80" icon={TrendingUp}
        sub={d.uninvested_cash ? `${fmt(d.uninvested_cash)} uninvested` : "Across platforms"} />
      <Card testid="card-debt" label="Total Debt" value={d.total_debt} color="#E07A5F" icon={CreditCard} danger sub="Loans & cards" />
      <Card testid="card-cashflow" label="Cash Flow" value={d.cash_flow} color="#F4A261" icon={Wallet}
        sub={`In ${fmt(d.monthly_income)} · Out ${fmt(d.monthly_spending)}`} />
    </div>
  );
}
