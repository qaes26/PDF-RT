"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertCircle,
  Eye,
  EyeOff,
  FilePlus2,
  FileText,
  Loader2,
  Play,
  SlidersHorizontal,
  Trash2,
  UploadCloud,
  X,
  XCircle,
} from "lucide-react";
import { useAppContext } from "./Providers";
import {
  ApiError,
  cancelJob,
  inspectImage,
  inspectPdf,
  pollJobUntilDone,
  startJobUpload,
} from "@/lib/api";
import { formatBytes } from "@/lib/i18n";
import type {
  JobStatusResponse,
  PdfAnnotationItem,
  PdfCropMargins,
  ToolDefinition,
} from "@/lib/types";
import {
  FilePreviewPanel,
  type InspectedFileEntry,
} from "./FilePreviewPanel";
import { PageReorderGrid } from "./PageReorderGrid";
import { SignatureCanvas, type SignatureConfig } from "./SignatureCanvas";
import { InteractivePdfEditor } from "./InteractivePdfEditor";
import { ImageEditorPanel } from "./ImageEditorPanel";
import { ResultsPanel } from "./ResultsPanel";

interface UploadWorkspaceProps {
  tool: ToolDefinition;
}

type RunPhase = "idle" | "uploading" | "processing" | "done";

function matchesAcceptedExt(file: File, accepted: string[]): boolean {
  if (accepted.length === 0) return true;
  const lower = file.name.toLowerCase();
  return accepted.some((ext) => lower.endsWith(ext.toLowerCase()));
}

export function UploadWorkspace({ tool }: UploadWorkspaceProps) {
  const { locale, t, consumePendingFiles } = useAppContext();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadAbortRef = useRef<(() => void) | null>(null);
  const pollAbortRef = useRef<AbortController | null>(null);
  const objectUrlsRef = useRef<string[]>([]);

  const [entries, setEntries] = useState<InspectedFileEntry[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [options, setOptions] = useState<Record<string, unknown>>(() => ({
    ...tool.defaultOptions,
  }));
  const [composeText, setComposeText] = useState("");
  const [showPasswords, setShowPasswords] = useState<Record<string, boolean>>({});
  const [validationError, setValidationError] = useState<string | null>(null);

  // Interactive Editor States
  const [pageOrder, setPageOrder] = useState<number[]>([]);
  const [selectedPages, setSelectedPages] = useState<number[]>([]);
  const [signatureConfig, setSignatureConfig] = useState<SignatureConfig>({
    signatureDataUrl: "",
    page: 1,
    x: 0.6,
    y: 0.76,
    width: 0.25,
    height: 0.1,
  });
  const [annotations, setAnnotations] = useState<PdfAnnotationItem[]>([]);
  const [pdfCropRect, setPdfCropRect] = useState<PdfCropMargins>({
    left: 0.05,
    top: 0.05,
    right: 0.05,
    bottom: 0.05,
  });

  // Job Execution States
  const [phase, setPhase] = useState<RunPhase>("idle");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [jobState, setJobState] = useState<JobStatusResponse | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const maxFileSizeMb = 100;

  // Cleanup object URLs on unmount
  useEffect(() => {
    const urls = objectUrlsRef.current;
    return () => {
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  // Reset tool state when tool changes
  useEffect(() => {
    setOptions({ ...tool.defaultOptions });
    setValidationError(null);
    setJobState(null);
    setPhase("idle");
    setUploadProgress(0);
    setPageOrder([]);
    setSelectedPages([]);
    setAnnotations([]);
  }, [tool]);

  const inspectEntry = useCallback(async (entry: InspectedFileEntry) => {
    const lower = entry.file.name.toLowerCase();
    const isPdf = lower.endsWith(".pdf") || entry.file.type === "application/pdf";
    const isImg =
      entry.file.type.startsWith("image/") ||
      /\.(jpe?g|png|webp|bmp|tiff?)$/i.test(lower);
    const isText = /\.(txt|html?)$/i.test(lower);

    if (isText) {
      try {
        const text = await entry.file.text();
        setEntries((prev) =>
          prev.map((item) =>
            item.id === entry.id
              ? { ...item, textSnippet: text.slice(0, 2000), inspecting: false }
              : item
          )
        );
      } catch {
        setEntries((prev) =>
          prev.map((item) =>
            item.id === entry.id ? { ...item, inspecting: false } : item
          )
        );
      }
      return;
    }

    if (isPdf) {
      try {
        const pdfInfo = await inspectPdf(entry.file);
        setEntries((prev) =>
          prev.map((item) =>
            item.id === entry.id ? { ...item, pdfInfo, inspecting: false } : item
          )
        );
        if (pdfInfo.pages?.length) {
          const allPages = pdfInfo.pages.map((p) => p.page_number);
          setPageOrder((prev) => (prev.length === 0 ? allPages : prev));
        }
      } catch (err) {
        setEntries((prev) =>
          prev.map((item) =>
            item.id === entry.id
              ? {
                  ...item,
                  inspecting: false,
                  inspectError:
                    err instanceof Error ? err.message : "Failed to inspect PDF",
                }
              : item
          )
        );
      }
      return;
    }

    if (isImg) {
      try {
        const imageInfo = await inspectImage(entry.file);
        setEntries((prev) =>
          prev.map((item) =>
            item.id === entry.id
              ? { ...item, imageInfo, inspecting: false }
              : item
          )
        );
        // Seed resize defaults if resize-image
        setOptions((prev) => {
          if (
            tool.id === "resize-image" &&
            (!prev.height || prev.height === 0)
          ) {
            return {
              ...prev,
              width: imageInfo.width,
              height: imageInfo.height,
            };
          }
          return prev;
        });
      } catch {
        setEntries((prev) =>
          prev.map((item) =>
            item.id === entry.id ? { ...item, inspecting: false } : item
          )
        );
      }
      return;
    }

    setEntries((prev) =>
      prev.map((item) =>
        item.id === entry.id ? { ...item, inspecting: false } : item
      )
    );
  }, [tool.id]);

  const addFiles = useCallback(
    (incoming: File[]) => {
      if (incoming.length === 0) return;
      setValidationError(null);
      setJobState(null);
      setPhase("idle");

      const maxBytes = maxFileSizeMb * 1024 * 1024;
      const accepted: File[] = [];
      for (const file of incoming) {
        if (!matchesAcceptedExt(file, tool.acceptedExtensions)) {
          setValidationError(
            locale === "ar"
              ? `الصيغة غير مدعومة للملف "${file.name}". الصيغ المقبولة: ${tool.acceptedExtensions.join(", ")}`
              : `Unsupported format for "${file.name}". Accepted: ${tool.acceptedExtensions.join(", ")}`
          );
          continue;
        }
        if (file.size > maxBytes) {
          setValidationError(
            locale === "ar"
              ? `حجم الملف "${file.name}" يتجاوز الحد المسموح (${maxFileSizeMb} MB).`
              : `File "${file.name}" exceeds the max limit (${maxFileSizeMb} MB).`
          );
          continue;
        }
        accepted.push(file);
      }

      if (accepted.length === 0) return;

      const newEntries: InspectedFileEntry[] = accepted.map((file, idx) => {
        const isImg =
          file.type.startsWith("image/") ||
          /\.(jpe?g|png|webp|bmp|tiff?)$/i.test(file.name);
        let objectUrl: string | undefined;
        if (isImg) {
          objectUrl = URL.createObjectURL(file);
          objectUrlsRef.current.push(objectUrl);
        }
        return {
          id: `${Date.now()}-${idx}-${file.name}`,
          file,
          objectUrl,
          inspecting:
            file.name.toLowerCase().endsWith(".pdf") ||
            isImg ||
            /\.(txt|html?)$/i.test(file.name),
        };
      });

      setEntries((prev) => {
        const combined = tool.multiple ? [...prev, ...newEntries] : [newEntries[0]];
        if (tool.maxFiles && combined.length > tool.maxFiles) {
          return combined.slice(0, tool.maxFiles);
        }
        return combined;
      });

      const toInspect = tool.multiple ? newEntries : [newEntries[0]];
      toInspect.forEach((entry) => {
        void inspectEntry(entry);
      });
    },
    [inspectEntry, locale, maxFileSizeMb, tool.acceptedExtensions, tool.maxFiles, tool.multiple]
  );

  // Consume any files dropped on homepage hero box
  useEffect(() => {
    const pending = consumePendingFiles();
    if (pending.length > 0) {
      addFiles(pending);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const removeEntry = (id: string) => {
    setEntries((prev) => {
      const target = prev.find((e) => e.id === id);
      if (target?.objectUrl) URL.revokeObjectURL(target.objectUrl);
      return prev.filter((e) => e.id !== id);
    });
    setPageOrder([]);
    setSelectedPages([]);
  };

  const clearAllFiles = () => {
    entries.forEach((e) => {
      if (e.objectUrl) URL.revokeObjectURL(e.objectUrl);
    });
    setEntries([]);
    setPageOrder([]);
    setSelectedPages([]);
    setJobState(null);
    setPhase("idle");
    setValidationError(null);
  };

  const handleUseComposedText = () => {
    if (!composeText.trim() || !tool.allowTextCompose) return;
    const ext = tool.allowTextCompose === "html" ? "html" : "txt";
    const mime = ext === "html" ? "text/html" : "text/plain";
    const file = new File([composeText], `document.${ext}`, { type: mime });
    addFiles([file]);
  };

  const handleReorderFiles = (fromIdx: number, toIdx: number) => {
    setEntries((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  const primaryPdfPages = useMemo(() => {
    return entries[0]?.pdfInfo?.pages || [];
  }, [entries]);

  const handleStartProcess = async () => {
    setValidationError(null);

    let filesToSend = entries.map((e) => e.file);
    if (
      filesToSend.length === 0 &&
      tool.allowTextCompose &&
      composeText.trim().length > 0
    ) {
      const ext = tool.allowTextCompose === "html" ? "html" : "txt";
      const mime = ext === "html" ? "text/html" : "text/plain";
      filesToSend = [new File([composeText], `document.${ext}`, { type: mime })];
    }

    const minRequired = tool.minFiles || 1;
    if (filesToSend.length < minRequired) {
      setValidationError(
        minRequired > 1
          ? locale === "ar"
            ? `تتطلب هذه الأداة رفع ${minRequired} ملفات على الأقل.`
            : `This tool requires at least ${minRequired} files.`
          : t.workspace.needMoreFiles
      );
      return;
    }

    // Validate required tool options
    for (const opt of tool.options) {
      if (opt.required) {
        const val = options[opt.key];
        if (val === undefined || val === null || String(val).trim() === "") {
          setValidationError(
            locale === "ar"
              ? `يرجى تعبئة الحقل المطلوب: ${opt.label.ar}`
              : `Please fill required field: ${opt.label.en}`
          );
          return;
        }
      }
    }

    if (
      (tool.id === "delete-pdf-pages" || tool.id === "extract-pdf-pages") &&
      selectedPages.length === 0
    ) {
      setValidationError(
        locale === "ar"
          ? "يرجى تحديد صفحة واحدة على الأقل من الشبكة."
          : "Please select at least one page from the grid."
      );
      return;
    }

    if (tool.id === "sign-pdf" && !signatureConfig.signatureDataUrl) {
      setValidationError(
        locale === "ar"
          ? "يرجى رسم التوقيع أو كتابته أو رفع صورة توقيع أولاً."
          : "Please draw, type, or upload a signature first."
      );
      return;
    }

    // Assemble final options payload
    const payloadOptions: Record<string, unknown> = { ...options };
    if (tool.id === "reorder-pdf-pages") {
      payloadOptions.order =
        pageOrder.length > 0
          ? pageOrder
          : primaryPdfPages.map((p) => p.page_number);
    } else if (
      tool.id === "delete-pdf-pages" ||
      tool.id === "extract-pdf-pages"
    ) {
      payloadOptions.pages = selectedPages;
    } else if (tool.id === "rotate-pdf") {
      payloadOptions.pages =
        selectedPages.length > 0 ? selectedPages : "all";
      payloadOptions.angle = Number(payloadOptions.angle || 90);
    } else if (tool.id === "protect-pdf") {
      if (!payloadOptions.owner_password) {
        payloadOptions.owner_password = payloadOptions.user_password || "";
      }
    } else if (tool.id === "pdf-to-jpg" || tool.id === "pdf-to-png") {
      payloadOptions.dpi = Number(payloadOptions.dpi || 200);
    } else if (tool.id === "sign-pdf") {
      payloadOptions.signature_data_url = signatureConfig.signatureDataUrl;
      payloadOptions.page = signatureConfig.page;
      payloadOptions.x = signatureConfig.x;
      payloadOptions.y = signatureConfig.y;
      payloadOptions.width = signatureConfig.width;
      payloadOptions.height = signatureConfig.height;
    } else if (tool.id === "edit-pdf") {
      payloadOptions.annotations = annotations;
    } else if (tool.id === "crop-pdf") {
      payloadOptions.pages = "all";
      payloadOptions.left = pdfCropRect.left;
      payloadOptions.top = pdfCropRect.top;
      payloadOptions.right = Number((1 - pdfCropRect.right).toFixed(3));
      payloadOptions.bottom = Number((1 - pdfCropRect.bottom).toFixed(3));
    } else if (tool.id === "resize-image") {
      payloadOptions.mode = "pixels";
    } else if (tool.id === "crop-image") {
      payloadOptions.normalized = true;
    }

    setPhase("uploading");
    setUploadProgress(0);
    setCancelling(false);
    setJobState(null);

    const uploadHandle = startJobUpload(
      tool.id,
      filesToSend,
      payloadOptions,
      (pct) => setUploadProgress(pct)
    );
    uploadAbortRef.current = uploadHandle.abort;

    try {
      const initialJob = await uploadHandle.promise;
      setJobState(initialJob);

      if (
        initialJob.status === "completed" ||
        initialJob.status === "failed" ||
        initialJob.status === "cancelled"
      ) {
        setPhase("done");
        return;
      }

      setPhase("processing");
      const pollController = new AbortController();
      pollAbortRef.current = pollController;

      const finalJob = await pollJobUntilDone(
        initialJob.job_id,
        (updated) => setJobState(updated),
        pollController.signal
      );
      setJobState(finalJob);
      setPhase("done");
    } catch (err) {
      if (err instanceof ApiError && err.status === 499) {
        setJobState({
          job_id: jobState?.job_id || "cancelled",
          tool_id: tool.id,
          status: "cancelled",
          progress: 0,
          message: "Cancelled by user.",
          message_ar: "تم إلغاء العملية بواسطة المستخدم.",
          outputs: [],
          stats: {},
        });
        setPhase("done");
        return;
      }
      const errMsg = err instanceof Error ? err.message : t.common.errorGeneric;
      setJobState({
        job_id: jobState?.job_id || "error",
        tool_id: tool.id,
        status: "failed",
        progress: 0,
        message: errMsg,
        message_ar: errMsg,
        outputs: [],
        stats: {},
        error: errMsg,
      });
      setPhase("done");
    }
  };

  const handleCancel = async () => {
    setCancelling(true);
    if (phase === "uploading") {
      uploadAbortRef.current?.();
      return;
    }
    if (phase === "processing" && jobState?.job_id) {
      try {
        const cancelled = await cancelJob(jobState.job_id);
        pollAbortRef.current?.abort();
        setJobState(cancelled);
        setPhase("done");
      } catch {
        pollAbortRef.current?.abort();
        setPhase("done");
      }
    }
  };

  const isRunning = phase === "uploading" || phase === "processing";

  const overallProgress =
    phase === "uploading"
      ? Math.round(uploadProgress * 0.4)
      : phase === "processing"
        ? Math.min(99, 40 + Math.round((jobState?.progress || 0) * 0.6))
        : 100;

  const statusText =
    cancelling
      ? t.workspace.cancelling
      : phase === "uploading"
        ? `${t.workspace.uploading} (${uploadProgress}%)`
        : locale === "ar"
          ? jobState?.message_ar || jobState?.message || t.workspace.processing
          : jobState?.message || jobState?.message_ar || t.workspace.processing;

  return (
    <div className="space-y-6">
      {/* 1. Dropzone */}
      {phase !== "done" && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!isRunning) setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            if (!isRunning && e.dataTransfer.files?.length) {
              addFiles(Array.from(e.dataTransfer.files));
            }
          }}
          className={`relative rounded-3xl border-2 border-dashed p-8 sm:p-10 text-center transition-all duration-200 ${
            dragOver
              ? "border-violet-500 bg-violet-500/10 scale-[1.01]"
              : "border-slate-300 dark:border-slate-700 bg-white/75 dark:bg-slate-900/65 hover:border-violet-400/80"
          } ${isRunning ? "pointer-events-none opacity-60" : ""}`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept={tool.acceptMime}
            multiple={tool.multiple}
            onChange={(e) => {
              if (e.target.files?.length) {
                addFiles(Array.from(e.target.files));
                e.target.value = "";
              }
            }}
            className="hidden"
          />

          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#1E3A8A] via-[#6D28D9] to-[#8B5CF6] text-white shadow-lg shadow-violet-600/25">
            <UploadCloud className="h-8 w-8" />
          </div>

          <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white">
            {t.workspace.dropTitle}
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {t.workspace.dropSubtitle}
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              data-testid="select-files-btn"
              className="btn-primary px-6 py-3"
            >
              <FilePlus2 className="h-4 w-4" />
              {entries.length > 0 && tool.multiple
                ? t.workspace.addMoreFiles
                : t.workspace.selectFiles}
            </button>

            {entries.length > 0 && (
              <button
                type="button"
                onClick={clearAllFiles}
                className="btn-secondary"
              >
                <Trash2 className="h-4 w-4 text-red-500" />
                {t.workspace.clearAll}
              </button>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span>
              {t.workspace.acceptedTypes}:{" "}
              <strong className="text-slate-700 dark:text-slate-200">
                {tool.acceptedExtensions.join(", ")}
              </strong>
            </span>
            <span>•</span>
            <span>
              {t.workspace.maxLimitNote}:{" "}
              <strong className="text-slate-700 dark:text-slate-200">
                {maxFileSizeMb} {t.workspace.mb}
              </strong>
            </span>
          </div>
        </div>
      )}

      {/* Optional Direct Text/HTML Composer */}
      {tool.allowTextCompose && entries.length === 0 && phase !== "done" && (
        <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
              {t.workspace.orPasteText}
            </label>
            {composeText.trim() && (
              <button
                type="button"
                onClick={handleUseComposedText}
                className="btn-secondary !py-1.5 !px-3 !text-xs"
              >
                {t.workspace.useTypedContent}
              </button>
            )}
          </div>
          <textarea
            rows={5}
            value={composeText}
            onChange={(e) => setComposeText(e.target.value)}
            placeholder={
              tool.allowTextCompose === "html"
                ? t.workspace.pastePlaceholderHtml
                : t.workspace.pastePlaceholderTxt
            }
            className="input-field font-mono text-xs"
          />
        </div>
      )}

      {/* Validation Error Banner */}
      {validationError && (
        <div className="flex items-center gap-3 rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-sm font-medium text-red-700 dark:text-red-300">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>{validationError}</span>
        </div>
      )}

      {/* 2. Uploaded Files List */}
      {entries.length > 0 && phase !== "done" && (
        <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {t.workspace.uploadedFiles} ({entries.length})
            </h3>
          </div>

          <div className="space-y-2">
            {entries.map((entry, idx) => {
              const ext = entry.file.name.includes(".")
                ? entry.file.name.split(".").pop()?.toUpperCase() || "FILE"
                : "FILE";
              return (
                <div
                  key={entry.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-950/70 px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {entry.objectUrl ? (
                      <img
                        src={entry.objectUrl}
                        alt={entry.file.name}
                        className="h-9 w-9 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                      />
                    ) : (
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-400">
                        <FileText className="h-4 w-4" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        {tool.id === "compare-pdf" && (
                          <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                            {idx === 0
                              ? t.workspace.compareLabelA
                              : t.workspace.compareLabelB}
                          </span>
                        )}
                        <p className="truncate text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                          {entry.file.name}
                        </p>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {formatBytes(entry.file.size, locale)} • {ext}
                        {entry.pdfInfo
                          ? ` • ${entry.pdfInfo.page_count} ${t.common.pagesUnit}`
                          : ""}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isRunning}
                    onClick={() => removeEntry(entry.id)}
                    aria-label={t.workspace.removeFile}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-red-500/10 hover:text-red-500 transition-colors disabled:opacity-40"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. File Preview Panel */}
      {entries.length > 0 && phase !== "done" && (
        <FilePreviewPanel
          entries={entries}
          isCompareMode={tool.editorMode === "compare"}
        />
      )}

      {/* 4. Interactive Specialized Editors */}
      {entries.length > 0 && phase !== "done" && tool.editorMode === "page-grid" && (
        <PageReorderGrid
          mode={
            tool.pageSelectionMode === "select-delete"
              ? "select-delete"
              : tool.pageSelectionMode === "select-extract"
                ? "select-extract"
                : tool.pageSelectionMode === "select-rotate"
                  ? "select-rotate"
                  : tool.id === "reorder-pdf-pages"
                    ? "reorder-pages"
                    : "reorder-files"
          }
          pdfPages={primaryPdfPages}
          pageOrder={pageOrder}
          onPageOrderChange={setPageOrder}
          selectedPages={selectedPages}
          onSelectedPagesChange={setSelectedPages}
          fileEntries={entries}
          onReorderFiles={handleReorderFiles}
        />
      )}

      {entries.length > 0 && phase !== "done" && tool.editorMode === "signature" && (
        <SignatureCanvas
          pages={primaryPdfPages}
          value={signatureConfig}
          onChange={setSignatureConfig}
        />
      )}

      {entries.length > 0 && phase !== "done" && tool.editorMode === "pdf-edit" && (
        <InteractivePdfEditor
          mode={tool.id === "crop-pdf" ? "crop-pdf" : "edit-pdf"}
          pages={primaryPdfPages}
          annotations={annotations}
          onAnnotationsChange={setAnnotations}
          cropRect={pdfCropRect}
          onCropChange={setPdfCropRect}
        />
      )}

      {entries.length > 0 && phase !== "done" && tool.editorMode === "image-edit" && (
        <ImageEditorPanel
          toolId={
            tool.id as
              | "crop-image"
              | "resize-image"
              | "rotate-image"
              | "enhance-image"
          }
          imageUrl={entries[0]?.objectUrl}
          imageInfo={entries[0]?.imageInfo}
          options={options}
          onChange={setOptions}
        />
      )}

      {/* 5. Declarative Tool Options */}
      {tool.options.length > 0 && phase !== "done" && (
        <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-violet-600 dark:text-violet-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {t.workspace.optionsTitle}
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {tool.options.map((opt) => {
              if (opt.showWhen) {
                if (options[opt.showWhen.key] !== opt.showWhen.equals) {
                  return null;
                }
              }

              const currentVal = options[opt.key] ?? opt.defaultValue;

              if (opt.type === "select") {
                return (
                  <div key={opt.key}>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {opt.label[locale]}
                    </label>
                    <select
                      value={String(currentVal)}
                      onChange={(e) =>
                        setOptions((prev) => ({
                          ...prev,
                          [opt.key]: e.target.value,
                        }))
                      }
                      className="input-field"
                    >
                      {opt.choices?.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label[locale]}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              }

              if (opt.type === "boolean") {
                return (
                  <label
                    key={opt.key}
                    className="flex items-center gap-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white/60 dark:bg-slate-950/50 px-3.5 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(currentVal)}
                      onChange={(e) =>
                        setOptions((prev) => ({
                          ...prev,
                          [opt.key]: e.target.checked,
                        }))
                      }
                      className="h-4 w-4 rounded accent-violet-600"
                    />
                    <span>{opt.label[locale]}</span>
                  </label>
                );
              }

              if (opt.type === "range") {
                return (
                  <div key={opt.key}>
                    <div className="mb-1.5 flex justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <span>{opt.label[locale]}</span>
                      <span>{String(currentVal)}</span>
                    </div>
                    <input
                      type="range"
                      min={opt.min ?? 0}
                      max={opt.max ?? 100}
                      step={opt.step ?? 1}
                      value={Number(currentVal)}
                      onChange={(e) =>
                        setOptions((prev) => ({
                          ...prev,
                          [opt.key]: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-violet-600"
                    />
                  </div>
                );
              }

              if (opt.type === "color") {
                return (
                  <div key={opt.key}>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {opt.label[locale]}
                    </label>
                    <input
                      type="color"
                      value={String(currentVal)}
                      onChange={(e) =>
                        setOptions((prev) => ({
                          ...prev,
                          [opt.key]: e.target.value,
                        }))
                      }
                      className="h-10 w-full cursor-pointer rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent p-1"
                    />
                  </div>
                );
              }

              if (opt.type === "password") {
                const visible = Boolean(showPasswords[opt.key]);
                return (
                  <div key={opt.key}>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {opt.label[locale]}
                    </label>
                    <div className="relative">
                      <input
                        type={visible ? "text" : "password"}
                        value={String(currentVal || "")}
                        placeholder={opt.placeholder?.[locale]}
                        onChange={(e) =>
                          setOptions((prev) => ({
                            ...prev,
                            [opt.key]: e.target.value,
                          }))
                        }
                        className="input-field pe-10"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setShowPasswords((p) => ({
                            ...p,
                            [opt.key]: !visible,
                          }))
                        }
                        className="absolute inset-y-0 end-0 flex items-center px-3 text-slate-400 hover:text-slate-600"
                      >
                        {visible ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              }

              return (
                <div key={opt.key}>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {opt.label[locale]}
                  </label>
                  <input
                    type={opt.type === "number" ? "number" : "text"}
                    min={opt.min}
                    max={opt.max}
                    value={String(currentVal ?? "")}
                    placeholder={opt.placeholder?.[locale]}
                    onChange={(e) =>
                      setOptions((prev) => ({
                        ...prev,
                        [opt.key]:
                          opt.type === "number"
                            ? Number(e.target.value)
                            : e.target.value,
                      }))
                    }
                    className="input-field"
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 6. Progress Bar OR Start Action */}
      {isRunning ? (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-panel rounded-2xl p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 text-sm font-bold text-slate-900 dark:text-white">
              <Loader2 className="h-5 w-5 animate-spin text-violet-600 dark:text-violet-400" />
              <span>{statusText}</span>
            </div>
            <span className="text-sm font-extrabold text-violet-700 dark:text-violet-300">
              {overallProgress}%
            </span>
          </div>

          <div className="h-3 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              style={{ width: `${overallProgress}%` }}
              className="h-full rounded-full bg-gradient-to-r from-[#1E3A8A] via-[#7C3AED] to-[#8B5CF6] transition-all duration-300"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={cancelling}
              onClick={handleCancel}
              data-testid="cancel-job-btn"
              className="btn-secondary !border-red-500/40 !text-red-600 dark:!text-red-400 hover:!bg-red-500/10"
            >
              <XCircle className="h-4 w-4" />
              {t.workspace.cancelBtn}
            </button>
          </div>
        </motion.div>
      ) : (
        phase !== "done" &&
        (entries.length > 0 ||
          (Boolean(tool.allowTextCompose) && composeText.trim().length > 0)) && (
          <div className="flex justify-center pt-1">
            <button
              type="button"
              onClick={handleStartProcess}
              data-testid="process-now-btn"
              className="btn-primary w-full sm:w-auto min-w-[240px] py-3.5 text-base shadow-glow"
            >
              <Play className="h-5 w-5 fill-current" />
              {t.workspace.startProcess}
            </button>
          </div>
        )
      )}

      {/* 7. Results Panel */}
      {phase === "done" && jobState && (
        <ResultsPanel
          job={jobState}
          onReset={clearAllFiles}
          onRetry={() => {
            setJobState(null);
            setPhase("idle");
          }}
        />
      )}
    </div>
  );
}
