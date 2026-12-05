"use client";

import { useState, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/icon";
import { Modal } from "@/components/ui/modal";

export type UpgradeRequestKind = "signal" | "plan";

export function UpgradeRequestCard({
  kind,
  heading,
  icon,
  messageBefore,
  highlightedName,
  messageAfter,
  actionLabel,
  modalTitle,
  modalDescription,
  children,
  initialOpen = false,
}: {
  kind: UpgradeRequestKind;
  heading: string;
  icon: IconName;
  messageBefore: string;
  highlightedName: string;
  messageAfter: string;
  actionLabel: string;
  modalTitle: string;
  modalDescription: string;
  children: ReactNode;
  initialOpen?: boolean;
}) {
  const [open, setOpen] = useState(initialOpen);
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) return null;

  return (
    <>
      <section
        data-upgrade-request={kind}
        aria-labelledby={`upgrade-${kind}-heading`}
        className="w-full rounded-[25px] border border-[#f4c8d0] border-l-[10px] border-l-[#b3122f] bg-[#fff5f7] p-5 shadow-[0_18px_45px_-28px_rgba(120,10,35,0.55)] sm:p-7 lg:p-10"
      >
        <div className="flex items-start gap-4 sm:gap-6">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#ffe0e6] text-[#d20a2e] sm:h-16 sm:w-16">
            <Icon name={icon} size={26} className="sm:h-8 sm:w-8" />
          </span>

          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-3">
              <h2
                id={`upgrade-${kind}-heading`}
                className="font-display text-[1.65rem] font-extrabold leading-tight text-[#7d0d24] sm:text-[2.5rem] lg:text-[2.75rem]"
              >
                {heading}
              </h2>
              <button
                type="button"
                onClick={() => setDismissed(true)}
                aria-label={`Dismiss ${heading}`}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-[#c98b98] transition-colors hover:bg-[#ffe4e9] hover:text-[#8f0e25] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b3122f]/50"
              >
                <Icon name="X" size={20} />
              </button>
            </div>

            <p className="mt-3 text-[1.1rem] font-medium leading-[1.45] text-[#101a35] sm:mt-4 sm:text-[1.45rem] lg:text-[2.15rem]">
              {messageBefore}{" "}
              <strong className="font-extrabold text-[#b3122f]">{highlightedName}</strong>{" "}
              {messageAfter}
            </p>

            <button
              type="button"
              data-upgrade-purchase={kind}
              onClick={() => setOpen(true)}
              className="mt-5 inline-flex min-h-[3.5rem] w-full items-center justify-center gap-2 rounded-xl bg-[#b3122f] px-6 text-[0.95rem] font-bold text-white shadow-[0_14px_28px_-14px_rgba(179,18,47,0.9)] transition-all hover:bg-[#920e26] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b3122f]/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#fff5f7] sm:mt-6 sm:w-auto sm:text-base"
            >
              <Icon name="ShoppingCart" size={19} />
              {actionLabel}
            </button>
          </div>
        </div>
      </section>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={modalTitle}
        description={modalDescription}
        size="lg"
      >
        <div data-upgrade-modal={kind}>{children}</div>
      </Modal>
    </>
  );
}
