"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Field } from "@/components/ui/input";
import { Icon } from "@/components/ui/icon";

type Props = {
  user: {
    displayName?: string | null;
    firstName?: string | null;
    lastName?: string | null;
    email: string;
    username?: string | null;
    country?: string | null;
    phone?: string | null;
  };
  totpEnabled: boolean;
};

export function ProfileSettingsClient({ user, totpEnabled: initialTotp }: Props) {
  const router = useRouter();
  const [profile, setProfile] = useState({
    displayName: user.displayName || "",
    firstName: user.firstName || "",
    lastName: user.lastName || "",
    phone: user.phone || "",
    country: user.country || "",
  });
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);

  const [pw, setPw] = useState({ currentPassword: "", newPassword: "", confirm: "" });
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwErr, setPwErr] = useState<string | null>(null);
  const [pwLoading, setPwLoading] = useState(false);

  const [totpEnabled, setTotpEnabled] = useState(initialTotp);
  const [setup, setSetup] = useState<{ secret: string; qrDataUrl: string; otpauthUrl: string } | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [disablePassword, setDisablePassword] = useState("");
  const [totpMsg, setTotpMsg] = useState<string | null>(null);
  const [totpErr, setTotpErr] = useState<string | null>(null);
  const [totpLoading, setTotpLoading] = useState(false);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setProfileErr(null); setProfileMsg(null); setProfileLoading(true);
    try {
      const res = await fetch("/api/me", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(profile) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not update profile.");
      setProfileMsg("Profile updated.");
      router.refresh();
    } catch (err: any) { setProfileErr(err.message || "Could not update profile."); }
    finally { setProfileLoading(false); }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwErr(null); setPwMsg(null);
    if (pw.newPassword !== pw.confirm) { setPwErr("New passwords do not match."); return; }
    setPwLoading(true);
    try {
      const res = await fetch("/api/auth/change-password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ currentPassword: pw.currentPassword, newPassword: pw.newPassword }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not change password.");
      setPwMsg("Password changed.");
      setPw({ currentPassword: "", newPassword: "", confirm: "" });
    } catch (err: any) { setPwErr(err.message || "Could not change password."); }
    finally { setPwLoading(false); }
  }

  async function start2fa() {
    setTotpErr(null); setTotpMsg(null); setTotpLoading(true);
    try {
      const res = await fetch("/api/auth/2fa/setup");
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not start 2FA setup.");
      if (data.enabled) { setTotpEnabled(true); setTotpMsg("Two-factor authentication is already enabled."); return; }
      setSetup({ secret: data.secret, qrDataUrl: data.qrDataUrl, otpauthUrl: data.otpauthUrl });
    } catch (err: any) { setTotpErr(err.message || "Could not start 2FA setup."); }
    finally { setTotpLoading(false); }
  }

  async function enable2fa(e: React.FormEvent) {
    e.preventDefault();
    setTotpErr(null); setTotpMsg(null); setTotpLoading(true);
    try {
      const res = await fetch("/api/auth/2fa/enable", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: totpCode }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not enable 2FA.");
      setTotpEnabled(true); setSetup(null); setTotpCode(""); setTotpMsg("Two-factor authentication enabled.");
      router.refresh();
    } catch (err: any) { setTotpErr(err.message || "Could not enable 2FA."); }
    finally { setTotpLoading(false); }
  }

  async function disable2fa(e: React.FormEvent) {
    e.preventDefault();
    setTotpErr(null); setTotpMsg(null); setTotpLoading(true);
    try {
      const res = await fetch("/api/auth/2fa/disable", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: disablePassword }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not disable 2FA.");
      setTotpEnabled(false); setDisablePassword(""); setSetup(null); setTotpMsg("Two-factor authentication disabled.");
      router.refresh();
    } catch (err: any) { setTotpErr(err.message || "Could not disable 2FA."); }
    finally { setTotpLoading(false); }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title="Personal information" subtitle="Update your account details" icon={<Icon name="UserCog" size={16} />} />
        <CardBody>
          <form onSubmit={saveProfile} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="First name" name="firstName" value={profile.firstName} onChange={(e) => setProfile({ ...profile, firstName: e.target.value })} />
              <Field label="Last name" name="lastName" value={profile.lastName} onChange={(e) => setProfile({ ...profile, lastName: e.target.value })} />
            </div>
            <Field label="Display name" name="displayName" value={profile.displayName} onChange={(e) => setProfile({ ...profile, displayName: e.target.value })} />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Phone" name="phone" value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} />
              <Field label="Country" name="country" value={profile.country} onChange={(e) => setProfile({ ...profile, country: e.target.value })} />
            </div>
            <div className="flex items-center gap-3">
              <Button type="submit" loading={profileLoading}>Save changes</Button>
              {profileMsg && <p className="text-[0.76rem] text-teal">{profileMsg}</p>}
              {profileErr && <p className="text-[0.76rem] text-rose">{profileErr}</p>}
            </div>
          </form>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Password" subtitle="Change your sign-in password" icon={<Icon name="Lock" size={16} />} />
        <CardBody>
          <form onSubmit={changePassword} className="space-y-3">
            <Field label="Current password" name="currentPassword" type="password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} required />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="New password" name="newPassword" type="password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} required />
              <Field label="Confirm new password" name="confirmPassword" type="password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} required />
            </div>
            <p className="text-[0.7rem] text-muted">Use at least 8 characters with upper/lowercase letters and a number.</p>
            <div className="flex items-center gap-3">
              <Button type="submit" loading={pwLoading}>Update password</Button>
              {pwMsg && <p className="text-[0.76rem] text-teal">{pwMsg}</p>}
              {pwErr && <p className="text-[0.76rem] text-rose">{pwErr}</p>}
            </div>
          </form>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Two-factor authentication" subtitle="Extra protection for your account" icon={<Icon name="ShieldCheck" size={16} />}
          action={<Badge tone={totpEnabled ? "teal" : "neutral"} dot>{totpEnabled ? "Enabled" : "Not enabled"}</Badge>} />
        <CardBody className="space-y-3">
          {!totpEnabled && !setup && (
            <div className="space-y-3">
              <p className="text-[0.78rem] text-muted">Protect your account with an authenticator app (Google Authenticator, Authy, etc.).</p>
              <Button type="button" onClick={start2fa} loading={totpLoading}>Set up 2FA</Button>
            </div>
          )}
          {setup && !totpEnabled && (
            <form onSubmit={enable2fa} className="space-y-3">
              <p className="text-[0.78rem] text-muted">Scan this QR code with your authenticator app, then enter the 6-digit code.</p>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={setup.qrDataUrl} alt="2FA QR code" className="h-40 w-40 rounded-xl border border-line bg-white p-2" />
                <div className="min-w-0 flex-1 space-y-2">
                  <p className="text-[0.68rem] text-muted">Manual setup key:</p>
                  <code className="block break-all rounded-lg border border-line bg-ink-2/60 px-3 py-2 text-[0.72rem] text-soft">{setup.secret}</code>
                </div>
              </div>
              <Field label="Authenticator code" name="totpCode" value={totpCode} onChange={(e) => setTotpCode(e.target.value)} placeholder="123456" inputMode="numeric" maxLength={6} required />
              <div className="flex items-center gap-3">
                <Button type="submit" loading={totpLoading}>Enable 2FA</Button>
                <Button type="button" variant="ghost" onClick={() => { setSetup(null); setTotpCode(""); }}>Cancel</Button>
              </div>
            </form>
          )}
          {totpEnabled && (
            <form onSubmit={disable2fa} className="space-y-3">
              <p className="text-[0.78rem] text-muted">Two-factor authentication is active. Enter your password to disable it.</p>
              <Field label="Current password" name="disablePassword" type="password" value={disablePassword} onChange={(e) => setDisablePassword(e.target.value)} required />
              <Button type="submit" variant="danger" loading={totpLoading}>Disable 2FA</Button>
            </form>
          )}
          {totpMsg && <p className="text-[0.76rem] text-teal">{totpMsg}</p>}
          {totpErr && <p className="text-[0.76rem] text-rose">{totpErr}</p>}
        </CardBody>
      </Card>
    </div>
  );
}
