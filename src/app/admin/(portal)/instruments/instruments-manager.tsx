"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Field, Select } from "@/components/ui/input";

type Instrument = { symbol: string; name: string; assetClass: string; basePrice: string; decimals: number; enabled: boolean };

const CLASSES = ["crypto","stocks","forex","commodities","bonds","indices"] as const;

export function InstrumentsManager({ initial }: { initial: Instrument[] }) {
  const router = useRouter();
  const [rows, setRows] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [form, setForm] = useState({ symbol:"", name:"", assetClass:"crypto", basePrice:"", decimals:2, enabled:true });

  async function run(key: string, fn: () => Promise<void>) {
    setBusy(key); setMsg(null);
    try { await fn(); router.refresh(); } catch (e: any) { setMsg(e?.message || "Action failed"); } finally { setBusy(null); }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    await run("save", async () => {
      const res = await fetch("/api/admin/instruments", { method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify({ ...form, symbol: form.symbol.trim().toUpperCase(), basePrice: Number(form.basePrice), decimals: Number(form.decimals) }) });
      const j = await res.json().catch(()=>({}));
      if (!res.ok) throw new Error(j.error || "Failed to save instrument");
      setMsg(`Saved ${form.symbol.toUpperCase()}.`);
      setForm({ symbol:"", name:"", assetClass:"crypto", basePrice:"", decimals:2, enabled:true });
    });
  }
  async function toggle(r: Instrument) {
    await run(`toggle-${r.symbol}`, async () => {
      const res = await fetch("/api/admin/instruments", { method:"PATCH", headers:{"Content-Type":"application/json"}, body: JSON.stringify({ symbol:r.symbol, enabled: !r.enabled }) });
      const j = await res.json().catch(()=>({}));
      if (!res.ok) throw new Error(j.error || "Failed");
      setRows((prev)=>prev.map(x=>x.symbol===r.symbol?{...x, enabled:!x.enabled}:x));
    });
  }
  async function remove(symbol: string) {
    if (!confirm(`Delete instrument ${symbol}?`)) return;
    await run(`del-${symbol}`, async () => {
      const res = await fetch("/api/admin/instruments", { method:"DELETE", headers:{"Content-Type":"application/json"}, body: JSON.stringify({ symbol }) });
      const j = await res.json().catch(()=>({}));
      if (!res.ok) throw new Error(j.error || "Failed");
      setRows((prev)=>prev.filter(x=>x.symbol!==symbol));
    });
  }

  return (
    <div className="space-y-4">
      {msg && <div className="rounded-xl border border-line bg-ink-2/50 px-4 py-3 text-[0.8rem] text-soft">{msg}</div>}
      <Card>
        <CardHeader title="Add / update instrument" subtitle="Create a symbol or update an existing one by symbol." />
        <CardBody>
          <form onSubmit={save} className="grid gap-2 sm:grid-cols-2 xl:grid-cols-6">
            <Field label="Symbol" value={form.symbol} onChange={(e)=>setForm({...form,symbol:e.target.value})} placeholder="BTC" required />
            <Field label="Name" value={form.name} onChange={(e)=>setForm({...form,name:e.target.value})} placeholder="Bitcoin" required />
            <label className="block text-[0.72rem] font-medium text-soft">Asset class
              <select className="mt-1 h-10 w-full rounded-xl border border-line bg-ink-2/60 px-3 text-[0.82rem] text-fg" value={form.assetClass} onChange={(e)=>setForm({...form,assetClass:e.target.value})}>
                {CLASSES.map((c)=><option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <Field label="Base price" type="number" step="any" value={form.basePrice} onChange={(e)=>setForm({...form,basePrice:e.target.value})} required />
            <Field label="Decimals" type="number" value={String(form.decimals)} onChange={(e)=>setForm({...form,decimals:Number(e.target.value)})} />
            <div className="flex items-end gap-2">
              <label className="flex items-center gap-2 pb-2 text-[0.74rem] text-soft"><input type="checkbox" checked={form.enabled} onChange={(e)=>setForm({...form,enabled:e.target.checked})}/>Enabled</label>
              <Button type="submit" size="sm" loading={busy==="save"} className="ml-auto">Save</Button>
            </div>
          </form>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Instruments" subtitle={`${rows.length} configured`} />
        <CardBody className="px-0 pb-0">
          {rows.length===0 ? <p className="px-5 pb-6 text-[0.82rem] text-muted">No instruments configured.</p> : (
            <div className="min-w-0 max-w-full overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-[0.76rem]">
                <thead className="border-b border-line/70 text-[0.66rem] uppercase tracking-[0.12em] text-muted">
                  <tr><th className="px-5 py-3">Symbol</th><th className="px-5 py-3">Name</th><th className="px-5 py-3">Class</th><th className="px-5 py-3">Base price</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">Actions</th></tr>
                </thead>
                <tbody className="divide-y divide-line/50">
                  {rows.map((r)=> (
                    <tr key={r.symbol} className="text-soft">
                      <td className="px-5 py-3 font-mono font-semibold text-fg">{r.symbol}</td>
                      <td className="px-5 py-3">{r.name}</td>
                      <td className="px-5 py-3 text-muted">{r.assetClass}</td>
                      <td className="px-5 py-3 tabular">{r.basePrice}</td>
                      <td className="px-5 py-3"><Badge tone={r.enabled?"teal":"neutral"} dot>{r.enabled?"Enabled":"Disabled"}</Badge></td>
                      <td className="px-5 py-3">
                        <div className="flex flex-wrap gap-2">
                          <Button size="sm" variant="secondary" loading={busy===`toggle-${r.symbol}`} onClick={()=>void toggle(r)}>{r.enabled?"Disable":"Enable"}</Button>
                          <Button size="sm" variant="ghost" onClick={()=>setForm({symbol:r.symbol,name:r.name,assetClass:r.assetClass,basePrice:String(r.basePrice),decimals:r.decimals,enabled:r.enabled})}>Edit</Button>
                          <Button size="sm" variant="danger" loading={busy===`del-${r.symbol}`} onClick={()=>void remove(r.symbol)}>Delete</Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
