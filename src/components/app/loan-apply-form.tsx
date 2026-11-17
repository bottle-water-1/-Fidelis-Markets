"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function LoanApplyForm() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [form, setForm] = useState({ amount: "1000", durationMonths: "12", facilityType: "Personal", monthlyIncome: "3000", purpose: "", acceptTerms: false });

  function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(null); setMsg(null);
    start(async () => {
      const res = await fetch("/api/loans", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, amount: Number(form.amount), durationMonths: Number(form.durationMonths), monthlyIncome: Number(form.monthlyIncome), acceptTerms: form.acceptTerms }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) { setErr(json.error || "Could not submit application."); return; }
      setMsg("Application submitted for review (demo).");
      setForm((f)=>({ ...f, purpose: "", acceptTerms: false }));
      router.refresh();
    });
  }

  const cls = "h-10 w-full rounded-xl border border-line bg-ink-2/80 px-3 text-[0.82rem] text-white focus:border-brand/60 focus:outline-none";
  return (
    <form onSubmit={submit} className="space-y-3 max-w-2xl">
      {err && <p className="text-[0.74rem] text-rose">{err}</p>}
      {msg && <p className="text-[0.74rem] text-teal">{msg}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 block"><span className="text-[0.7rem] text-muted">Loan amount (USD)</span><input className={cls} type="number" min={1000} value={form.amount} onChange={(e)=>setForm({...form, amount:e.target.value})} /></label>
        <label className="space-y-1 block"><span className="text-[0.7rem] text-muted">Duration (months)</span><input className={cls} type="number" min={1} max={120} value={form.durationMonths} onChange={(e)=>setForm({...form, durationMonths:e.target.value})} /></label>
        <label className="space-y-1 block"><span className="text-[0.7rem] text-muted">Credit facility type</span><input className={cls} value={form.facilityType} onChange={(e)=>setForm({...form, facilityType:e.target.value})} /></label>
        <label className="space-y-1 block"><span className="text-[0.7rem] text-muted">Monthly net income (USD)</span><input className={cls} type="number" min={0} value={form.monthlyIncome} onChange={(e)=>setForm({...form, monthlyIncome:e.target.value})} /></label>
      </div>
      <label className="space-y-1 block"><span className="text-[0.7rem] text-muted">Purpose (min 50 characters)</span><textarea className={`${cls} h-28 py-2`} value={form.purpose} onChange={(e)=>setForm({...form, purpose:e.target.value})} /></label>
      <label className="flex items-start gap-2 text-[0.76rem] text-muted"><input type="checkbox" checked={form.acceptTerms} onChange={(e)=>setForm({...form, acceptTerms:e.target.checked})} className="mt-1" /><span>I confirm the information is accurate and accept the demo credit terms.</span></label>
      <Button type="submit" loading={pending}>Submit application</Button>
    </form>
  );
}
