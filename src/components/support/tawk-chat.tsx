"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";

const propertyId = process.env.NEXT_PUBLIC_TAWK_PROPERTY_ID || "6b1699b5e2612741d54aa6f1";
const widgetId = process.env.NEXT_PUBLIC_TAWK_WIDGET_ID || "1k984grto";

export function TawkChat() {
  const pathname = usePathname();
  // Do not load live chat on admin/staff pages.
  if (pathname?.startsWith("/admin")) return null;
  if (!propertyId || !widgetId) return null;
  const src = `https://embed.tawk.to/${propertyId}/${widgetId}`;
  return <Script id="tawk-chat" strategy="afterInteractive" src={src} />;
}
