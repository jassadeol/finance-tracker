import { useEffect, useState } from "react";
import { Wallet, TrendingUp, PiggyBank, Receipt, Target, LayoutDashboard, Inbox } from "lucide-react";
import api, { fmt } from "@/lib/api";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import SummaryCards from "@/components/SummaryCards";
import BudgetSlider from "@/components/BudgetSlider";
import UploadStatement from "@/components/UploadStatement";
import SpendingBreakdown from "@/components/SpendingBreakdown";
import DebtTracker from "@/components/DebtTracker";
import Investments from "@/components/Investments";
import Projections from "@/components/Projections";
import Retirement from "@/components/Retirement";
import AddTransaction from "@/components/AddTransaction";
import Settings from "@/components/Settings";
import Backlog from "@/components/Backlog";

const PERIODS = [
  { v: "daily", label: "Day" },
  { v: "weekly", label: "Week" },
  { v: "monthly", label: "Month" },
  { v: "annual", label: "Year" },
  { v: "all", label: "All" },
];

export default function Dashboard() {
  const [dash, setDash] = useState(null);
  const [period, setPeriod] = useState("monthly");
  const [refreshKey, setRefreshKey] = useState(0);
  const refresh = () => setRefreshKey((k) => k + 1);

  useEffect(() => {
    api.get(`/dashboard?period=${period}`).then((r) => setDash(r.data)).catch(() => {});
  }, [refreshKey, period]);

  return (
    <div className="relative z-10 min-h-screen">
      <nav className="sticky top-0 z-30 backdrop-blur-xl bg-white/85 border-b border-stone-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5" data-testid="app-logo">
            <div className="w-9 h-9 rounded-lg flex items-center justify-center" style={{ background: "#84A98C" }}>
              <Wallet className="w-5 h-5 text-white" strokeWidth={1.8} />
            </div>
            <div>
              <div className="font-head font-semibold text-stone-900 leading-none">Meridian</div>
              <div className="text-[10px] uppercase tracking-[0.15em] text-stone-400 mt-0.5">Wealth Console</div>
            </div>
          </div>
          {dash && (
            <div className="flex items-center gap-4">
              <div className="text-right" data-testid="nav-networth">
                <div className="text-[10px] uppercase tracking-[0.12em] text-stone-400">Net Worth</div>
                <div className="font-mono text-xl font-semibold text-stone-900 leading-none mt-0.5">{fmt(dash.net_worth)}</div>
              </div>
              <Settings onChange={refresh} />
            </div>
          )}
        </div>
      </nav>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 fade-in">
        <div className="mb-7 flex items-end justify-between flex-wrap gap-4">
          <div>
            <h1 className="text-3xl sm:text-4xl font-medium tracking-tight text-stone-900">Your money, mapped.</h1>
            <p className="text-stone-500 mt-1.5 text-sm md:text-base">Track income, budget allocation, spending and long-term growth — all in one calm place.</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center bg-white border border-stone-200 rounded-xl p-1" data-testid="period-toggle">
              {PERIODS.map((p) => (
                <button key={p.v} data-testid={`period-${p.v}`} onClick={() => setPeriod(p.v)}
                  className={`text-xs font-medium px-3 py-1.5 rounded-lg transition-all ${
                    period === p.v ? "bg-stone-900 text-white" : "text-stone-500 hover:text-stone-800"
                  }`}>
                  {p.label}
                </button>
              ))}
            </div>
            <AddTransaction onAdded={refresh} />
          </div>
        </div>

        <SummaryCards dash={dash} />

        <Tabs defaultValue="overview" className="mt-8">
          <TabsList className="bg-white border border-stone-200 p-1 rounded-xl flex flex-wrap h-auto gap-1" data-testid="main-tabs">
            <TabTrigger v="overview" icon={LayoutDashboard} label="Overview" />
            <TabTrigger v="spending" icon={Receipt} label="Spending" />
            <TabsTrigger value="backlog" data-testid="tab-backlog"
              className="data-[state=active]:bg-stone-900 data-[state=active]:text-white rounded-lg px-3.5 py-2 text-sm font-medium text-stone-600 flex items-center gap-2 transition-all">
              <Inbox className="w-4 h-4" strokeWidth={1.7} />
              Backlog
              {dash?.uncategorized_count > 0 && (
                <span data-testid="backlog-badge" className="ml-0.5 text-[10px] font-mono bg-[#F4A261] text-white rounded-full px-1.5 py-0.5 leading-none">{dash.uncategorized_count}</span>
              )}
            </TabsTrigger>
            <TabTrigger v="debt" icon={Wallet} label="Debt" />
            <TabTrigger v="investments" icon={TrendingUp} label="Investments" />
            <TabTrigger v="projections" icon={PiggyBank} label="Projections" />
            <TabTrigger v="retirement" icon={Target} label="Retirement" />
          </TabsList>

          <TabsContent value="overview" className="mt-6 space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2"><BudgetSlider period={period} onChange={refresh} /></div>
              <div><UploadStatement onUploaded={refresh} /></div>
            </div>
            <SpendingBreakdown key="overview-breakdown" refreshKey={refreshKey} period={period} onChange={refresh} compact />
          </TabsContent>

          <TabsContent value="spending" className="mt-6">
            <SpendingBreakdown key="spending-breakdown" refreshKey={refreshKey} period={period} onChange={refresh} />
          </TabsContent>
          <TabsContent value="backlog" className="mt-6"><Backlog key={`b-${refreshKey}`} onChange={refresh} /></TabsContent>
          <TabsContent value="debt" className="mt-6"><DebtTracker onChange={refresh} /></TabsContent>
          <TabsContent value="investments" className="mt-6"><Investments onChange={refresh} /></TabsContent>
          <TabsContent value="projections" className="mt-6"><Projections refreshKey={refreshKey} /></TabsContent>
          <TabsContent value="retirement" className="mt-6"><Retirement dash={dash} onChange={refresh} /></TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

function TabTrigger({ v, icon: Icon, label }) {
  return (
    <TabsTrigger
      value={v}
      data-testid={`tab-${v}`}
      className="data-[state=active]:bg-stone-900 data-[state=active]:text-white rounded-lg px-3.5 py-2 text-sm font-medium text-stone-600 flex items-center gap-2 transition-all"
    >
      <Icon className="w-4 h-4" strokeWidth={1.7} />
      {label}
    </TabsTrigger>
  );
}
