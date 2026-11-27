"use client";

import React, { useEffect, useMemo } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  FileWarning,
  Info,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useAppContext } from "@/components/Providers";
import { ToolCard, ToolIcon } from "@/components/ToolCard";
import { UploadWorkspace } from "@/components/UploadWorkspace";
import { CATEGORIES, getToolBySlug, getToolsByCategory } from "@/lib/tools";
import type { CapabilitiesResponse, ToolDefinition } from "@/lib/types";

interface CapabilityNotice {
  severity: "info" | "warning";
  title: { ar: string; en: string };
  body: { ar: string; en: string };
}

function getCapabilityNotice(
  tool: ToolDefinition,
  capabilities: CapabilitiesResponse | null
): CapabilityNotice | null {
  if (!capabilities || !tool.capabilityHint) return null;

  if (tool.capabilityHint === "libreoffice_or_edge") {
    if (!capabilities.libreoffice.available && capabilities.edge_headless.available) {
      return {
        severity: "info",
        title: {
          ar: "محرك التحويل البديل مفعّل (Edge Headless)",
          en: "Edge Headless Fallback Engine Active",
        },
        body: {
          ar: "LibreOffice (soffice) غير مثبّت حالياً كخيار إضافي، لذا سيتم التحويل تلقائياً عبر متصفح Edge Headless بجودة عالية. يمكن تثبيت LibreOffice للحصول على مطابقة 100% للمستندات المعقدة.",
          en: "Optional LibreOffice (soffice) is not installed; conversions automatically run via Edge Headless with clean layout fidelity. Install LibreOffice for maximum Office fidelity.",
        },
      };
    }
    if (!capabilities.libreoffice.available && !capabilities.edge_headless.available) {
      return {
        severity: "warning",
        title: {
          ar: "وضع التوافق الأساسي (LibreOffice وEdge غير متوفرين)",
          en: "Basic Python Fallback Active",
        },
        body: {
          ar: "لم يتم العثور على LibreOffice أو Edge Headless؛ سيعمل المحرك الأساسي المدمج مع تنسيق مبسّط للجداول والفقرات.",
          en: "Neither LibreOffice nor Edge Headless was detected; the built-in Python renderer will be used with simplified layout styling.",
        },
      };
    }
  }

  if (tool.capabilityHint === "libreoffice_or_native") {
    if (!capabilities.libreoffice.available) {
      return {
        severity: "info",
        title: {
          ar: "محرك عرض الشرائح المدمج نشط",
          en: "Native Slide Renderer Active",
        },
        body: {
          ar: "LibreOffice غير مثبّت حالياً، لذا يتم تصيير شرائح PowerPoint عبر المحرك المدمج (python-pptx + Pillow + PyMuPDF).",
          en: "Optional LibreOffice is not installed; slides render through the built-in Python slide engine (python-pptx + Pillow + PyMuPDF).",
        },
      };
    }
  }

  if (tool.capabilityHint === "ocr") {
    if (!capabilities.tesseract.available && !capabilities.rapidocr.available) {
      return {
        severity: "warning",
        title: {
          ar: "محركات OCR غير متوفرة حالياً",
          en: "OCR Engines Currently Unavailable",
        },
        body: {
          ar: "لم يتم اكتشاف Tesseract أو RapidOCR. سيتم استخراج النصوص الرقمية المضمّنة فقط دون قراءة الصفحات المصوّرة.",
          en: "Neither Tesseract nor RapidOCR was detected. Digital text extraction works normally, but scanned image pages cannot be OCR-decoded until an OCR engine is available.",
        },
      };
    }
    if (!capabilities.tesseract.available && capabilities.rapidocr.available) {
      return {
        severity: "info",
        title: {
          ar: "التعرف الضوئي عبر RapidOCR نشط",
          en: "RapidOCR Fallback Active for Scanned Pages",
        },
        body: {
          ar: "Tesseract غير مثبّت، لذا يعمل محرك RapidOCR (ONNX) تلقائياً لقراءة الصفحات الممسوحة ضوئياً.",
          en: "Tesseract binary is not installed; RapidOCR (ONNX) automatically handles scanned image pages.",
        },
      };
    }
  }

  if (tool.capabilityHint === "rembg" && !capabilities.rembg.available) {
    return {
      severity: "warning",
      title: {
        ar: "مكتبة rembg غير متوفرة حالياً",
        en: "Optional rembg Engine Unavailable",
      },
      body: {
        ar: capabilities.rembg.note
          ? `ملاحظة الخادم: ${capabilities.rembg.note}`
          : "مكتبة rembg غير متاحة في هذه البيئة؛ قد يعمل بديل تقليدي أو يتطلب تثبيت rembg في بيئة التشغيل.",
        en: capabilities.rembg.note
          ? `Server note: ${capabilities.rembg.note}`
          : "The rembg AI segmentation package is not available in this environment; verify Admin Capabilities for status.",
      },
    };
  }

  return null;
}

export default function DedicatedToolPage() {
  const params = useParams<{ slug: string }>();
  const rawSlug = params?.slug;
  const slug = Array.isArray(rawSlug) ? rawSlug[0] : rawSlug || "";

  const { locale, t, capabilities } = useAppContext();
  const tool = useMemo(() => getToolBySlug(slug), [slug]);

  const categoryMeta = useMemo(
    () => (tool ? CATEGORIES.find((c) => c.id === tool.category) : undefined),
    [tool]
  );

  const relatedTools = useMemo(() => {
    if (!tool) return [];
    return getToolsByCategory(tool.category)
      .filter((item) => item.id !== tool.id)
      .slice(0, 4);
  }, [tool]);

  const capabilityNotice = useMemo(
    () => (tool ? getCapabilityNotice(tool, capabilities) : null),
    [tool, capabilities]
  );

  useEffect(() => {
    if (tool) {
      document.title = `${tool.title[locale]} | PDF Master`;
    }
  }, [tool, locale]);

  const BackArrow = locale === "ar" ? ArrowRight : ArrowLeft;
  const CrumbChevron = locale === "ar" ? ChevronLeft : ChevronRight;

  if (!tool) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="glass-panel rounded-3xl p-10 text-center space-y-5">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-red-500/10 text-red-500">
            <FileWarning className="h-8 w-8" />
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
            {locale === "ar" ? "الأداة غير موجودة" : "Tool Not Found"}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {locale === "ar"
              ? "لم نعثر على الأداة المطلوبة. يمكنك استعراض جميع الأدوات الـ 38 من الدليل الكامل."
              : "We could not locate the requested tool. Browse all 38 tools from the full catalog."}
          </p>
          <div className="pt-2">
            <Link href="/tools" className="btn-primary">
              <BackArrow className="h-4 w-4" />
              <span>{t.common.backToTools}</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      {/* Breadcrumb */}
      <nav
        aria-label="Breadcrumb"
        className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-slate-500 dark:text-slate-400"
      >
        <Link
          href="/"
          className="hover:text-violet-600 dark:hover:text-violet-400 transition-colors"
        >
          {t.nav.home}
        </Link>
        <CrumbChevron className="h-4 w-4" />
        <Link
          href="/tools"
          className="hover:text-violet-600 dark:hover:text-violet-400 transition-colors"
        >
          {t.nav.tools}
        </Link>
        {categoryMeta && (
          <>
            <CrumbChevron className="h-4 w-4" />
            <Link
              href={`/tools?category=${categoryMeta.id}`}
              className="hover:text-violet-600 dark:hover:text-violet-400 transition-colors"
            >
              {categoryMeta.title[locale]}
            </Link>
          </>
        )}
        <CrumbChevron className="h-4 w-4" />
        <span className="font-bold text-slate-900 dark:text-white">
          {tool.title[locale]}
        </span>
      </nav>

      {/* Tool Header */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="glass-panel rounded-3xl p-6 sm:p-8"
      >
        <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-4 sm:gap-5">
            <div
              className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${tool.accentGradient} text-white shadow-lg`}
            >
              <ToolIcon name={tool.icon} className="h-8 w-8" />
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                {categoryMeta && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${tool.badgeBg}`}
                  >
                    {categoryMeta.title[locale]}
                  </span>
                )}
                {tool.popular && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-violet-500/30 bg-violet-500/10 px-2.5 py-0.5 text-xs font-bold text-violet-700 dark:text-violet-300">
                    <Sparkles className="h-3 w-3" />
                    {t.common.popular}
                  </span>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                {tool.title[locale]}
              </h1>
              <p className="max-w-2xl text-sm sm:text-base leading-relaxed text-slate-600 dark:text-slate-300">
                {tool.longDesc[locale]}
              </p>

              {/* Accepted Formats & Rules */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {t.workspace.acceptedTypes}:
                </span>
                {tool.acceptedExtensions.map((ext) => (
                  <span
                    key={ext}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80 px-2 py-0.5 font-mono text-[11px] font-bold uppercase text-slate-700 dark:text-slate-200"
                  >
                    {ext}
                  </span>
                ))}
                {tool.minFiles && tool.minFiles > 1 && (
                  <span className="rounded-lg bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                    {locale === "ar"
                      ? `يتطلب ${tool.minFiles}+ ملفات`
                      : `Requires ${tool.minFiles}+ files`}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="hidden md:flex shrink-0 items-center gap-2 rounded-2xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-300">
            <ShieldCheck className="h-4 w-4" />
            <span>
              {locale === "ar" ? "حذف تلقائي 15 د" : "15-Min Auto-Delete"}
            </span>
          </div>
        </div>
      </motion.section>

      {/* Live Capability Notice (when optional/degraded) */}
      {capabilityNotice && (
        <div
          role="status"
          data-testid="capability-notice"
          className={`flex items-start gap-3 rounded-2xl border p-4 text-xs sm:text-sm ${
            capabilityNotice.severity === "warning"
              ? "border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-200"
              : "border-blue-500/30 bg-blue-500/10 text-blue-800 dark:text-blue-200"
          }`}
        >
          {capabilityNotice.severity === "warning" ? (
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          ) : (
            <Info className="mt-0.5 h-5 w-5 shrink-0" />
          )}
          <div className="space-y-0.5">
            <p className="font-bold">{capabilityNotice.title[locale]}</p>
            <p className="opacity-90 leading-relaxed">
              {capabilityNotice.body[locale]}
            </p>
          </div>
        </div>
      )}

      {/* Main Interactive Workspace */}
      <UploadWorkspace tool={tool} />

      {/* Clear 3-Step Instructions */}
      <section className="glass-card rounded-3xl p-6 sm:p-7 space-y-5">
        <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white">
          {t.common.stepsTitle}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {tool.steps.map((step, idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/75 dark:bg-slate-950/60 p-4 space-y-2"
            >
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-[#1E3A8A] to-[#7C3AED] text-xs font-extrabold text-white">
                  {idx + 1}
                </span>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {step.title[locale]}
                </h3>
              </div>
              <p className="text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                {step.description[locale]}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Related Tools */}
      {relatedTools.length > 0 && (
        <section className="space-y-4 pt-2">
          <div className="flex items-center justify-between">
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white">
              {locale === "ar" ? "أدوات ذات صلة" : "Related Tools"}
            </h2>
            <Link
              href={`/tools?category=${tool.category}`}
              className="text-xs sm:text-sm font-bold text-violet-700 dark:text-violet-300 hover:underline"
            >
              {t.common.allTools}
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {relatedTools.map((rel, idx) => (
              <ToolCard key={rel.id} tool={rel} index={idx} compact />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
