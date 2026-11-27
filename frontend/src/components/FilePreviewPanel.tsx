"use client";

import React, { useEffect, useState } from "react";
import {
  FileCode,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Lock,
  Presentation,
  Sparkles,
} from "lucide-react";
import { useAppContext } from "./Providers";
import { formatBytes } from "@/lib/i18n";
import { resolveApiUrl } from "@/lib/api";
import type { ImageInspectResponse, PdfInspectResponse } from "@/lib/types";

export interface InspectedFileEntry {
  id: string;
  file: File;
  objectUrl?: string;
  textSnippet?: string;
  pdfInfo?: PdfInspectResponse;
  imageInfo?: ImageInspectResponse;
  inspecting?: boolean;
  inspectError?: string;
}

export function getThumbnailSrc(
  thumbnailDataUrl?: string | null,
  thumbnailBase64?: string,
  thumbnailUrl?: string
): string | null {
  if (thumbnailDataUrl) {
    return thumbnailDataUrl.startsWith("data:")
      ? thumbnailDataUrl
      : `data:image/png;base64,${thumbnailDataUrl}`;
  }
  if (thumbnailBase64) {
    return thumbnailBase64.startsWith("data:")
      ? thumbnailBase64
      : `data:image/png;base64,${thumbnailBase64}`;
  }
  if (thumbnailUrl) {
    return resolveApiUrl(thumbnailUrl);
  }
  return null;
}

interface FilePreviewPanelProps {
  entries: InspectedFileEntry[];
  isCompareMode?: boolean;
}

export function FilePreviewPanel({
  entries,
  isCompareMode = false,
}: FilePreviewPanelProps) {
  const { locale, t } = useAppContext();
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    if (activeIdx >= entries.length) {
      setActiveIdx(Math.max(0, entries.length - 1));
    }
  }, [entries.length, activeIdx]);

  if (entries.length === 0) return null;

  const current = entries[activeIdx] || entries[0];
  const ext = current.file.name.includes(".")
    ? current.file.name.split(".").pop()?.toUpperCase() || "FILE"
    : "FILE";

  return (
    <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-violet-600 dark:text-violet-400" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            {t.workspace.previewTitle}
          </h3>
        </div>

        {entries.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            {entries.map((entry, idx) => (
              <button
                key={entry.id}
                type="button"
                onClick={() => setActiveIdx(idx)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-all max-w-[160px] truncate ${
                  idx === activeIdx
                    ? "bg-violet-600 text-white shadow-sm"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                }`}
              >
                {isCompareMode
                  ? idx === 0
                    ? t.workspace.compareLabelA
                    : t.workspace.compareLabelB
                  : `${idx + 1}. ${entry.file.name}`}
              </button>
            ))}
          </div>
        )}
      </div>

      {current.inspecting && (
        <div className="flex items-center gap-3 rounded-xl border border-violet-500/20 bg-violet-500/5 p-4 text-xs font-medium text-violet-700 dark:text-violet-300">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-violet-500 border-t-transparent" />
          <span>{t.workspace.inspecting}</span>
        </div>
      )}

      {/* PDF Inspection Preview */}
      {current.pdfInfo && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full bg-indigo-500/10 px-2.5 py-1 font-semibold text-indigo-700 dark:text-indigo-300">
              {t.workspace.pagesCount}: {current.pdfInfo.page_count}
            </span>
            <span className="rounded-full bg-slate-500/10 px-2.5 py-1 font-medium text-slate-700 dark:text-slate-300">
              {formatBytes(current.pdfInfo.size_bytes, locale)}
            </span>
            {current.pdfInfo.encrypted && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-1 font-semibold text-amber-700 dark:text-amber-300">
                <Lock className="h-3 w-3" />
                {t.workspace.encryptedBadge}
              </span>
            )}
          </div>

          {current.pdfInfo.pages && current.pdfInfo.pages.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3 max-h-[300px] overflow-y-auto p-1">
              {current.pdfInfo.pages.slice(0, 20).map((page) => {
                const src = getThumbnailSrc(
                  page.thumbnail_data_url,
                  page.thumbnail_base64,
                  page.thumbnail_url
                );
                return (
                  <div
                    key={page.page_number}
                    className="group relative overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-1.5 shadow-sm"
                  >
                    <div className="aspect-[3/4] w-full overflow-hidden rounded-lg bg-slate-100 dark:bg-slate-900 flex items-center justify-center">
                      {src ? (
                        <img
                          src={src}
                          alt={`Page ${page.page_number}`}
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <FileText className="h-8 w-8 text-slate-400" />
                      )}
                    </div>
                    <div className="mt-1.5 flex items-center justify-between px-1 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                      <span>#{page.page_number}</span>
                      <span className="text-[10px] opacity-75">
                        {Math.round(page.width)}×{Math.round(page.height)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Image Preview */}
      {!current.pdfInfo &&
        (current.objectUrl || current.imageInfo) &&
        current.file.type.startsWith("image/") && (
          <div className="flex flex-col sm:flex-row items-center gap-4 rounded-xl border border-slate-200/80 dark:border-slate-700/70 bg-slate-50/70 dark:bg-slate-950/60 p-3">
            <div className="bg-checkerboard relative h-40 w-full sm:w-52 shrink-0 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-center">
              <img
                src={
                  getThumbnailSrc(
                    current.imageInfo?.preview_data_url,
                    current.imageInfo?.preview_base64,
                    current.imageInfo?.preview_url
                  ) || current.objectUrl
                }
                alt={current.file.name}
                className="max-h-full max-w-full object-contain"
              />
            </div>
            <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
              <p className="font-bold text-sm text-slate-900 dark:text-white break-all">
                {current.file.name}
              </p>
              <p>
                {formatBytes(current.file.size, locale)} • {ext}
              </p>
              {current.imageInfo && (
                <p className="inline-flex items-center gap-1.5 rounded-full bg-violet-500/10 px-2.5 py-1 font-semibold text-violet-700 dark:text-violet-300">
                  <ImageIcon className="h-3.5 w-3.5" />
                  {t.workspace.dimensions}: {current.imageInfo.width} ×{" "}
                  {current.imageInfo.height} px
                </p>
              )}
            </div>
          </div>
        )}

      {/* Text / HTML Preview */}
      {current.textSnippet !== undefined && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-100 p-3.5 text-xs font-mono leading-relaxed max-h-48 overflow-y-auto whitespace-pre-wrap">
          {current.textSnippet || t.common.noPreview}
        </div>
      )}

      {/* Office / Generic File Badge */}
      {!current.pdfInfo &&
        !current.file.type.startsWith("image/") &&
        current.textSnippet === undefined && (
          <div className="flex items-center gap-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-violet-500/10 text-violet-600 dark:text-violet-400">
              {ext === "XLSX" || ext === "XLS" ? (
                <FileSpreadsheet className="h-6 w-6" />
              ) : ext === "PPTX" || ext === "PPT" ? (
                <Presentation className="h-6 w-6" />
              ) : ext === "HTML" || ext === "HTM" ? (
                <FileCode className="h-6 w-6" />
              ) : (
                <FileText className="h-6 w-6" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                {current.file.name}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {ext} • {formatBytes(current.file.size, locale)} —{" "}
                {t.common.noPreview}
              </p>
            </div>
          </div>
        )}
    </div>
  );
}
