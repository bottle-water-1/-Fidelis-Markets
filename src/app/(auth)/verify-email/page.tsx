import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { VerifyEmailForm } from "@/components/auth/verify-email-form";
import { getSessionUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Verify your email" };

export default async function VerifyEmailPage() {
  const user = await getSessionUser();
  if (user) redirect("/dashboard");

  return (
    <AuthShell
      title="Verify your email"
      subtitle="Activate your demo account with the one-time token."
      badge="Demo verification"
      footer={
        <>
          Already verified?{" "}
          <Link href="/login" className="font-semibold text-brand-soft hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <VerifyEmailForm />
    </AuthShell>
  );
}
