import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { getCurrentKycApplication } from "@/lib/kyc";
import { VerifyClient } from "./verify-client";

export const metadata: Metadata = { title: "Identity verification" };

export default async function VerifyPage() {
  const user = await requireUser("/verify");
  const db = await getDb();
  const application = await getCurrentKycApplication(db, user.id);

  return (
    <VerifyClient
      userEmail={user.email}
      initialApplication={application}
    />
  );
}
