"use client";

import { useCallback, useEffect, useState } from "react";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { formatDateTime } from "@/lib/utils";

type TicketSummary = {
  id: string;
  subject: string;
  status: string;
  createdAt: string;
};

type ThreadMessage = {
  id: string;
  authorType: "user" | "staff" | "system";
  body: string;
  createdAt: string;
};

type Thread = {
  ticket: TicketSummary;
  messages: ThreadMessage[];
};

const fieldClass =
  "w-full rounded-xl border border-line bg-ink-2/80 px-3 py-2 text-[0.8rem] text-fg placeholder:text-muted/70 focus:border-brand/60 focus:outline-none";

export function SupportTicketThread({
  tickets,
  initialId,
}: {
  tickets: TicketSummary[];
  initialId?: string;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(
    initialId && tickets.some((ticket) => ticket.id === initialId)
      ? initialId
      : (tickets[0]?.id ?? null),
  );
  const [thread, setThread] = useState<Thread | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (id: string) => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/support/tickets/${id}`, { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) {
        setError(data.error ?? "Could not load this ticket.");
        return;
      }
      setThread(data as Thread);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedId) void load(selectedId);
    else setThread(null);
  }, [selectedId, load]);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    if (!selectedId || !message.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/support/tickets/${selectedId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: message.trim() }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.ok === false) {
        setError(data.error ?? "Could not send your message.");
        return;
      }
      setMessage("");
      await load(selectedId);
    } catch {
      setError("Network error — please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader title="Your tickets" subtitle={`${tickets.length} total`} />
      <CardBody className="space-y-4">
        {tickets.length === 0 ? (
          <p className="py-6 text-center text-[0.8rem] text-muted">No support tickets yet.</p>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              {tickets.map((ticket) => (
                <button
                  key={ticket.id}
                  type="button"
                  onClick={() => setSelectedId(ticket.id)}
                  className={`rounded-xl border px-3 py-2 text-left transition-colors ${
                    selectedId === ticket.id
                      ? "border-brand/40 bg-brand/10"
                      : "border-line bg-ink-2/50 hover:border-line-2"
                  }`}
                >
                  <p className="max-w-full break-words text-[0.76rem] font-semibold text-fg">
                    {ticket.subject}
                  </p>
                  <p className="mt-0.5 text-[0.62rem] text-muted">
                    {formatDateTime(ticket.createdAt)}
                  </p>
                </button>
              ))}
            </div>

            {thread && (
              <div className="space-y-3 border-t border-line pt-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="min-w-0 flex-1 break-words text-[0.82rem] font-semibold text-fg">{thread.ticket.subject}</p>
                  <span className="shrink-0"><StatusBadge status={thread.ticket.status} /></span>
                </div>

                <div className="max-h-[300px] space-y-2 overflow-y-auto rounded-xl border border-line bg-ink-2/40 p-3">
                  {loading && <p className="text-[0.75rem] text-muted">Loading conversation…</p>}
                  {!loading && thread.messages.length === 0 && (
                    <p className="text-[0.75rem] text-muted">No messages yet.</p>
                  )}
                  {!loading &&
                    thread.messages.map((item) => (
                      <div
                        key={item.id}
                        className={`rounded-xl border px-3 py-2 ${
                          item.authorType === "staff"
                            ? "border-brand/25 bg-brand/[0.06]"
                            : "border-line bg-panel/50"
                        }`}
                      >
                        <p className="text-[0.64rem] font-semibold uppercase tracking-wide text-muted">
                          {item.authorType === "staff" ? "Support" : "You"} ·{" "}
                          {formatDateTime(item.createdAt)}
                        </p>
                        <p className="mt-1 whitespace-pre-wrap text-[0.78rem] leading-relaxed text-soft">
                          {item.body}
                        </p>
                      </div>
                    ))}
                </div>

                {error && <p className="text-[0.74rem] text-rose">{error}</p>}

                <form onSubmit={send} className="space-y-2">
                  <textarea
                    rows={3}
                    value={message}
                    onChange={(event) => setMessage(event.target.value)}
                    placeholder="Add a message…"
                    className={fieldClass}
                  />
                  <div className="flex justify-end">
                    <Button type="submit" size="sm" loading={busy} disabled={!message.trim()}>
                      Send message
                    </Button>
                  </div>
                </form>
              </div>
            )}
          </>
        )}
      </CardBody>
    </Card>
  );
}
