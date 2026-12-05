"use client";

import { useCallback, useEffect, useState } from "react";
import { ActionFeedback } from "@/components/admin/action-feedback";
import { AdminEmpty, AdminPageHeader } from "@/components/admin/admin-ui";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { formatDateTime, timeAgo } from "@/lib/utils";

export type SupportTicketSummary = {
  id: string;
  name: string;
  email: string;
  subject: string;
  status: string;
  priority: string;
  readAt: string | null;
  updatedAt: string;
  createdAt: string;
};

type TicketMessage = {
  id: string;
  authorType: "user" | "staff" | "system";
  body: string;
  internal: boolean;
  createdAt: string;
};

type TicketDetail = {
  ticket: SupportTicketSummary;
  messages: TicketMessage[];
};

type CannedReply = { id: string; title: string; body: string };

const fieldClass =
  "w-full rounded-xl border border-line bg-ink-2/80 px-3 py-2 text-[0.8rem] text-fg placeholder:text-muted/70 focus:border-brand/60 focus:outline-none";
const labelClass = "block text-[0.72rem] font-medium text-soft";

export function SupportTicketManager({ tickets }: { tickets: SupportTicketSummary[] }) {
  const action = useAdminAction();
  const [selectedId, setSelectedId] = useState<string | null>(tickets[0]?.id ?? null);
  const [detail, setDetail] = useState<TicketDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [canned, setCanned] = useState<CannedReply[]>([]);
  const [reply, setReply] = useState("");
  const [cannedId, setCannedId] = useState("");
  const [internal, setInternal] = useState(false);

  const loadTicket = useCallback(async (id: string) => {
    setLoading(true);
    try {
      const response = await fetch(`/api/admin/tickets/${id}`, { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (response.ok && data.ok) setDetail(data as TicketDetail);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedId) void loadTicket(selectedId);
    else setDetail(null);
  }, [selectedId, loadTicket]);

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/admin/tickets/canned", { cache: "no-store" })
      .then((response) => response.json())
      .then((data) => {
        if (!cancelled && data?.ok && Array.isArray(data.replies)) setCanned(data.replies);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  function chooseCanned(id: string) {
    setCannedId(id);
    const item = canned.find((entry) => entry.id === id);
    if (item) setReply(item.body);
  }

  function sendReply(event: React.FormEvent) {
    event.preventDefault();
    if (!selectedId || !reply.trim()) return;
    const body = reply.trim();
    void action.run(
      `/api/admin/tickets/${selectedId}/reply`,
      { method: "POST", body: JSON.stringify({ body, internal }) },
      {
        reason: `Reply to ticket ${selectedId}`,
        success: internal ? "Internal note added." : "Reply sent.",
        onSuccess: () => {
          setReply("");
          setCannedId("");
          setInternal(false);
          void loadTicket(selectedId);
        },
      },
    );
  }

  function markRead(read: boolean) {
    if (!selectedId) return;
    void action.run(
      `/api/admin/tickets/${selectedId}/read`,
      { method: "POST", body: JSON.stringify({ read }) },
      {
        success: read ? "Ticket marked as read." : "Ticket marked as unread.",
        onSuccess: () => void loadTicket(selectedId),
      },
    );
  }

  function removeMessage(messageId: string) {
    if (!selectedId || !window.confirm("Delete this message?")) return;
    void action.run(
      `/api/admin/tickets/${selectedId}/messages/${messageId}`,
      { method: "DELETE" },
      {
        reason: `Delete support message ${messageId}`,
        success: "Message deleted.",
        onSuccess: () => void loadTicket(selectedId),
      },
    );
  }

  function removeTicket() {
    if (!selectedId || !window.confirm("Delete this ticket and its messages?")) return;
    void action.run(
      `/api/admin/tickets/${selectedId}`,
      { method: "DELETE" },
      {
        reason: `Delete support ticket ${selectedId}`,
        success: "Ticket deleted.",
        onSuccess: () => setSelectedId(null),
      },
    );
  }

  const current = detail?.ticket ?? tickets.find((ticket) => ticket.id === selectedId) ?? null;

  return (
    <div className="space-y-5">
      <AdminPageHeader
        eyebrow="Support"
        title="Support tickets"
        description="Review requests, reply to clients, and manage ticket history."
      />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <Card>
          <CardHeader title="Tickets" subtitle={`${tickets.length} total`} />
          <CardBody className="px-0 pb-0">
            {tickets.length === 0 ? (
              <AdminEmpty
                icon="LifeBuoy"
                title="No support tickets"
                description="New requests will appear here."
              />
            ) : (
              <div className="divide-y divide-line/60">
                {tickets.map((ticket) => (
                  <button
                    key={ticket.id}
                    type="button"
                    onClick={() => setSelectedId(ticket.id)}
                    className={`block w-full px-5 py-3 text-left transition-colors hover:bg-white/[0.02] ${
                      selectedId === ticket.id ? "bg-white/[0.035]" : ""
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="min-w-0 break-words text-[0.82rem] font-semibold text-fg">
                            {ticket.subject}
                          </p>
                          {!ticket.readAt && <Badge tone="gold">Unread</Badge>}
                        </div>
                        <p className="mt-0.5 break-words text-[0.7rem] text-muted">
                          {ticket.name} · {ticket.email}
                        </p>
                        <p className="mt-0.5 text-[0.66rem] text-muted/70">
                          Updated {timeAgo(ticket.updatedAt)}
                        </p>
                      </div>
                      <span className="shrink-0"><StatusBadge status={ticket.status} /></span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title={current?.subject ?? "Ticket detail"}
            subtitle={current ? `${current.name} · ${current.email}` : "Select a ticket"}
            action={
              current && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => markRead(!current.readAt)}
                  >
                    <Icon name={current.readAt ? "EyeOff" : "CheckCheck"} size={13} />
                    {current.readAt ? "Mark unread" : "Mark read"}
                  </Button>
                  <Button type="button" size="sm" variant="danger" onClick={removeTicket}>
                    <Icon name="X" size={13} /> Delete ticket
                  </Button>
                </div>
              )
            }
          />
          <CardBody className="space-y-4">
            {!current ? (
              <p className="py-8 text-center text-[0.8rem] text-muted">
                Choose a ticket to view its conversation.
              </p>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-2 text-[0.7rem] text-muted">
                  <StatusBadge status={current.status} />
                  <Badge tone="neutral">{current.priority}</Badge>
                  <span>Created {formatDateTime(current.createdAt)}</span>
                </div>

                <div className="max-h-[320px] space-y-2 overflow-y-auto rounded-xl border border-line bg-ink-2/40 p-3">
                  {loading && <p className="text-[0.75rem] text-muted">Loading conversation…</p>}
                  {!loading && detail?.messages.length === 0 && (
                    <p className="text-[0.75rem] text-muted">No messages yet.</p>
                  )}
                  {!loading &&
                    detail?.messages.map((message) => (
                      <div
                        key={message.id}
                        className={`rounded-xl border px-3 py-2 ${
                          message.internal
                            ? "border-amber-400/30 bg-amber-400/[0.07]"
                            : message.authorType === "staff"
                              ? "border-brand/25 bg-brand/[0.06]"
                              : "border-line bg-panel/50"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[0.68rem] font-semibold uppercase tracking-wide text-muted">
                            {message.authorType}
                            {message.internal ? " · internal" : ""}
                          </p>
                          <div className="flex items-center gap-2">
                            <span className="text-[0.64rem] text-muted/70">
                              {formatDateTime(message.createdAt)}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeMessage(message.id)}
                              className="text-muted transition-colors hover:text-rose"
                              aria-label="Delete message"
                            >
                              <Icon name="X" size={13} />
                            </button>
                          </div>
                        </div>
                        <p className="mt-1 whitespace-pre-wrap text-[0.78rem] leading-relaxed text-soft">
                          {message.body}
                        </p>
                      </div>
                    ))}
                </div>

                <form onSubmit={sendReply} className="space-y-3 border-t border-line pt-4">
                  <p className="text-[0.78rem] font-semibold text-fg">Reply</p>
                  {canned.length > 0 && (
                    <div>
                      <label htmlFor="canned-reply" className={labelClass}>
                        Saved reply
                      </label>
                      <select
                        id="canned-reply"
                        value={cannedId}
                        onChange={(event) => chooseCanned(event.target.value)}
                        className={fieldClass}
                      >
                        <option value="">Choose a saved reply…</option>
                        {canned.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div>
                    <label htmlFor="ticket-reply" className={labelClass}>
                      Message
                    </label>
                    <textarea
                      id="ticket-reply"
                      rows={4}
                      maxLength={5000}
                      value={reply}
                      onChange={(event) => setReply(event.target.value)}
                      className={fieldClass}
                      placeholder="Write a reply…"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-[0.76rem] text-soft">
                    <input
                      type="checkbox"
                      checked={internal}
                      onChange={(event) => setInternal(event.target.checked)}
                      className="h-4 w-4 rounded border-line bg-ink-2"
                    />
                    Internal note — not visible to the client
                  </label>
                  <div className="flex justify-end">
                    <Button type="submit" size="sm" loading={action.busy} disabled={!reply.trim()}>
                      <Icon name="Send" size={13} /> Send reply
                    </Button>
                  </div>
                  <ActionFeedback action={action} />
                </form>
              </>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
