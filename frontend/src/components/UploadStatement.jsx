import { useState } from "react";
import { UploadCloud, FileText, Loader2, CheckCircle2 } from "lucide-react";
import api from "@/lib/api";
import { toast } from "sonner";

export default function UploadStatement({ onUploaded }) {
  const [account, setAccount] = useState("checking");
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState(null);

  const handleFile = async (file) => {
    if (!file) return;
    setBusy(true);
    setLast(null);
    const form = new FormData();
    form.append("file", file);
    try {
      const r = await api.post(`/upload-statement?account=${account}`, form, {
        headers: { "Content-Type": "multipart/form-data" },
        timeout: 120000,
      });
      setLast(r.data.count);
      toast.success(`Imported ${r.data.count} transactions`);
      onUploaded && onUploaded();
    } catch (e) {
      toast.error(e.response?.data?.detail || "Upload failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-white border border-stone-200 rounded-xl p-6 shadow-sm h-full" data-testid="upload-card">
      <h3 className="font-head text-lg font-medium text-stone-900 mb-1">Monthly Data Load</h3>
      <p className="text-xs text-stone-400 mb-4">Upload a PDF or CSV statement — auto-extracted & categorized locally (free, no account).</p>

      <div className="flex gap-2 mb-4">
        {["checking", "credit", "savings"].map((a) => (
          <button key={a} data-testid={`account-${a}`} onClick={() => setAccount(a)}
            className={`text-xs font-medium px-3 py-1.5 rounded-lg border capitalize transition-colors ${
              account === a ? "bg-stone-900 text-white border-stone-900" : "bg-white text-stone-500 border-stone-200 hover:border-stone-400"
            }`}>
            {a}
          </button>
        ))}
      </div>

      <label data-testid="upload-dropzone"
        className="flex flex-col items-center justify-center border-2 border-dashed border-stone-300 rounded-xl bg-stone-50 hover:bg-stone-100 transition-colors cursor-pointer py-8 px-4 text-center">
        {busy ? (
          <>
            <Loader2 className="w-8 h-8 text-[#84A98C] animate-spin mb-2" />
            <span className="text-sm text-stone-500">Reading your statement…</span>
          </>
        ) : last !== null ? (
          <>
            <CheckCircle2 className="w-8 h-8 text-[#84A98C] mb-2" />
            <span className="text-sm text-stone-600">{last} transactions imported</span>
            <span className="text-xs text-stone-400 mt-1">Upload another</span>
          </>
        ) : (
          <>
            <UploadCloud className="w-8 h-8 text-stone-400 mb-2" strokeWidth={1.5} />
            <span className="text-sm font-medium text-stone-600">Drop or click to upload</span>
            <span className="text-xs text-stone-400 mt-1 flex items-center gap-1"><FileText className="w-3 h-3" /> PDF or CSV · {account}</span>
          </>
        )}
        <input data-testid="upload-input" type="file" accept=".pdf,.csv" className="hidden" disabled={busy}
          onChange={(e) => handleFile(e.target.files[0])} />
      </label>
    </div>
  );
}
