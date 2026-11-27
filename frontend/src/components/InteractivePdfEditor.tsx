"use client";

import React, { useRef, useState } from "react";
import { Crop, ImagePlus, Plus, RotateCcw, Trash2, Type } from "lucide-react";
import { useAppContext } from "./Providers";
import { getThumbnailSrc } from "./FilePreviewPanel";
import type {
  PdfAnnotationItem,
  PdfCropMargins,
  PdfPageInfo,
} from "@/lib/types";

interface InteractivePdfEditorProps {
  mode: "edit-pdf" | "crop-pdf";
  pages: PdfPageInfo[];
  annotations: PdfAnnotationItem[];
  onAnnotationsChange: (items: PdfAnnotationItem[]) => void;
  cropRect: PdfCropMargins;
  onCropChange: (rect: PdfCropMargins) => void;
}

export function InteractivePdfEditor({
  mode,
  pages,
  annotations,
  onAnnotationsChange,
  cropRect,
  onCropChange,
}: InteractivePdfEditorProps) {
  const { t, locale } = useAppContext();
  const [activePage, setActivePage] = useState(1);
  const [selectedAnnId, setSelectedAnnId] = useState<string | null>(null);
  const previewRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const pageInfo =
    pages.find((p) => p.page_number === activePage) || pages[0];
  const pageSrc = getThumbnailSrc(
    pageInfo?.thumbnail_data_url,
    pageInfo?.thumbnail_base64,
    pageInfo?.thumbnail_url
  );

  const addTextBox = () => {
    const newItem: PdfAnnotationItem = {
      id: `ann-${Date.now()}`,
      type: "text",
      page: activePage,
      x: 0.2,
      y: 0.2,
      width: 0.35,
      height: 0.08,
      text: locale === "ar" ? "نص جديد" : "New Text",
      fontSize: 16,
      color: "#1E3A8A",
    };
    onAnnotationsChange([...annotations, newItem]);
    setSelectedAnnId(newItem.id);
  };

  const addImageOverlay = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        const newItem: PdfAnnotationItem = {
          id: `ann-${Date.now()}`,
          type: "image",
          page: activePage,
          x: 0.3,
          y: 0.3,
          width: 0.25,
          height: 0.18,
          imageDataUrl: reader.result,
        };
        onAnnotationsChange([...annotations, newItem]);
        setSelectedAnnId(newItem.id);
      }
    };
    reader.readAsDataURL(file);
  };

  const updateSelected = (patch: Partial<PdfAnnotationItem>) => {
    if (!selectedAnnId) return;
    onAnnotationsChange(
      annotations.map((a) => (a.id === selectedAnnId ? { ...a, ...patch } : a))
    );
  };

  const removeAnn = (id: string) => {
    onAnnotationsChange(annotations.filter((a) => a.id !== id));
    if (selectedAnnId === id) setSelectedAnnId(null);
  };

  const moveSelectedOnCanvas = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!selectedAnnId || !previewRef.current) return;
    const current = annotations.find((a) => a.id === selectedAnnId);
    if (!current) return;
    const rect = previewRef.current.getBoundingClientRect();
    const nx = Math.max(
      0,
      Math.min(1 - current.width, (e.clientX - rect.left) / rect.width - current.width / 2)
    );
    const ny = Math.max(
      0,
      Math.min(1 - current.height, (e.clientY - rect.top) / rect.height - current.height / 2)
    );
    updateSelected({
      page: activePage,
      x: Number(nx.toFixed(3)),
      y: Number(ny.toFixed(3)),
    });
  };

  const selectedAnn = annotations.find((a) => a.id === selectedAnnId);
  const pageAnnotations = annotations.filter((a) => a.page === activePage);

  return (
    <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          {mode === "crop-pdf" ? (
            <Crop className="h-4 w-4 text-violet-600 dark:text-violet-400" />
          ) : (
            <Type className="h-4 w-4 text-violet-600 dark:text-violet-400" />
          )}
          {t.editors.pdfEditTitle}
        </h3>

        {pages.length > 1 && (
          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold text-slate-600 dark:text-slate-300">
              {t.editors.targetPage}:
            </span>
            <select
              value={activePage}
              onChange={(e) => setActivePage(Number(e.target.value))}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 font-semibold"
            >
              {pages.map((p) => (
                <option key={p.page_number} value={p.page_number}>
                  #{p.page_number}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Controls Column */}
        <div className="space-y-4">
          {mode === "edit-pdf" ? (
            <>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={addTextBox}
                  className="btn-primary !px-3.5 !py-2 !text-xs"
                >
                  <Plus className="h-4 w-4" />
                  {t.editors.addTextBtn}
                </button>
                <label className="btn-secondary !px-3.5 !py-2 !text-xs cursor-pointer">
                  <ImagePlus className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                  {t.editors.addImageBtn}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={addImageOverlay}
                    className="hidden"
                  />
                </label>
              </div>

              {annotations.length > 0 && (
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  {annotations.map((ann, idx) => (
                    <div
                      key={ann.id}
                      onClick={() => {
                        setSelectedAnnId(ann.id);
                        setActivePage(ann.page);
                      }}
                      className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 text-xs cursor-pointer transition-all ${
                        ann.id === selectedAnnId
                          ? "border-violet-600 bg-violet-500/10"
                          : "border-slate-200 dark:border-slate-800 hover:border-violet-400"
                      }`}
                    >
                      <span className="truncate font-semibold">
                        #{idx + 1} (P{ann.page}):{" "}
                        {ann.type === "text" ? ann.text : "Image"}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeAnn(ann.id);
                        }}
                        className="text-red-500 hover:text-red-600 p-1"
                        aria-label={t.editors.deleteAnnotation}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {selectedAnn && selectedAnn.type === "text" && (
                <div className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5">
                  <div>
                    <label className="mb-1 block text-xs font-semibold">
                      {t.editors.annotationText}
                    </label>
                    <input
                      type="text"
                      value={selectedAnn.text || ""}
                      onChange={(e) => updateSelected({ text: e.target.value })}
                      className="input-field"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-semibold">
                        {t.editors.fontSize}
                      </label>
                      <input
                        type="number"
                        min={8}
                        max={64}
                        value={selectedAnn.fontSize || 16}
                        onChange={(e) =>
                          updateSelected({ fontSize: Number(e.target.value) || 16 })
                        }
                        className="input-field"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">
                        {t.editors.textColor}
                      </label>
                      <input
                        type="color"
                        value={selectedAnn.color || "#1E3A8A"}
                        onChange={(e) => updateSelected({ color: e.target.value })}
                        className="h-10 w-full cursor-pointer rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent p-1"
                      />
                    </div>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-3">
              {(
                [
                  ["left", t.editors.cropLeft],
                  ["top", t.editors.cropTop],
                  ["right", t.editors.cropRight],
                  ["bottom", t.editors.cropBottom],
                ] as const
              ).map(([side, label]) => (
                <div key={side}>
                  <div className="mb-1 flex justify-between text-xs font-semibold">
                    <span>{label}</span>
                    <span>{Math.round(cropRect[side] * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={40}
                    value={Math.round(cropRect[side] * 100)}
                    onChange={(e) =>
                      onCropChange({
                        ...cropRect,
                        [side]: Number(e.target.value) / 100,
                      })
                    }
                    className="w-full accent-violet-600"
                  />
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  onCropChange({ left: 0.05, top: 0.05, right: 0.05, bottom: 0.05 })
                }
                className="btn-secondary !text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {t.editors.resetCrop}
              </button>
            </div>
          )}
        </div>

        {/* Interactive Page Preview */}
        <div
          ref={previewRef}
          onPointerDown={(e) => {
            if (mode === "edit-pdf" && selectedAnnId) {
              draggingRef.current = true;
              moveSelectedOnCanvas(e);
            }
          }}
          onPointerMove={(e) => {
            if (mode === "edit-pdf" && draggingRef.current) {
              moveSelectedOnCanvas(e);
            }
          }}
          onPointerUp={() => {
            draggingRef.current = false;
          }}
          className="relative mx-auto aspect-[3/4] max-h-[360px] w-full max-w-[280px] select-none overflow-hidden rounded-xl border border-slate-300 dark:border-slate-700 bg-white shadow-inner"
        >
          {pageSrc ? (
            <img
              src={pageSrc}
              alt={`Page ${activePage}`}
              className="h-full w-full object-contain pointer-events-none"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-xs text-slate-400">
              PDF Page #{activePage}
            </div>
          )}

          {/* Annotations */}
          {mode === "edit-pdf" &&
            pageAnnotations.map((ann) => (
              <div
                key={ann.id}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedAnnId(ann.id);
                }}
                style={{
                  left: `${ann.x * 100}%`,
                  top: `${ann.y * 100}%`,
                  width: `${ann.width * 100}%`,
                  height: `${ann.height * 100}%`,
                  color: ann.color || "#1E3A8A",
                }}
                className={`absolute flex items-center justify-center rounded border-2 px-1 text-center cursor-move ${
                  ann.id === selectedAnnId
                    ? "border-violet-600 bg-violet-500/15"
                    : "border-blue-400/70 bg-white/60"
                }`}
              >
                {ann.type === "text" ? (
                  <span
                    className="truncate font-bold"
                    style={{ fontSize: `${Math.max(10, (ann.fontSize || 16) * 0.65)}px` }}
                  >
                    {ann.text}
                  </span>
                ) : (
                  ann.imageDataUrl && (
                    <img
                      src={ann.imageDataUrl}
                      alt="Annotation"
                      className="h-full w-full object-contain pointer-events-none"
                    />
                  )
                )}
              </div>
            ))}

          {/* Visual Crop Overlay */}
          {mode === "crop-pdf" && (
            <>
              <div
                style={{
                  left: `${cropRect.left * 100}%`,
                  top: `${cropRect.top * 100}%`,
                  right: `${cropRect.right * 100}%`,
                  bottom: `${cropRect.bottom * 100}%`,
                }}
                className="pointer-events-none absolute border-2 border-dashed border-violet-600 bg-violet-500/5 shadow-[0_0_0_9999px_rgba(15,23,42,0.45)]"
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
