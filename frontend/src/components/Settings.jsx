import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Settings as Cog, Plus, X, Trash2, Save, RotateCw } from "lucide-react";
import api, { fmt } from "@/lib/api";
import { toast } from "sonner";

export default function Settings({ onChange }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button data-testid="settings-btn" title="Settings"
          className="w-9 h-9 rounded-lg border border-stone-200 flex items-center justify-center text-stone-500 hover:text-stone-900 hover:border-stone-400 transition-colors">
          <Cog className="w-4.5 h-4.5" strokeWidth={1.7} />
        </button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto" data-testid="settings-dialog">
        <DialogHeader>
          <DialogTitle className="font-head">Global Settings</DialogTitle>
          <DialogDescription>Manage budget categories, transaction categories, and your income & bills.</DialogDescription>
        </DialogHeader>
        <Tabs defaultValue="budget" className="mt-2">
          <TabsList className="bg-stone-100 p-1 rounded-lg">
            <TabsTrigger value="budget" data-testid="settings-tab-budget" className="text-xs data-[state=active]:bg-white rounded-md px-3 py-1.5">Budget Categories</TabsTrigger>
            <TabsTrigger value="txn" data-testid="settings-tab-txn" className="text-xs data-[state=active]:bg-white rounded-md px-3 py-1.5">Transaction Categories</TabsTrigger>
            <TabsTrigger value="income" data-testid="settings-tab-income" className="text-xs data-[state=active]:bg-white rounded-md px-3 py-1.5">Income &amp; Bills</TabsTrigger>
          </TabsList>
          <TabsContent value="budget" className="mt-4"><BudgetCats onChange={onChange} /></TabsContent>
          <TabsContent value="txn" className="mt-4"><TxnCats onChange={onChange} /></TabsContent>
          <TabsContent value="income" className="mt-4"><IncomeBills onChange={onChange} /></TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

const COLORS = ["#84A98C", "#3D5A80", "#E07A5F", "#F4A261", "#6B9080", "#9C6644", "#52796F", "#BC6C25"];

function BudgetCats({ onChange }) {
  const [income, setIncome] = useState(5200);
  const [cats, setCats] = useState([]);
  useEffect(() => { api.get("/budget").then((r) => { setIncome(r.data.monthly_income); setCats(r.data.categories); }); }, []);

  const update = (i, k, v) => setCats((c) => c.map((x, idx) => (idx === i ? { ...x, [k]: v } : x)));
  const add = () => setCats((c) => [...c, { name: "New", color: COLORS[c.length % COLORS.length], target_pct: 0 }]);
  const remove = (i) => setCats((c) => c.filter((_, idx) => idx !== i));
  const save = async () => {
    const total = Math.round(cats.reduce((s, c) => s + Number(c.target_pct), 0));
    if (total !== 100) return toast.error(`Targets must total 100% (now ${total}%)`);
    await api.put("/budget", { monthly_income: Number(income), categories: cats.map((c) => ({ ...c, target_pct: Number(c.target_pct) })) });
    toast.success("Budget categories saved");
    onChange && onChange();
  };

  return (
    <div data-testid="budget-cats-editor">
      <p className="text-xs text-stone-400 mb-3">Add or remove the buckets your income is split into. Targets must total 100%.</p>
      <div className="space-y-2">
        {cats.map((c, i) => (
          <div key={i} className="flex items-center gap-2 p-2 border border-stone-100 rounded-lg">
            <input type="color" value={c.color} onChange={(e) => update(i, "color", e.target.value)} className="w-7 h-7 rounded border-0 bg-transparent cursor-pointer" />
            <input data-testid={`bcat-name-${i}`} value={c.name} onChange={(e) => update(i, "name", e.target.value)} className="flex-1 px-2 py-1.5 border border-stone-200 rounded-md text-sm" />
            <input data-testid={`bcat-pct-${i}`} type="number" value={c.target_pct} onChange={(e) => update(i, "target_pct", e.target.value)} className="w-16 px-2 py-1.5 border border-stone-200 rounded-md text-sm font-mono" />
            <span className="text-xs text-stone-400">%</span>
            <button data-testid={`bcat-del-${i}`} onClick={() => remove(i)} className="text-stone-300 hover:text-[#E07A5F]"><Trash2 className="w-4 h-4" /></button>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between mt-3">
        <button data-testid="bcat-add" onClick={add} className="flex items-center gap-1 text-xs font-medium text-stone-600 border border-stone-200 px-3 py-1.5 rounded-lg hover:border-stone-400"><Plus className="w-3.5 h-3.5" /> Add bucket</button>
        <button data-testid="bcat-save" onClick={save} className="flex items-center gap-1.5 text-xs font-medium bg-stone-900 text-white px-4 py-1.5 rounded-lg hover:bg-stone-700"><Save className="w-3.5 h-3.5" /> Save</button>
      </div>
    </div>
  );
}

function TxnCats({ onChange }) {
  const [map, setMap] = useState({});
  const [newCat, setNewCat] = useState("");
  const [newSub, setNewSub] = useState({});
  useEffect(() => { api.get("/categories").then((r) => setMap(r.data)); }, []);

  const addCat = () => { if (!newCat.trim()) return; setMap((m) => ({ ...m, [newCat.trim()]: [] })); setNewCat(""); };
  const removeCat = (cat) => setMap((m) => { const n = { ...m }; delete n[cat]; return n; });
  const removeSub = (cat, sub) => setMap((m) => ({ ...m, [cat]: m[cat].filter((s) => s !== sub) }));
  const addSub = (cat) => {
    const v = (newSub[cat] || "").trim();
    if (!v) return;
    setMap((m) => ({ ...m, [cat]: [...m[cat], v] }));
    setNewSub((s) => ({ ...s, [cat]: "" }));
  };
  const save = async () => { await api.put("/categories", map); toast.success("Categories saved"); onChange && onChange(); };

  return (
    <div data-testid="txn-cats-editor">
      <p className="text-xs text-stone-400 mb-3">These power the category dropdowns everywhere. Delete what you don't use.</p>
      <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
        {Object.entries(map).map(([cat, subs]) => (
          <div key={cat} className="border border-stone-100 rounded-lg p-3">
            <div className="flex items-center justify-between mb-2">
              <span className="font-medium text-sm text-stone-800">{cat}</span>
              <button data-testid={`tcat-del-${cat}`} onClick={() => removeCat(cat)} className="text-stone-300 hover:text-[#E07A5F]"><Trash2 className="w-4 h-4" /></button>
            </div>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {subs.map((sub) => (
                <span key={sub} className="inline-flex items-center gap-1 bg-stone-100 text-stone-600 text-xs px-2 py-1 rounded-md">
                  {sub}
                  <button data-testid={`tsub-del-${cat}-${sub}`} onClick={() => removeSub(cat, sub)} className="text-stone-400 hover:text-[#E07A5F]"><X className="w-3 h-3" /></button>
                </span>
              ))}
            </div>
            <div className="flex gap-1.5">
              <input value={newSub[cat] || ""} onChange={(e) => setNewSub((s) => ({ ...s, [cat]: e.target.value }))}
                onKeyDown={(e) => e.key === "Enter" && addSub(cat)} placeholder="Add subcategory"
                className="flex-1 px-2 py-1 border border-stone-200 rounded-md text-xs" data-testid={`tsub-input-${cat}`} />
              <button data-testid={`tsub-add-${cat}`} onClick={() => addSub(cat)} className="text-xs px-2 py-1 border border-stone-200 rounded-md hover:border-stone-400">Add</button>
            </div>
          </div>
        ))}
      </div>
      <div className="flex items-center gap-2 mt-3">
        <input data-testid="tcat-input" value={newCat} onChange={(e) => setNewCat(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addCat()} placeholder="New category name" className="flex-1 px-2 py-1.5 border border-stone-200 rounded-md text-sm" />
        <button data-testid="tcat-add" onClick={addCat} className="flex items-center gap-1 text-xs font-medium text-stone-600 border border-stone-200 px-3 py-1.5 rounded-lg hover:border-stone-400"><Plus className="w-3.5 h-3.5" /> Add</button>
        <button data-testid="tcat-save" onClick={save} className="flex items-center gap-1.5 text-xs font-medium bg-stone-900 text-white px-4 py-1.5 rounded-lg hover:bg-stone-700"><Save className="w-3.5 h-3.5" /> Save</button>
      </div>
    </div>
  );
}

const blankBill = () => ({ name: "", amount: "", type: "expense", frequency: "monthly", catsub: "Expenses||Rent" });

function IncomeBills({ onChange }) {
  const [items, setItems] = useState([]);
  const [cats, setCats] = useState({});
  const [f, setF] = useState(blankBill());

  const load = () => api.get("/recurring").then((r) => setItems(r.data));
  useEffect(() => { load(); api.get("/categories").then((r) => setCats(r.data)); }, []);

  const add = async () => {
    if (!f.name || !f.amount) return toast.error("Name and amount are required");
    let category = "Income", subcategory = "Other Income";
    if (f.type === "expense") [category, subcategory] = f.catsub.split("||");
    await api.post("/recurring", { name: f.name, amount: Number(f.amount), type: f.type, frequency: f.frequency, category, subcategory });
    toast.success(`${f.name} added & posted to this month`);
    setF(blankBill());
    load();
    onChange && onChange();
  };
  const post = async (it) => { await api.post(`/recurring/${it.id}/post`); toast.success(`Posted ${it.name}`); onChange && onChange(); };
  const remove = async (it) => { await api.delete(`/recurring/${it.id}`); load(); };

  const expenseCats = Object.entries(cats).filter(([c]) => c !== "Income");

  return (
    <div data-testid="income-bills-editor">
      <p className="text-xs text-stone-400 mb-3">Add income streams (freelance, gifts) and bills (rent, utilities) not on your statements. Each posts a transaction.</p>
      <div className="space-y-2 mb-4 max-h-48 overflow-y-auto pr-1">
        {items.map((it) => (
          <div key={it.id} data-testid={`bill-${it.id}`} className="flex items-center justify-between p-2.5 border border-stone-100 rounded-lg">
            <div>
              <div className="text-sm font-medium text-stone-800">{it.name} <span className={`text-[10px] ml-1 px-1.5 py-0.5 rounded ${it.type === "income" ? "bg-[#84A98C]/15 text-[#52796F]" : "bg-[#E07A5F]/15 text-[#9C6644]"}`}>{it.type}</span></div>
              <div className="text-[11px] text-stone-400 font-mono">{fmt(it.amount)} · {it.frequency}</div>
            </div>
            <div className="flex items-center gap-2">
              {it.frequency === "monthly" && <button data-testid={`bill-post-${it.id}`} onClick={() => post(it)} title="Post again this month" className="text-stone-400 hover:text-[#84A98C]"><RotateCw className="w-4 h-4" /></button>}
              <button data-testid={`bill-del-${it.id}`} onClick={() => remove(it)} className="text-stone-300 hover:text-[#E07A5F]"><Trash2 className="w-4 h-4" /></button>
            </div>
          </div>
        ))}
        {items.length === 0 && <p className="text-xs text-stone-400 text-center py-3">Nothing added yet.</p>}
      </div>
      <div className="grid grid-cols-2 gap-2 border-t border-stone-100 pt-3">
        <FL label="Name" req><input data-testid="bill-name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={binp} placeholder="Rent / Freelance" /></FL>
        <FL label="Amount" req><input data-testid="bill-amount" type="number" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} className={`${binp} font-mono`} placeholder="0.00" /></FL>
        <FL label="Type">
          <Select value={f.type} onValueChange={(v) => setF({ ...f, type: v })}>
            <SelectTrigger data-testid="bill-type" className="h-9"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="expense">Expense (bill)</SelectItem><SelectItem value="income">Income</SelectItem></SelectContent>
          </Select>
        </FL>
        <FL label="Frequency">
          <Select value={f.frequency} onValueChange={(v) => setF({ ...f, frequency: v })}>
            <SelectTrigger data-testid="bill-freq" className="h-9"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="monthly">Monthly</SelectItem><SelectItem value="one-time">One-time</SelectItem></SelectContent>
          </Select>
        </FL>
        {f.type === "expense" && (
          <div className="col-span-2">
            <FL label="Category">
              <Select value={f.catsub} onValueChange={(v) => setF({ ...f, catsub: v })}>
                <SelectTrigger data-testid="bill-category" className="h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {expenseCats.map(([cat, subs]) => subs.map((sub) => (<SelectItem key={`${cat}-${sub}`} value={`${cat}||${sub}`}>{cat} · {sub}</SelectItem>)))}
                </SelectContent>
              </Select>
            </FL>
          </div>
        )}
      </div>
      <button data-testid="bill-add" onClick={add} className="w-full mt-3 flex items-center justify-center gap-1.5 bg-stone-900 text-white py-2 rounded-lg text-sm font-medium hover:bg-stone-700"><Plus className="w-4 h-4" /> Add &amp; Post</button>
    </div>
  );
}

const binp = "w-full px-2.5 py-2 border border-stone-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#84A98C]";
const FL = ({ label, children, req }) => (
  <div>
    <label className="text-[11px] uppercase tracking-wider text-stone-400 font-medium">{label}{req && <span className="text-[#E07A5F] ml-0.5">*</span>}</label>
    <div className="mt-1">{children}</div>
  </div>
);
