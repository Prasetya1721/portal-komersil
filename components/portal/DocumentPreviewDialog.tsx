"use client";

import React from "react";
import { Download, ExternalLink, ShieldCheck } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import { formatDateTimeWib } from "@/lib/utils";

export interface PreviewDocumentState {
  url: string;
  fileName: string;
  mime: string;
  expiresAtIso: string;
}

export function DocumentPreviewDialog({
  preview,
  onClose,
}: {
  preview: PreviewDocumentState | null;
  onClose: () => void;
}) {
  if (!preview) return null;

  const isImage = preview.mime.startsWith("image/");

  return (
    <Dialog
      open={Boolean(preview)}
      onClose={onClose}
      title={preview.fileName}
      description={`Tautan bertanda tangan (signed URL) berlaku hingga ${formatDateTimeWib(
        preview.expiresAtIso
      )}`}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Tutup
          </Button>
          <a
            href={preview.url}
            download={preview.fileName}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Button variant="primary" leftIcon={<Download size={15} />}>
              Unduh Berkas
            </Button>
          </a>
        </>
      }
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between rounded-[var(--radius-sm)] bg-[var(--brand-blue-50)] px-3 py-2 text-xs text-gray-700">
          <span className="inline-flex items-center gap-1.5 font-medium text-[var(--primary)]">
            <ShieldCheck size={14} />
            <span>Akses terverifikasi per perusahaan (Signed URL ≤ 5 menit)</span>
          </span>
          <a
            href={preview.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-[var(--primary)] hover:underline"
          >
            <span>Tab baru</span>
            <ExternalLink size={12} />
          </a>
        </div>

        {isImage ? (
          <div className="flex justify-center rounded-[var(--radius-md)] border border-gray-200 bg-gray-50 p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={preview.url}
              alt={preview.fileName}
              className="max-h-[60dvh] w-auto rounded object-contain"
            />
          </div>
        ) : (
          <iframe
            src={preview.url}
            title={`Pratinjau ${preview.fileName}`}
            className="h-[62dvh] w-full rounded-[var(--radius-md)] border border-gray-200 bg-gray-100"
          />
        )}
      </div>
    </Dialog>
  );
}
