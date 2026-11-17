"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
export function CopySubscribeForm({ leaderId, min }: { leaderId: string; min: number }) {
  const router = useRouter(); const [amount,setAmount]=useState(String(Math.max(min,100))); const [msg,setMsg]=useState<string|null>(null); const [err,setErr]=useState<string|null>(null); const [pending,start]=useTransition();
  function submit(){ setMsg(null); setErr(null); start(async()=>{ const res=await fetch('/api/copy/subscribe',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({leaderId,amount:Number(amount)})}); const json=await res.json().catch(()=>({})); if(!res.ok){setErr(json.error||'Could not subscribe.');return;} setMsg('Now copying this leader (demo).'); router.refresh(); }); }
  return <div className="space-y-2">{err&&<p className="text-[0.7rem] text-rose">{err}</p>}{msg&&<p className="text-[0.7rem] text-teal">{msg}</p>}<div className="flex gap-2"><input type="number" min={min} value={amount} onChange={(e)=>setAmount(e.target.value)} className="h-9 flex-1 rounded-lg border border-line bg-ink-2/80 px-3 text-[0.78rem] text-white focus:border-brand/60 focus:outline-none" /><Button type="button" size="sm" onClick={submit} loading={pending}>Copy</Button></div></div>;
}
