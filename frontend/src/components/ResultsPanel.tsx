"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  Archive,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  RefreshCw,
  XCircle,
} from "lucide-react";
import { useAppContext } from "./Providers";
import { formatBytes } from "@/lib/i18n";
import { resolveApiUrl } from "@/lib/api";
import type { JobStatusResponse } from "@/lib/types";

interface ResultsPanelProps {
  job: JobStatusResponse;
  onReset: () => void;
  onRetry: () => void;
}

export function ResultsPanel({ job, onReset, onRetry }: ResultsPanelProps) {
  const { locale, t } = useAppContext();
  const [copied, setCopied] = useState(false);

  if (job.status === "failed") {
    return (
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-panel rounded-2xl border-red-500/30 p-6 space-y-4"
      >
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-500/15 text-red-600 dark:text-red-400">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {t.workspace.failedTitle}
            </h3>
            <p className="text-sm text-red-600 dark:text-red-400">
              {(locale === "ar" ? job.error_ar || job.error : job.error || job.error_ar) ||
                job.message ||
                t.common.errorGeneric}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={onRetry} className="btn-primary">
            <RefreshCw className="h-4 w-4" />
            {t.workspace.retryBtn}
          </button>
          <button type="button" onClick={onReset} className="btn-secondary">
            {t.workspace.newTaskBtn}
          </button>
        </div>
      </motion.div>
    );
  }

  if (job.status === "cancelled") {
    return (
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-panel rounded-2xl border-amber-500/30 p-6 space-y-4"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
            <XCircle className="h-6 w-6" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {t.workspace.cancelledTitle}
            </h3>
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={onRetry} className="btn-primary">
            {t.workspace.retryBtn}
          </button>
          <button type="button" onClick={onReset} className="btn-secondary">
            {t.workspace.newTaskBtn}
          </button>
        </div>
      </motion.div>
    );
  }

  const stats = job.stats || {};
  const beforeBytes =
    typeof stats.original_bytes === "number"
      ? stats.original_bytes
      : typeof stats.before_bytes === "number"
        ? stats.before_bytes
        : undefined;
  const afterBytes =
    typeof stats.compressed_bytes === "number"
      ? stats.compressed_bytes
      : typeof stats.after_bytes === "number"
        ? stats.after_bytes
        : undefined;
  const savedPct =
    typeof stats.saved_percent === "number"
      ? stats.saved_percent
      : beforeBytes && afterBytes && beforeBytes > 0
        ? Math.max(0, Math.round(((beforeBytes - afterBytes) / beforeBytes) * 100))
        : undefined;

  const textPreview =
    typeof job.text_preview === "string" && job.text_preview
      ? job.text_preview
      : typeof stats.extracted_text === "string"
        ? stats.extracted_text
        : job.diff_summary
          ? JSON.stringify(job.diff_summary, null, 2)
          : typeof stats.diff_summary === "string"
            ? stats.diff_summary
            : typeof stats.text_preview === "string"
              ? stats.text_preview
              : undefined;

  const handleCopyText = async () => {
    if (!textPreview) return;
    try {
      await navigator.clipboard.writeText(textPreview);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass-panel rounded-2xl border-emerald-500/30 p-5 sm:p-6 space-y-5"
    >
      {/* Completion Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-7 w-7" />
          </div>
          <div>
            <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
              {t.workspace.completedTitle}
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              {t.workspace.completedSubtitle}
            </p>
          </div>
        </div>

        <button type="button" onClick={onReset} className="btn-secondary !text-xs">
          <RefreshCw className="h-3.5 w-3.5" />
          {t.workspace.newTaskBtn}
        </button>
      </div>

      {/* Stats Grid */}
      {(beforeBytes !== undefined ||
        afterBytes !== undefined ||
        savedPct !== undefined ||
        typeof stats.pages_processed === "number") && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {beforeBytes !== undefined && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {t.workspace.beforeSize}
              </p>
              <p className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
                {formatBytes(beforeBytes, locale)}
              </p>
            </div>
          )}
          {afterBytes !== undefined && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {t.workspace.afterSize}
              </p>
              <p className="mt-1 text-sm font-bold text-emerald-600 dark:text-emerald-400">
                {formatBytes(afterBytes, locale)}
              </p>
            </div>
          )}
          {savedPct !== undefined && (
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3">
              <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                {t.workspace.savedRatio}
              </p>
              <p className="mt-1 text-sm font-extrabold text-emerald-700 dark:text-emerald-300">
                {savedPct}%
              </p>
            </div>
          )}
          {typeof stats.pages_processed === "number" && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {t.workspace.pagesProcessed}
              </p>
              <p className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
                {stats.pages_processed}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Text / Diff Preview */}
      {textPreview && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
              {t.workspace.textDiffPreview}
            </span>
            <button
              type="button"
              onClick={handleCopyText}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copied ? t.workspace.copied : t.workspace.copyText}
            </button>
          </div>
          <pre className="max-h-60 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 p-4 text-xs text-slate-100 whitespace-pre-wrap leading-relaxed">
            {textPreview}
          </pre>
        </div>
      )}

      {/* Download All ZIP CTA */}
      {job.zip_url && (
        <div>
          <a
            href={resolveApiUrl(job.zip_url)}
            download={job.zip_filename || "pdf-master-outputs.zip"}
            data-testid="download-zip-btn"
            className="btn-primary w-full sm:w-auto"
          >
            <Archive className="h-4 w-4" />
            {t.workspace.downloadAllZip}
          </a>
        </div>
      )}

      {/* Individual Output Files */}
      <div className="space-y-2.5">
        {job.outputs.map((out) => {
          const href = resolveApiUrl(out.download_url);
          const isImg = /\.(png|jpe?g|webp|bmp|tiff)$/i.test(out.filename);
          return (
            <div
              key={`${out.filename}-${out.download_url}`}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-950/70 p-3.5"
            >
              <div className="flex items-center gap-3 min-w-0">
                {isImg ? (
                  <img
                    src={href}
                    alt={out.filename}
                    className="h-11 w-11 rounded-lg border border-slate-200 dark:border-slate-700 object-cover bg-checkerboard shrink-0"
                  />
                ) : (
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-400">
                    <FileText className="h-5 w-5" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                    {out.filename}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {formatBytes(out.size_bytes, locale)}
                  </p>
                </div>
              </div>

              <a
                href={href}
                download={out.filename}
                data-testid="download-output-btn"
                className="btn-secondary !border-violet-500/40 !text-violet-700 dark:!text-violet-300 hover:!bg-violet-500/10"
              >
                <Download className="h-4 w-4" />
                {t.workspace.downloadFile}
              </a>
            </div>
          );
        })}
      </div>
    </motion.div>
  );
}
