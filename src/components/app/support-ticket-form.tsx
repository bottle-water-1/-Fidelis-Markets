"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function SupportTicketForm({ defaultName, defaultEmail }: { defaultName: string; defaultEmail: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string|null>(null);
  const [msg, setMsg] = useState<string|null>(null);
  const [form, setForm] = useState({ name: defaultName, email: defaultEmail, subject: "", message: "" });
  const cls = "h-10 w-full rounded-xl border border-line bg-ink-2/80 px-3 text-[0.82rem] text-white focus:border-brand/60 focus:outline-none";
  function submit(e: React.FormEvent){ e.preventDefault(); setErr(null); setMsg(null); start(async()=>{ const res = await fetch("/api/support/tickets",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(form)}); const json=await res.json().catch(()=>({})); if(!res.ok){setErr(json.error||"Could not submit ticket.");return;} setMsg("Ticket submitted successfully."); setForm((f)=>({...f,subject:"",message:""})); router.refresh(); }); }
  return <form onSubmit={submit} className="space-y-3">{err&&<p className="text-[0.74rem] text-rose">{err}</p>}{msg&&<p className="text-[0.74rem] text-teal">{msg}</p>}<div className="grid gap-3 sm:grid-cols-2"><input className={cls} placeholder="Name" value={form.name} onChange={(e)=>setForm({...form,name:e.target.value})} /><input className={cls} placeholder="Email" value={form.email} onChange={(e)=>setForm({...form,email:e.target.value})} /></div><input className={cls} placeholder="Subject" value={form.subject} onChange={(e)=>setForm({...form,subject:e.target.value})} /><textarea className={`${cls} h-28 py-2`} placeholder="Message (max 2000 chars)" value={form.message} onChange={(e)=>setForm({...form,message:e.target.value})} /><Button type="submit" loading={pending}>Submit ticket</Button></form>;
}
