"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";

const faqs = [
  {
    q: "Is Fidelis Markets a safe platform to trade on?",
    a: "Security is foundational: encrypted transport and storage, hashed credentials, isolated staff access with role-based permissions, and a complete audit trail for sensitive actions. In this demo environment all balances are simulated — nothing is at risk.",
  },
  {
    q: "What is forex trading?",
    a: "Forex is the exchange of one currency for another. Prices move on supply and demand, interest-rate expectations, inflation and geopolitics. Traders express a view on whether one currency will strengthen or weaken against another.",
  },
  {
    q: "What moves the markets?",
    a: "Liquidity, macro data, central-bank policy, earnings and sentiment all drive price. Fidelis Markets surfaces live market context so you can make informed decisions rather than guess.",
  },
  {
    q: "How do CFDs and leverage work?",
    a: "A CFD is a contract that settles the difference in an asset's price between entry and exit. Leverage lets you open a larger position with less capital — it magnifies both gains and losses, so risk management is essential.",
  },
  {
    q: "Can I start with a demo account?",
    a: "Yes. Every account includes a demo environment with virtual capital and real market data, so you can learn the platform and test strategies risk-free before moving on.",
  },
  {
    q: "How do deposits and withdrawals work?",
    a: "In the live product, funding supports bank transfer and major crypto rails with KYC-gated withdrawals and two-person review on sensitive movements. In the demo, all funding flows are simulated end-to-end.",
  },
];

export function Faq() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <div className="mt-10 grid gap-3">
      {faqs.map((item, i) => {
        const isOpen = open === i;
        return (
          <div
            key={item.q}
            className={cn(
              "overflow-hidden rounded-xl border transition-colors",
              isOpen ? "border-brand/30 bg-panel/80" : "border-line bg-panel/40 hover:border-line-2",
            )}
          >
            <button
              type="button"
              onClick={() => setOpen(isOpen ? null : i)}
              className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
              aria-expanded={isOpen}
            >
              <span className="text-[0.92rem] font-semibold text-white">{item.q}</span>
              <span
                className={cn(
                  "grid h-7 w-7 shrink-0 place-items-center rounded-full border transition-transform duration-300",
                  isOpen
                    ? "rotate-180 border-brand/40 bg-brand/15 text-brand-soft"
                    : "border-line text-muted",
                )}
              >
                <Icon name="ChevronDown" size={15} />
              </span>
            </button>
            <AnimatePresence initial={false}>
              {isOpen && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.28, ease: [0.22, 0.7, 0.2, 1] }}
                >
                  <p className="px-5 pb-5 text-[0.86rem] leading-relaxed text-muted">{item.a}</p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
}
