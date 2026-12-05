import type { Metadata } from "next";
import { Faq } from "@/components/marketing/faq";
import { PublicPage, PublicSection } from "@/components/marketing/public-page";

export const metadata: Metadata = {
  title: "Frequently Asked Questions",
  description: "Answers to common questions about the Fidelis Markets workspace.",
};

export default function FaqPage() {
  return (
    <PublicPage
      eyebrow="Help center"
      title="Frequently asked questions"
      description="Find clear answers about the workspace, market terms and account workflows."
      actions={[{ label: "Contact support", href: "/contact", variant: "outline" }]}
    >
      <PublicSection title="Common questions">
        <Faq />
      </PublicSection>
    </PublicPage>
  );
}
