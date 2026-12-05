"use client";

import { useState } from "react";
import { Modal } from "@/components/ui/modal";
import { Icon } from "@/components/ui/icon";
import { cn, titleCase } from "@/lib/utils";

export type KycGalleryDocument = {
  id: string;
  kind: string;
  side: string;
  storageKey: string | null;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
};

function documentUrl(storageKey: string) {
  return `/api/admin/documents/sign?path=${encodeURIComponent(storageKey)}&inline=1`;
}

function isImage(document: KycGalleryDocument) {
  return document.mimeType.startsWith("image/");
}

export function KycDocumentGallery({
  documents,
  compact = false,
}: {
  documents: KycGalleryDocument[];
  compact?: boolean;
}) {
  const [active, setActive] = useState<KycGalleryDocument | null>(null);

  if (documents.length === 0) {
    return (
      <p className="text-[0.72rem] text-muted">No documents were uploaded with this application.</p>
    );
  }

  return (
    <>
      <div
        className={cn(
          "grid gap-2.5",
          compact ? "sm:grid-cols-2" : "sm:grid-cols-2 xl:grid-cols-3",
        )}
      >
        {documents.map((document) => {
          const label = `${titleCase(document.side)} · ${titleCase(document.kind)}`;

          if (!document.storageKey) {
            return (
              <div
                key={document.id}
                className="rounded-xl border border-line/60 bg-ink/35 p-3 text-[0.7rem] text-muted"
              >
                <span className="flex items-center gap-1.5 font-medium">
                  <Icon name="FileText" size={13} /> {label}
                </span>
                <span className="mt-1 block truncate">{document.fileName} (metadata only)</span>
              </div>
            );
          }

          const url = documentUrl(document.storageKey);

          if (isImage(document)) {
            return (
              <button
                key={document.id}
                type="button"
                onClick={() => setActive(document)}
                className="group overflow-hidden rounded-xl border border-line bg-ink/50 text-left transition-colors hover:border-brand/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60"
                aria-label={`View ${label} full size`}
              >
                <span className="relative block aspect-[16/10] overflow-hidden bg-ink">
                  {/* Admin-only, privately served preview. */}
                  <img
                    src={url}
                    alt={`${label} — ${document.fileName}`}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                  />
                  <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-md bg-black/65 px-2 py-1 text-[0.62rem] font-semibold text-white backdrop-blur-sm">
                    <Icon name="Eye" size={11} /> View
                  </span>
                </span>
                <span className="flex items-center justify-between gap-2 px-2.5 py-2">
                  <span className="min-w-0">
                    <span className="block truncate text-[0.7rem] font-semibold text-soft">
                      {label}
                    </span>
                    <span className="block truncate text-[0.62rem] text-muted">
                      {document.fileName}
                    </span>
                  </span>
                  <Icon name="Eye" size={13} className="shrink-0 text-muted" />
                </span>
              </button>
            );
          }

          return (
            <a
              key={document.id}
              href={url}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-2.5 rounded-xl border border-line bg-ink/50 px-3 py-2.5 text-[0.7rem] font-medium text-soft transition-colors hover:border-brand/50 hover:text-fg"
            >
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand/10 text-brand-soft">
                <Icon name="FileText" size={16} />
              </span>
              <span className="min-w-0">
                <span className="block truncate">{label}</span>
                <span className="block truncate text-[0.62rem] font-normal text-muted">
                  {document.fileName}
                </span>
              </span>
            </a>
          );
        })}
      </div>

      <p className="mt-2 flex items-center gap-1.5 text-[0.62rem] text-muted/80">
        <Icon name="Shield" size={11} /> Preview links are short-lived and issue an audit event with
        your staff identity and IP. Documents stay available after approval for review.
      </p>

      <Modal
        open={Boolean(active)}
        onClose={() => setActive(null)}
        title={active ? `${titleCase(active.side)} · ${titleCase(active.kind)}` : "KYC document"}
        description={active?.fileName}
        size="lg"
        footer={
          active?.storageKey ? (
            <a
              href={documentUrl(active.storageKey)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-[0.76rem] font-semibold text-brand-soft hover:underline"
            >
              Open in a new tab <Icon name="ArrowRight" size={13} />
            </a>
          ) : null
        }
      >
        {active?.storageKey ? (
          <img
            src={documentUrl(active.storageKey)}
            alt={`${titleCase(active.side)} · ${titleCase(active.kind)} — ${active.fileName}`}
            className="mx-auto max-h-[65vh] w-auto max-w-full rounded-xl border border-line bg-ink object-contain"
          />
        ) : null}
      </Modal>
    </>
  );
}
