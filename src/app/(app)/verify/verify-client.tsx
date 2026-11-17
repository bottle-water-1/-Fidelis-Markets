"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Field, Select } from "@/components/ui/input";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";
import type { KycApplicationRecord } from "@/lib/kyc";

const STEPS = [
  { id: 1, title: "Personal information", icon: "UserCog" },
  { id: 2, title: "Address details", icon: "Globe" },
  { id: 3, title: "Identity documents", icon: "Fingerprint" },
] as const;

const DOC_TYPES = [
  { value: "passport", label: "Passport (single page)" },
  { value: "national_id", label: "National ID card (front & back)" },
  { value: "drivers_license", label: "Driver's licence (front & back)" },
] as const;

function statusTone(status: string) {
  if (status === "approved") return "teal" as const;
  if (status === "submitted" || status === "in_review") return "brand" as const;
  if (status === "rejected") return "rose" as const;
  return "neutral" as const;
}

function statusLabel(status: string) {
  const map: Record<string, string> = {
    not_started: "Not started",
    draft: "Draft",
    submitted: "Submitted",
    in_review: "In review",
    approved: "Verified",
    rejected: "Action required",
  };
  return map[status] ?? status;
}

export function VerifyClient({
  userEmail,
  initialApplication,
}: {
  userEmail: string;
  initialApplication: KycApplicationRecord | null;
}) {
  const router = useRouter();
  const [application, setApplication] = useState(initialApplication);
  const [step, setStep] = useState(1);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    firstName: initialApplication?.firstName ?? "",
    lastName: initialApplication?.lastName ?? "",
    email: initialApplication?.email ?? userEmail,
    phone: initialApplication?.phone ?? "",
    dob: initialApplication?.dob ?? "",
    socialHandle: initialApplication?.socialHandle ?? "",
    addressLine1: initialApplication?.addressLine1 ?? "",
    addressLine2: initialApplication?.addressLine2 ?? "",
    city: initialApplication?.city ?? "",
    state: initialApplication?.state ?? "",
    country: initialApplication?.country ?? "",
    nationality: initialApplication?.nationality ?? "",
    documentType: (initialApplication?.documentType ?? "passport") as "passport" | "national_id" | "drivers_license",
    confirmAccuracy: false,
  });
  const [front, setFront] = useState<File | null>(null);
  const [back, setBack] = useState<File | null>(null);

  const status = application?.status ?? "not_started";
  const locked = status === "submitted" || status === "in_review" || status === "approved";

  const canContinue = useMemo(() => {
    if (step === 1) {
      return (
        form.firstName.trim().length >= 2 &&
        form.lastName.trim().length >= 2 &&
        /\S+@\S+\.\S+/.test(form.email) &&
        form.phone.trim().length >= 6 &&
        /^\d{4}-\d{2}-\d{2}$/.test(form.dob)
      );
    }
    if (step === 2) {
      return (
        form.addressLine1.trim().length >= 4 &&
        form.city.trim().length >= 2 &&
        form.country.trim().length >= 2 &&
        form.nationality.trim().length >= 2
      );
    }
    const needsBack = form.documentType !== "passport";
    return Boolean(front) && (!needsBack || Boolean(back)) && form.confirmAccuracy;
  }, [step, form, front, back]);

  async function submit() {
    setError(null);
    const body = new FormData();
    Object.entries(form).forEach(([key, value]) => {
      if (key === "confirmAccuracy") body.set(key, value ? "true" : "false");
      else body.set(key, String(value ?? ""));
    });
    if (front) body.set("documentFront", front);
    if (back) body.set("documentBack", back);

    startTransition(async () => {
      try {
        const response = await fetch("/api/kyc", { method: "POST", body });
        const json = await response.json().catch(() => ({}));
        if (!response.ok) {
          setError(json.error ?? "Could not submit your application.");
          return;
        }
        setApplication(json.application);
        setStep(1);
        router.refresh();
      } catch {
        setError("Network error. Please try again.");
      }
    });
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="brand">Compliance</Badge>
            <Badge tone={statusTone(status)} dot>
              {statusLabel(status)}
            </Badge>
          </div>
          <h1 className="mt-3 font-display text-[1.75rem] font-extrabold tracking-tight text-white sm:text-[2.05rem]">
            Identity verification
          </h1>
          <p className="mt-1 max-w-2xl text-[0.85rem] text-muted">
            Complete a short KYC review to unlock funding and withdrawals. In this demo, documents are
            stored securely and reviewed by staff from the back office.
          </p>
        </div>
        {application?.resubmissionCount ? (
          <Badge tone="neutral">Resubmission #{application.resubmissionCount}</Badge>
        ) : null}
      </div>

      {status === "approved" && (
        <Card className="border-teal/30 bg-teal/[0.06]">
          <CardBody className="flex items-start gap-3 py-4">
            <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-teal/15 text-teal ring-1 ring-teal/25">
              <Icon name="ShieldCheck" size={18} />
            </span>
            <div>
              <p className="text-[0.9rem] font-semibold text-white">Identity verified</p>
              <p className="mt-0.5 text-[0.78rem] text-soft">
                Your account is cleared for funding, withdrawals and other gated features. If your
                details change, contact support for assistance.
              </p>
            </div>
          </CardBody>
        </Card>
      )}

      {(status === "submitted" || status === "in_review") && (
        <Card className="border-brand/30 bg-brand/[0.06]">
          <CardBody className="flex items-start gap-3 py-4">
            <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand/15 text-brand-soft ring-1 ring-brand/25">
              <Icon name="Clock" size={18} />
            </span>
            <div>
              <p className="text-[0.9rem] font-semibold text-white">Application under review</p>
              <p className="mt-0.5 text-[0.78rem] text-soft">
                Our compliance team is reviewing your submission. You will see the outcome here once a
                decision is made. Submitted {application?.submittedAt ? new Date(application.submittedAt).toLocaleString() : "recently"}.
              </p>
            </div>
          </CardBody>
        </Card>
      )}

      {status === "rejected" && (
        <Card className="border-rose/30 bg-rose/[0.06]">
          <CardBody className="flex items-start gap-3 py-4">
            <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-rose/15 text-rose ring-1 ring-rose/25">
              <Icon name="AlertCircle" size={18} />
            </span>
            <div>
              <p className="text-[0.9rem] font-semibold text-white">Action required</p>
              <p className="mt-0.5 text-[0.78rem] text-soft">
                {application?.decisionReason || "Please review the information below and resubmit."}
              </p>
            </div>
          </CardBody>
        </Card>
      )}

      {!locked && (
        <Card>
          <CardHeader
            title="Verification form"
            subtitle={`Step ${step} of 3 — ${STEPS[step - 1]?.title}`}
            action={
              <div className="flex gap-1.5">
                {STEPS.map((s) => (
                  <span
                    key={s.id}
                    className={cn(
                      "grid h-7 w-7 place-items-center rounded-lg text-[0.68rem] font-bold",
                      step === s.id
                        ? "bg-brand/15 text-brand-soft ring-1 ring-brand/30"
                        : step > s.id
                          ? "bg-teal/15 text-teal ring-1 ring-teal/25"
                          : "border border-line text-muted",
                    )}
                  >
                    {step > s.id ? <Icon name="Check" size={12} /> : s.id}
                  </span>
                ))}
              </div>
            }
          />
          <CardBody className="space-y-5">
            {error && (
              <div className="rounded-xl border border-rose/30 bg-rose/10 px-4 py-3 text-[0.8rem] text-rose">
                {error}
              </div>
            )}

            {step === 1 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="First name" value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} placeholder="Jane" required />
                <Field label="Last name" value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} placeholder="Doe" required />
                <Field label="Email address" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
                <Field label="Phone number" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+1 555 000 0000" required />
                <Field label="Date of birth" type="date" value={form.dob} onChange={(e) => setForm({ ...form, dob: e.target.value })} hint="Must match your identity document." required />
                <Field label="Social handle (optional)" value={form.socialHandle} onChange={(e) => setForm({ ...form, socialHandle: e.target.value })} placeholder="@username" />
                <div className="sm:col-span-2 rounded-xl border border-gold/20 bg-gold/[0.05] p-3 text-[0.74rem] leading-relaxed text-gold/90">
                  Enter your details exactly as they appear on your identity document. Information cannot
                  be edited while an application is under review.
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Field label="Street address" value={form.addressLine1} onChange={(e) => setForm({ ...form, addressLine1: e.target.value })} placeholder="123 Market Street" required />
                </div>
                <div className="sm:col-span-2">
                  <Field label="Address line 2 (optional)" value={form.addressLine2} onChange={(e) => setForm({ ...form, addressLine2: e.target.value })} placeholder="Apartment, suite, unit" />
                </div>
                <Field label="City" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} required />
                <Field label="State / Province" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
                <Field label="Country of residence" value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} required />
                <Field label="Nationality" value={form.nationality} onChange={(e) => setForm({ ...form, nationality: e.target.value })} required />
              </div>
            )}

            {step === 3 && (
              <div className="space-y-4">
                <Select
                  label="Document type"
                  name="documentType"
                  value={form.documentType}
                  hint="Passport needs one image. National ID and driver’s licence need front and back."
                  onChange={(e) => setForm({ ...form, documentType: e.target.value as typeof form.documentType })}
                >
                  {DOC_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </Select>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-[0.78rem] font-medium text-soft">
                      {form.documentType === "passport" ? "Document image / PDF" : "Front of document"}
                    </label>
                    <input
                      type="file"
                      accept=".pdf,image/png,image/jpeg,image/webp"
                      onChange={(e) => setFront(e.target.files?.[0] ?? null)}
                      className="block w-full rounded-xl border border-line bg-ink-2/80 px-3 py-2.5 text-[0.8rem] text-soft file:mr-3 file:rounded-lg file:border-0 file:bg-brand/15 file:px-3 file:py-1.5 file:text-[0.72rem] file:font-semibold file:text-brand-soft"
                    />
                    {front && <p className="mt-1 text-[0.68rem] text-muted">{front.name} · {(front.size / 1024 / 1024).toFixed(2)} MB</p>}
                  </div>
                  {form.documentType !== "passport" && (
                    <div>
                      <label className="mb-1.5 block text-[0.78rem] font-medium text-soft">Back of document</label>
                      <input
                        type="file"
                        accept=".pdf,image/png,image/jpeg,image/webp"
                        onChange={(e) => setBack(e.target.files?.[0] ?? null)}
                        className="block w-full rounded-xl border border-line bg-ink-2/80 px-3 py-2.5 text-[0.8rem] text-soft file:mr-3 file:rounded-lg file:border-0 file:bg-brand/15 file:px-3 file:py-1.5 file:text-[0.72rem] file:font-semibold file:text-brand-soft"
                      />
                      {back && <p className="mt-1 text-[0.68rem] text-muted">{back.name} · {(back.size / 1024 / 1024).toFixed(2)} MB</p>}
                    </div>
                  )}
                </div>

                <ul className="space-y-1.5 rounded-xl border border-line bg-ink-2/50 p-4 text-[0.74rem] text-muted">
                  {[
                    "Upload a clear, uncropped image or PDF (max 25 MB each).",
                    "Details must be readable and match the information entered above.",
                    "Documents are stored in a private bucket and reviewed by compliance staff only.",
                    "This is a demo verification flow — not legally valid identity screening.",
                  ].map((item) => (
                    <li key={item} className="flex gap-2">
                      <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-brand/70" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>

                <label className="flex cursor-pointer items-start gap-2.5 text-[0.8rem] text-soft">
                  <input
                    type="checkbox"
                    checked={form.confirmAccuracy}
                    onChange={(e) => setForm({ ...form, confirmAccuracy: e.target.checked })}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-line-2 bg-ink-2 accent-[#4f8cff]"
                  />
                  <span>I confirm this information is accurate and matches my supporting documents.</span>
                </label>
              </div>
            )}

            <div className="flex flex-col-reverse gap-2 border-t border-line/70 pt-4 sm:flex-row sm:items-center sm:justify-between">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setStep((s) => Math.max(1, s - 1))}
                disabled={step === 1 || pending}
              >
                <Icon name="ArrowRight" size={15} className="rotate-180" /> Back
              </Button>
              <div className="flex gap-2">
                {step < 3 ? (
                  <Button type="button" onClick={() => setStep((s) => s + 1)} disabled={!canContinue}>
                    Continue <Icon name="ArrowRight" size={15} />
                  </Button>
                ) : (
                  <Button type="button" onClick={submit} loading={pending} disabled={!canContinue || pending}>
                    <Icon name="ShieldCheck" size={15} /> Submit for review
                  </Button>
                )}
              </div>
            </div>
          </CardBody>
        </Card>
      )}

      {application && application.documents.length > 0 && (
        <Card>
          <CardHeader title="Submitted documents" subtitle="Files attached to your current application" />
          <CardBody className="grid gap-2 sm:grid-cols-2">
            {application.documents.map((doc) => (
              <div key={doc.id} className="flex items-center gap-3 rounded-xl border border-line bg-ink-2/60 p-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand/10 text-brand-soft ring-1 ring-brand/20">
                  <Icon name="FileText" size={16} />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[0.78rem] font-semibold text-white">{doc.fileName}</p>
                  <p className="text-[0.66rem] text-muted">
                    {doc.kind.replace(/_/g, " ")} · {doc.side} · {(doc.sizeBytes / 1024).toFixed(0)} KB
                  </p>
                </div>
              </div>
            ))}
          </CardBody>
        </Card>
      )}
    </div>
  );
}
