"use client";

import React from "react";
import {
  Crop,
  FlipHorizontal2,
  FlipVertical2,
  Maximize2,
  RotateCw,
  Sparkles,
} from "lucide-react";
import { useAppContext } from "./Providers";
import type { ImageInspectResponse } from "@/lib/types";

interface ImageEditorPanelProps {
  toolId: "crop-image" | "resize-image" | "rotate-image" | "enhance-image";
  imageUrl?: string;
  imageInfo?: ImageInspectResponse;
  options: Record<string, unknown>;
  onChange: (next: Record<string, unknown>) => void;
}

export function ImageEditorPanel({
  toolId,
  imageUrl,
  imageInfo,
  options,
  onChange,
}: ImageEditorPanelProps) {
  const { t } = useAppContext();

  const num = (key: string, fallback: number) =>
    typeof options[key] === "number" ? (options[key] as number) : fallback;
  const bool = (key: string, fallback: boolean) =>
    typeof options[key] === "boolean" ? (options[key] as boolean) : fallback;

  const cropX = num("x", 0.1);
  const cropY = num("y", 0.1);
  const cropW = num("width", 0.8);
  const cropH = num("height", 0.8);

  const angle = num("angle", 90);
  const flipH = bool("flip_horizontal", false);
  const flipV = bool("flip_vertical", false);

  const sharpness = num("sharpness", 1.4);
  const contrast = num("contrast", 1.15);
  const brightness = num("brightness", 1.05);

  const aspect =
    imageInfo && imageInfo.height > 0 ? imageInfo.width / imageInfo.height : 1.5;

  const updateWidth = (w: number) => {
    const keepAspect = bool("keep_aspect", true);
    if (keepAspect && w > 0) {
      onChange({
        ...options,
        width: w,
        height: Math.max(1, Math.round(w / aspect)),
      });
    } else {
      onChange({ ...options, width: w });
    }
  };

  const updateHeight = (h: number) => {
    const keepAspect = bool("keep_aspect", true);
    if (keepAspect && h > 0) {
      onChange({
        ...options,
        height: h,
        width: Math.max(1, Math.round(h * aspect)),
      });
    } else {
      onChange({ ...options, height: h });
    }
  };

  return (
    <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-5">
      <div className="flex items-center gap-2">
        {toolId === "crop-image" && (
          <Crop className="h-4 w-4 text-violet-600 dark:text-violet-400" />
        )}
        {toolId === "resize-image" && (
          <Maximize2 className="h-4 w-4 text-violet-600 dark:text-violet-400" />
        )}
        {toolId === "rotate-image" && (
          <RotateCw className="h-4 w-4 text-violet-600 dark:text-violet-400" />
        )}
        {toolId === "enhance-image" && (
          <Sparkles className="h-4 w-4 text-violet-600 dark:text-violet-400" />
        )}
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
          {t.editors.imageEditorTitle}
        </h3>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-center">
        {/* Controls */}
        <div className="space-y-4">
          {toolId === "crop-image" && (
            <div className="space-y-3 text-xs">
              <p className="font-semibold text-slate-600 dark:text-slate-300">
                {t.editors.cropBoxLabel}
              </p>
              {(
                [
                  ["x", "X", 0, 90],
                  ["y", "Y", 0, 90],
                  ["width", "W", 10, 100],
                  ["height", "H", 10, 100],
                ] as const
              ).map(([key, label, min, max]) => {
                const val = Math.round(num(key, key === "x" || key === "y" ? 0.1 : 0.8) * 100);
                return (
                  <div key={key}>
                    <div className="mb-1 flex justify-between font-semibold">
                      <span>{label}</span>
                      <span>{val}%</span>
                    </div>
                    <input
                      type="range"
                      min={min}
                      max={max}
                      value={val}
                      onChange={(e) => {
                        const nextVal = Number(e.target.value) / 100;
                        const next = { ...options, [key]: nextVal };
                        if ((next.x as number) + (next.width as number) > 1) {
                          if (key === "x") next.width = Number((1 - nextVal).toFixed(2));
                          else next.x = Number((1 - nextVal).toFixed(2));
                        }
                        if ((next.y as number) + (next.height as number) > 1) {
                          if (key === "y") next.height = Number((1 - nextVal).toFixed(2));
                          else next.y = Number((1 - nextVal).toFixed(2));
                        }
                        onChange(next);
                      }}
                      className="w-full accent-violet-600"
                    />
                  </div>
                );
              })}
            </div>
          )}

          {toolId === "resize-image" && (
            <div className="space-y-3 text-xs">
              {imageInfo && (
                <p className="text-slate-500 dark:text-slate-400">
                  Original: {imageInfo.width} × {imageInfo.height} px
                </p>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold">
                    {t.editors.targetWidth}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    value={num("width", imageInfo?.width || 1200)}
                    onChange={(e) => updateWidth(Number(e.target.value) || 0)}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">
                    {t.editors.targetHeight}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={10000}
                    value={num("height", imageInfo?.height || 800)}
                    onChange={(e) => updateHeight(Number(e.target.value) || 0)}
                    className="input-field"
                  />
                </div>
              </div>
              <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={bool("keep_aspect", true)}
                  onChange={(e) =>
                    onChange({ ...options, keep_aspect: e.target.checked })
                  }
                  className="h-4 w-4 rounded accent-violet-600"
                />
                {t.editors.keepAspect}
              </label>
            </div>
          )}

          {toolId === "rotate-image" && (
            <div className="space-y-3 text-xs">
              <div>
                <label className="mb-1.5 block font-semibold">
                  {t.editors.rotateAngle}: {angle}°
                </label>
                <div className="flex flex-wrap gap-2">
                  {[0, 90, 180, 270].map((deg) => (
                    <button
                      key={deg}
                      type="button"
                      onClick={() => onChange({ ...options, angle: deg })}
                      className={`rounded-xl px-3 py-1.5 font-semibold border transition-all ${
                        angle === deg
                          ? "border-violet-600 bg-violet-600 text-white"
                          : "border-slate-200 dark:border-slate-700 hover:border-violet-400"
                      }`}
                    >
                      {deg}°
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onChange({ ...options, flip_horizontal: !flipH })
                  }
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 font-semibold transition-all ${
                    flipH
                      ? "border-violet-600 bg-violet-500/15 text-violet-700 dark:text-violet-300"
                      : "border-slate-200 dark:border-slate-700"
                  }`}
                >
                  <FlipHorizontal2 className="h-4 w-4" />
                  {t.editors.flipH}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChange({ ...options, flip_vertical: !flipV })
                  }
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 font-semibold transition-all ${
                    flipV
                      ? "border-violet-600 bg-violet-500/15 text-violet-700 dark:text-violet-300"
                      : "border-slate-200 dark:border-slate-700"
                  }`}
                >
                  <FlipVertical2 className="h-4 w-4" />
                  {t.editors.flipV}
                </button>
              </div>
            </div>
          )}

          {toolId === "enhance-image" && (
            <div className="space-y-3 text-xs">
              {(
                [
                  ["sharpness", t.editors.sharpness, sharpness],
                  ["contrast", t.editors.contrast, contrast],
                  ["brightness", t.editors.brightness, brightness],
                ] as const
              ).map(([key, label, val]) => (
                <div key={key}>
                  <div className="mb-1 flex justify-between font-semibold">
                    <span>{label}</span>
                    <span>{val.toFixed(2)}×</span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={2.2}
                    step={0.05}
                    value={val}
                    onChange={(e) =>
                      onChange({ ...options, [key]: Number(e.target.value) })
                    }
                    className="w-full accent-violet-600"
                  />
                </div>
              ))}

              <label className="inline-flex items-center gap-2 font-semibold cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={bool("upscale_2x", false)}
                  onChange={(e) =>
                    onChange({ ...options, upscale_2x: e.target.checked })
                  }
                  className="h-4 w-4 rounded accent-violet-600"
                />
                {t.editors.upscale2x}
              </label>
            </div>
          )}
        </div>

        {/* Live Visual Preview */}
        <div className="bg-checkerboard relative flex h-64 items-center justify-center overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 p-3">
          {imageUrl ? (
            <div className="relative max-h-full max-w-full overflow-hidden">
              <img
                src={imageUrl}
                alt="Live editor preview"
                style={{
                  transform:
                    toolId === "rotate-image"
                      ? `rotate(${angle}deg) scaleX(${flipH ? -1 : 1}) scaleY(${flipV ? -1 : 1})`
                      : undefined,
                  filter:
                    toolId === "enhance-image"
                      ? `contrast(${contrast}) brightness(${brightness})`
                      : undefined,
                }}
                className="max-h-56 max-w-full object-contain transition-all duration-200"
              />
              {toolId === "crop-image" && (
                <div
                  style={{
                    left: `${cropX * 100}%`,
                    top: `${cropY * 100}%`,
                    width: `${cropW * 100}%`,
                    height: `${cropH * 100}%`,
                  }}
                  className="pointer-events-none absolute border-2 border-violet-500 shadow-[0_0_0_9999px_rgba(15,23,42,0.5)]"
                />
              )}
            </div>
          ) : (
            <span className="text-xs text-slate-400">Preview</span>
          )}
        </div>
      </div>
    </div>
  );
}
