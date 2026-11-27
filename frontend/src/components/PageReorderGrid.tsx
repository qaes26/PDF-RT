"use client";

import React, { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FileText,
  GripVertical,
  RotateCcw,
  RotateCw,
  Trash2,
} from "lucide-react";
import { useAppContext } from "./Providers";
import { getThumbnailSrc, type InspectedFileEntry } from "./FilePreviewPanel";
import type { PdfPageInfo } from "@/lib/types";

interface PageReorderGridProps {
  mode: "reorder-pages" | "select-delete" | "select-extract" | "select-rotate" | "reorder-files";
  pdfPages?: PdfPageInfo[];
  pageOrder?: number[];
  onPageOrderChange?: (newOrder: number[]) => void;
  selectedPages?: number[];
  onSelectedPagesChange?: (pages: number[]) => void;
  fileEntries?: InspectedFileEntry[];
  onReorderFiles?: (fromIdx: number, toIdx: number) => void;
}

export function PageReorderGrid({
  mode,
  pdfPages = [],
  pageOrder = [],
  onPageOrderChange,
  selectedPages = [],
  onSelectedPagesChange,
  fileEntries = [],
  onReorderFiles,
}: PageReorderGridProps) {
  const { t, locale } = useAppContext();
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  const PrevIcon = locale === "ar" ? ArrowRight : ArrowLeft;
  const NextIcon = locale === "ar" ? ArrowLeft : ArrowRight;

  /* ---- Case A: Reorder uploaded files (images-to-pdf, jpg-to-pdf, merge-pdf) ---- */
  if (mode === "reorder-files") {
    if (fileEntries.length === 0) return null;

    const moveFile = (from: number, to: number) => {
      if (to < 0 || to >= fileEntries.length || from === to) return;
      onReorderFiles?.(from, to);
    };

    return (
      <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
            {t.workspace.reorderHint}
          </p>
          <span className="rounded-full bg-violet-500/10 px-2.5 py-1 text-xs font-semibold text-violet-700 dark:text-violet-300">
            {fileEntries.length} {t.common.filesUnit}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {fileEntries.map((entry, idx) => {
            const imgSrc =
              entry.objectUrl ||
              getThumbnailSrc(
                entry.pdfInfo?.pages?.[0]?.thumbnail_data_url,
                entry.pdfInfo?.pages?.[0]?.thumbnail_base64,
                entry.pdfInfo?.pages?.[0]?.thumbnail_url
              );
            return (
              <div
                key={entry.id}
                draggable
                onDragStart={() => setDragIndex(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIndex !== null && dragIndex !== idx) {
                    moveFile(dragIndex, idx);
                  }
                  setDragIndex(null);
                }}
                onDragEnd={() => setDragIndex(null)}
                className={`group relative flex flex-col rounded-xl border p-2 transition-all cursor-grab active:cursor-grabbing ${
                  dragIndex === idx
                    ? "border-violet-500 bg-violet-500/10 scale-[0.98]"
                    : "border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900/90 hover:border-violet-400"
                }`}
              >
                <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1 text-violet-700 dark:text-violet-300">
                    <GripVertical className="h-3.5 w-3.5" />#{idx + 1}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveFile(idx, idx - 1)}
                      title={t.workspace.moveLeft}
                      className="rounded p-0.5 hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-30"
                    >
                      <PrevIcon className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === fileEntries.length - 1}
                      onClick={() => moveFile(idx, idx + 1)}
                      title={t.workspace.moveRight}
                      className="rounded p-0.5 hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-30"
                    >
                      <NextIcon className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="aspect-[3/4] w-full overflow-hidden rounded-lg bg-slate-100 dark:bg-slate-950 flex items-center justify-center">
                  {imgSrc ? (
                    <img
                      src={imgSrc}
                      alt={entry.file.name}
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <FileText className="h-8 w-8 text-slate-400" />
                  )}
                </div>

                <p className="mt-1.5 truncate text-[11px] font-medium text-slate-700 dark:text-slate-300">
                  {entry.file.name}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  /* ---- Case B: Reorder or Select PDF pages ---- */
  if (pdfPages.length === 0) return null;

  const pageMap = new Map<number, PdfPageInfo>();
  pdfPages.forEach((p) => pageMap.set(p.page_number, p));

  const orderedNumbers =
    mode === "reorder-pages" && pageOrder.length === pdfPages.length
      ? pageOrder
      : pdfPages.map((p) => p.page_number);

  const toggleSelectPage = (pageNum: number) => {
    if (!onSelectedPagesChange) return;
    if (selectedPages.includes(pageNum)) {
      onSelectedPagesChange(selectedPages.filter((p) => p !== pageNum));
    } else {
      onSelectedPagesChange([...selectedPages, pageNum].sort((a, b) => a - b));
    }
  };

  const moveOrderItem = (fromIdx: number, toIdx: number) => {
    if (!onPageOrderChange || toIdx < 0 || toIdx >= orderedNumbers.length) return;
    const next = [...orderedNumbers];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    onPageOrderChange(next);
  };

  const isSelectionMode = mode !== "reorder-pages";

  return (
    <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
          {t.workspace.reorderHint}
        </p>

        <div className="flex flex-wrap items-center gap-2">
          {isSelectionMode ? (
            <>
              <span className="rounded-full bg-violet-500/10 px-2.5 py-1 text-xs font-semibold text-violet-700 dark:text-violet-300">
                {t.workspace.selectedPages}: {selectedPages.length} /{" "}
                {pdfPages.length}
              </span>
              <button
                type="button"
                onClick={() =>
                  onSelectedPagesChange?.(pdfPages.map((p) => p.page_number))
                }
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {t.workspace.selectAll}
              </button>
              <button
                type="button"
                onClick={() => onSelectedPagesChange?.([])}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {t.workspace.deselectAll}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() =>
                onPageOrderChange?.(pdfPages.map((p) => p.page_number))
              }
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {t.workspace.resetOrder}
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3 max-h-[420px] overflow-y-auto p-1">
        {orderedNumbers.map((pageNum, idx) => {
          const page = pageMap.get(pageNum);
          const src = getThumbnailSrc(
            page?.thumbnail_data_url,
            page?.thumbnail_base64,
            page?.thumbnail_url
          );
          const isSelected = selectedPages.includes(pageNum);

          const selectedStyles =
            mode === "select-delete"
              ? "border-red-500 ring-2 ring-red-500/30 bg-red-500/5"
              : "border-violet-600 ring-2 ring-violet-500/30 bg-violet-500/5";

          return (
            <div
              key={`${pageNum}-${idx}`}
              draggable={!isSelectionMode}
              onDragStart={() => !isSelectionMode && setDragIndex(idx)}
              onDragOver={(e) => !isSelectionMode && e.preventDefault()}
              onDrop={() => {
                if (!isSelectionMode && dragIndex !== null && dragIndex !== idx) {
                  moveOrderItem(dragIndex, idx);
                }
                setDragIndex(null);
              }}
              onClick={() => isSelectionMode && toggleSelectPage(pageNum)}
              className={`relative flex flex-col rounded-xl border p-2 transition-all ${
                isSelectionMode ? "cursor-pointer" : "cursor-grab active:cursor-grabbing"
              } ${
                isSelected
                  ? selectedStyles
                  : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-violet-400"
              }`}
            >
              <div className="mb-1.5 flex items-center justify-between text-xs font-bold">
                <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200">
                  {!isSelectionMode && (
                    <GripVertical className="h-3.5 w-3.5 text-violet-500" />
                  )}
                  #{pageNum}
                </span>

                {isSelectionMode ? (
                  isSelected ? (
                    mode === "select-delete" ? (
                      <Trash2 className="h-4 w-4 text-red-500" />
                    ) : mode === "select-rotate" ? (
                      <RotateCw className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                    )
                  ) : (
                    <span className="h-4 w-4 rounded-full border border-slate-300 dark:border-slate-600" />
                  )
                ) : (
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={(e) => {
                        e.stopPropagation();
                        moveOrderItem(idx, idx - 1);
                      }}
                      className="rounded p-0.5 hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-30"
                    >
                      <PrevIcon className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === orderedNumbers.length - 1}
                      onClick={(e) => {
                        e.stopPropagation();
                        moveOrderItem(idx, idx + 1);
                      }}
                      className="rounded p-0.5 hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-30"
                    >
                      <NextIcon className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>

              <div className="aspect-[3/4] w-full overflow-hidden rounded-lg bg-slate-100 dark:bg-slate-950 flex items-center justify-center">
                {src ? (
                  <img
                    src={src}
                    alt={`Page ${pageNum}`}
                    className={`h-full w-full object-contain ${
                      mode === "select-delete" && isSelected ? "opacity-50" : ""
                    }`}
                  />
                ) : (
                  <FileText className="h-7 w-7 text-slate-400" />
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
