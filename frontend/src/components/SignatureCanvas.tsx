"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Eraser, PenTool, Type, Upload } from "lucide-react";
import { useAppContext } from "./Providers";
import { getThumbnailSrc } from "./FilePreviewPanel";
import type { PdfPageInfo } from "@/lib/types";

export interface SignatureConfig {
  signatureDataUrl: string;
  page: number;
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  width: number; // normalized 0..1
  height: number; // normalized 0..1
}

interface SignatureCanvasProps {
  pages: PdfPageInfo[];
  value: SignatureConfig;
  onChange: (next: SignatureConfig) => void;
}

export function SignatureCanvas({
  pages,
  value,
  onChange,
}: SignatureCanvasProps) {
  const { t, locale } = useAppContext();
  const [tab, setTab] = useState<"draw" | "type" | "upload">("draw");
  const [penColor, setPenColor] = useState("#1E3A8A");
  const [penSize, setPenSize] = useState(3);
  const [typedText, setTypedText] = useState(locale === "ar" ? "توقيعي" : "Signature");

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const draggingPlacementRef = useRef(false);

  const exportDrawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL("image/png");
    onChange({ ...value, signatureDataUrl: dataUrl });
  }, [onChange, value]);

  // Clear drawing canvas
  const handleClearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    onChange({ ...value, signatureDataUrl: "" });
  };

  // Generate PNG dataURL when typing signature
  useEffect(() => {
    if (tab !== "type") return;
    const offscreen = document.createElement("canvas");
    offscreen.width = 520;
    offscreen.height = 180;
    const ctx = offscreen.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, offscreen.width, offscreen.height);
    if (!typedText.trim()) {
      onChange({ ...value, signatureDataUrl: "" });
      return;
    }
    ctx.fillStyle = penColor;
    ctx.font = "italic 600 54px Georgia, 'Times New Roman', serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(typedText.trim(), offscreen.width / 2, offscreen.height / 2);
    const url = offscreen.toDataURL("image/png");
    onChange({ ...value, signatureDataUrl: url });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, typedText, penColor]);

  const getPointerPos = (
    e: React.PointerEvent<HTMLCanvasElement>,
    canvas: HTMLCanvasElement
  ) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const { x, y } = getPointerPos(e, canvas);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.strokeStyle = penColor;
    ctx.lineWidth = penSize;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { x, y } = getPointerPos(e, canvas);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    exportDrawCanvas();
  };

  const handleUploadImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        onChange({ ...value, signatureDataUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  const updatePlacementFromEvent = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = previewContainerRef.current;
    if (!box) return;
    const rect = box.getBoundingClientRect();
    const normX = Math.max(
      0,
      Math.min(1 - value.width, (e.clientX - rect.left) / rect.width - value.width / 2)
    );
    const normY = Math.max(
      0,
      Math.min(1 - value.height, (e.clientY - rect.top) / rect.height - value.height / 2)
    );
    onChange({
      ...value,
      x: Number(normX.toFixed(3)),
      y: Number(normY.toFixed(3)),
    });
  };

  const activePage =
    pages.find((p) => p.page_number === value.page) || pages[0];
  const pageSrc = getThumbnailSrc(
    activePage?.thumbnail_data_url,
    activePage?.thumbnail_base64,
    activePage?.thumbnail_url
  );

  return (
    <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <PenTool className="h-4 w-4 text-violet-600 dark:text-violet-400" />
          {t.editors.signatureTitle}
        </h3>

        <div className="flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100/70 dark:bg-slate-800/70 p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setTab("draw")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition-all ${
              tab === "draw"
                ? "bg-white dark:bg-slate-900 text-violet-700 dark:text-violet-300 shadow-sm"
                : "text-slate-600 dark:text-slate-300"
            }`}
          >
            <PenTool className="h-3.5 w-3.5" />
            {t.editors.drawTab}
          </button>
          <button
            type="button"
            onClick={() => setTab("type")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition-all ${
              tab === "type"
                ? "bg-white dark:bg-slate-900 text-violet-700 dark:text-violet-300 shadow-sm"
                : "text-slate-600 dark:text-slate-300"
            }`}
          >
            <Type className="h-3.5 w-3.5" />
            {t.editors.typeTab}
          </button>
          <button
            type="button"
            onClick={() => setTab("upload")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition-all ${
              tab === "upload"
                ? "bg-white dark:bg-slate-900 text-violet-700 dark:text-violet-300 shadow-sm"
                : "text-slate-600 dark:text-slate-300"
            }`}
          >
            <Upload className="h-3.5 w-3.5" />
            {t.editors.uploadTab}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Left: Create signature */}
        <div className="space-y-3">
          {tab === "draw" && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">
                    {t.editors.penColor}:
                  </span>
                  {["#1E3A8A", "#0F172A", "#7C3AED", "#DC2626"].map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setPenColor(c)}
                      style={{ backgroundColor: c }}
                      className={`h-5 w-5 rounded-full border-2 ${
                        penColor === c
                          ? "border-violet-500 scale-110"
                          : "border-white dark:border-slate-700"
                      }`}
                    />
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">
                    {t.editors.penSize}:
                  </span>
                  <input
                    type="range"
                    min={1}
                    max={8}
                    value={penSize}
                    onChange={(e) => setPenSize(Number(e.target.value))}
                    className="w-20 accent-violet-600"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleClearCanvas}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Eraser className="h-3.5 w-3.5" />
                  {t.editors.clearCanvas}
                </button>
              </div>

              <div className="overflow-hidden rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-white">
                <canvas
                  ref={canvasRef}
                  width={520}
                  height={200}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerLeave={handlePointerUp}
                  className="w-full h-44 touch-none cursor-crosshair"
                />
              </div>
            </>
          )}

          {tab === "type" && (
            <div className="space-y-3">
              <input
                type="text"
                value={typedText}
                onChange={(e) => setTypedText(e.target.value)}
                placeholder={t.editors.typedSigPlaceholder}
                className="input-field"
              />
              <div className="flex items-center gap-2 text-xs">
                <span className="font-semibold text-slate-600 dark:text-slate-300">
                  {t.editors.penColor}:
                </span>
                {["#1E3A8A", "#0F172A", "#7C3AED"].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setPenColor(c)}
                    style={{ backgroundColor: c }}
                    className={`h-5 w-5 rounded-full border-2 ${
                      penColor === c ? "border-violet-500 scale-110" : "border-white"
                    }`}
                  />
                ))}
              </div>
              {value.signatureDataUrl && (
                <div className="flex h-32 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white p-4">
                  <img
                    src={value.signatureDataUrl}
                    alt="Typed signature"
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
              )}
            </div>
          )}

          {tab === "upload" && (
            <div className="space-y-3">
              <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-violet-400/50 bg-violet-500/5 p-6 text-center hover:bg-violet-500/10 transition-colors">
                <Upload className="h-6 w-6 text-violet-600 dark:text-violet-400" />
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {t.editors.uploadSigBtn}
                </span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleUploadImage}
                  className="hidden"
                />
              </label>
              {value.signatureDataUrl && (
                <div className="flex h-28 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white p-3">
                  <img
                    src={value.signatureDataUrl}
                    alt="Uploaded signature"
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {t.editors.targetPage}
              </label>
              <input
                type="number"
                min={1}
                max={Math.max(1, pages.length)}
                value={value.page}
                onChange={(e) =>
                  onChange({
                    ...value,
                    page: Math.max(
                      1,
                      Math.min(Math.max(1, pages.length), Number(e.target.value) || 1)
                    ),
                  })
                }
                className="input-field"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {t.editors.sigWidth}: {Math.round(value.width * 100)}%
              </label>
              <input
                type="range"
                min={10}
                max={60}
                value={Math.round(value.width * 100)}
                onChange={(e) => {
                  const w = Number(e.target.value) / 100;
                  onChange({
                    ...value,
                    width: w,
                    height: Number((w * 0.4).toFixed(3)),
                  });
                }}
                className="w-full accent-violet-600 mt-2"
              />
            </div>
          </div>
        </div>

        {/* Right: Interactive Placement Preview */}
        <div className="space-y-2">
          <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
            {t.editors.placementHint}
          </p>
          <div
            ref={previewContainerRef}
            onPointerDown={(e) => {
              draggingPlacementRef.current = true;
              updatePlacementFromEvent(e);
            }}
            onPointerMove={(e) => {
              if (draggingPlacementRef.current) {
                updatePlacementFromEvent(e);
              }
            }}
            onPointerUp={() => {
              draggingPlacementRef.current = false;
            }}
            className="relative mx-auto aspect-[3/4] max-h-[340px] w-full max-w-[270px] select-none overflow-hidden rounded-xl border border-slate-300 dark:border-slate-700 bg-white shadow-inner cursor-crosshair"
          >
            {pageSrc ? (
              <img
                src={pageSrc}
                alt={`Page ${value.page}`}
                className="h-full w-full object-contain pointer-events-none"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-xs text-slate-400">
                PDF Page #{value.page}
              </div>
            )}

            <div
              style={{
                left: `${value.x * 100}%`,
                top: `${value.y * 100}%`,
                width: `${value.width * 100}%`,
                height: `${value.height * 100}%`,
              }}
              className="pointer-events-none absolute flex items-center justify-center rounded border-2 border-violet-600 bg-violet-500/10 p-0.5 shadow-sm"
            >
              {value.signatureDataUrl ? (
                <img
                  src={value.signatureDataUrl}
                  alt="Signature overlay"
                  className="h-full w-full object-contain"
                />
              ) : (
                <span className="text-[10px] font-bold text-violet-700">
                  SIGN
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
