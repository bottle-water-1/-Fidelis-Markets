import type { Metadata } from "next";
import { SupportTicketForm } from "@/components/app/support-ticket-form";
import { PublicFeatureCard, PublicPage, PublicSection } from "@/components/marketing/public-page";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { BRAND } from "@/lib/brand";

export const metadata: Metadata = {
  title: "Contact Support",
  description: "Open a support request and keep the conversation in one place.",
};

export default function ContactPage() {
  return (
    <PublicPage
      eyebrow="Contact"
      title="Contact support"
      description="Send a request using the form below. Your message and any replies stay together in one ticket for easy reference."
    >
      <PublicSection
        eyebrow="Support desk"
        title="Open a ticket"
        description="Include enough detail for the support team to understand what you need."
      >
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
          <Card>
            <CardHeader title="New request" subtitle="Tell us how we can help" />
            <CardBody>
              <SupportTicketForm defaultName="" defaultEmail="" />
            </CardBody>
          </Card>
          <div className="space-y-4">
            <PublicFeatureCard
              title="Direct email"
              description="You can also write to the support desk and include your account email so we can locate the right records."
              icon="Mail"
            >
              <a
                href={`mailto:${BRAND.supportEmail}`}
                className="mt-3 inline-flex text-[0.82rem] font-semibold text-brand-soft hover:text-fg"
              >
                {BRAND.supportEmail}
              </a>
            </PublicFeatureCard>
            <PublicFeatureCard
              title="What to include"
              description="For funding questions, add the request reference. For account questions, include the email linked to your profile."
              icon="ClipboardList"
            />
          </div>
        </div>
      </PublicSection>
    </PublicPage>
  );
}
