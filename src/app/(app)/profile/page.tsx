import type { Metadata } from "next";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { kycStatusForUser } from "@/lib/kyc";
import { formatDate, formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Profile settings" };

export default async function ProfilePage() {
  const user = await requireUser("/profile");
  const db = await getDb();
  const kycStatus = await kycStatusForUser(db, user.id);

  const rows = [
    { label: "Display name", value: user.displayName || "—" },
    { label: "First name", value: user.firstName || "—" },
    { label: "Last name", value: user.lastName || "—" },
    { label: "Email", value: user.email },
    { label: "Username", value: user.username ?? "—" },
    { label: "Country", value: user.country ?? "—" },
    { label: "Member since", value: formatDate(user.createdAt) },
    { label: "Email verification", value: user.emailVerifiedAt ? formatDateTime(user.emailVerifiedAt) : "Not required" },
  ];

  return (
    <div className="space-y-5">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="brand">Account</Badge>
          <StatusBadge status={user.status} />
        </div>
        <h1 className="mt-3 font-display text-[1.75rem] font-extrabold tracking-tight text-fg sm:text-[2.05rem]">
          Profile settings
        </h1>
        <p className="mt-1 text-[0.85rem] text-muted">
          Your account details and verification status. Profile editing and security controls expand in later phases.
        </p>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.2fr_1fr]">
        <Card>
          <CardHeader title="Personal information" subtitle="Read-only in Phase 1" icon={<Icon name="UserCog" size={16} />} />
          <CardBody className="space-y-2.5">
            {rows.map((row) => (
              <div key={row.label} className="flex items-center justify-between gap-3 border-b border-line/60 pb-2 last:border-0 last:pb-0">
                <span className="shrink-0 text-[0.74rem] text-muted">{row.label}</span>
                <span className="min-w-0 break-all text-right text-[0.78rem] font-medium text-fg">{row.value}</span>
              </div>
            ))}
          </CardBody>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Verification" subtitle="Identity and compliance" icon={<Icon name="ShieldCheck" size={16} />} />
            <CardBody className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[0.76rem] text-muted">KYC status</span>
                <Badge tone={kycStatus === "approved" ? "teal" : kycStatus === "rejected" ? "rose" : kycStatus === "submitted" || kycStatus === "in_review" ? "brand" : "neutral"} dot>
                  {kycStatus.replace(/_/g, " ")}
                </Badge>
              </div>
              <p className="text-[0.74rem] leading-relaxed text-muted">
                {kycStatus === "approved"
                  ? "Your identity is verified. Funding and withdrawal features are available subject to review policies."
                  : "Complete identity verification to unlock all funding and withdrawal capabilities."}
              </p>
              <a href="/verify" className="inline-flex items-center gap-1.5 text-[0.76rem] font-semibold text-brand-soft hover:underline">
                Go to verification <Icon name="ArrowRight" size={13} />
              </a>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Security" subtitle="Account protection" icon={<Icon name="Lock" size={16} />} />
            <CardBody className="space-y-2 text-[0.76rem] text-muted">
              <p>Password changes, two-factor authentication for clients, and device management are planned for a later hardening phase.</p>
              <p>Staff accounts already enforce TOTP 2FA in the back office.</p>
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
