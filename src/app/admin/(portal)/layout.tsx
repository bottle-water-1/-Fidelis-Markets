import type { Metadata } from "next";
import { requireStaff, getViewAsSession } from "@/lib/auth/session";
import { AdminShell } from "@/components/admin/admin-shell";

export const metadata: Metadata = {
  title: { default: "Back office", template: "%s · Fidelis Staff" },
};

export default async function AdminPortalLayout({ children }: { children: React.ReactNode }) {
  const staff = await requireStaff();
  const viewAs = await getViewAsSession();
  return (
    <AdminShell
      staff={staff}
      viewAs={viewAs ? { displayName: viewAs.displayName, email: viewAs.email } : null}
    >
      {children}
    </AdminShell>
  );
}
