"use client";

import React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Cpu,
  FileStack,
  Globe,
  Lock,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import { useAppContext } from "@/components/Providers";
import { TOOL_CARDS, TOOLS } from "@/lib/tools";

export default function AboutPage() {
  const { locale } = useAppContext();
  const ArrowIcon = locale === "ar" ? ArrowLeft : ArrowRight;

  const pillars = [
    {
      icon: Zap,
      gradient: "from-blue-600 to-indigo-600",
      title: { ar: "محركات معالجة حقيقية", en: "Real Processing Engines" },
      desc: {
        ar: "كل أداة في المنصة مدعومة بمحرك معالجة فعلي باستخدام PyMuPDF وPillow وpdfplumber وpdf2docx وReportLab وغيرها — دون أي نتائج وهمية.",
        en: "Every tool runs on dedicated native processing pipelines powered by PyMuPDF, Pillow, pdfplumber, pdf2docx, ReportLab, and optional LibreOffice/OCR.",
      },
    },
    {
      icon: Lock,
      gradient: "from-violet-600 to-purple-600",
      title: { ar: "الخصوصية بالتصميم", en: "Privacy by Design" },
      desc: {
        ar: "تُعالج الملفات داخل مجلدات مؤقتة معزولة لكل مهمة، وتُحذف تلقائياً كل 15 دقيقة دون رفعها لأي خدمة خارجية أو تخزينها بشكل دائم.",
        en: "Uploaded files stay in isolated per-job temporary folders and are automatically purged every 15 minutes with zero third-party cloud sharing.",
      },
    },
    {
      icon: Globe,
      gradient: "from-indigo-600 to-cyan-600",
      title: {
        ar: "تجربة عربية وعالمية ثنائية اللغة",
        en: "Bilingual RTL & LTR Experience",
      },
      desc: {
        ar: "واجهة عربية افتراضية RTL بتفاصيل دقيقة وتبديل فوري للإنجليزية LTR، مع دعم الخطوط العربية والتعرف الضوئي OCR ثنائي اللغة.",
        en: "Built Arabic-first with seamless RTL/LTR switching, proper Arabic BiDi text shaping, and bilingual OCR support.",
      },
    },
    {
      icon: Cpu,
      gradient: "from-fuchsia-600 to-violet-600",
      title: {
        ar: "شفافية كاملة لقدرات النظام",
        en: "Transparent System Capabilities",
      },
      desc: {
        ar: "تفحص المنصة الأدوات المتاحة على الخادم (مثل LibreOffice وEdge Headless وTesseract وRapidOCR وrembg) وتعرض حالتها بوضوح تام.",
        en: "Live capability detection inspects optional engines like LibreOffice, Edge Headless, Tesseract, RapidOCR, and rembg and surfaces status transparently.",
      },
    },
  ];

  const stats = [
    {
      value: `${TOOL_CARDS.length}`,
      label: { ar: "بطاقة أداة متكاملة", en: "Integrated Tool Cards" },
    },
    {
      value: `${TOOLS.length}`,
      label: { ar: "محرك معالجة فريد", en: "Unique Backend Engines" },
    },
    {
      value: "15m",
      label: { ar: "مهلة الحذف التلقائي", en: "Auto-Cleanup TTL" },
    },
    {
      value: "100MB",
      label: { ar: "الحد الافتراضي للملف", en: "Default Max File Size" },
    },
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8 space-y-12">
      {/* Hero Banner */}
      <motion.section
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="glass-panel rounded-3xl p-8 sm:p-12 text-center space-y-5"
      >
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#1E3A8A] via-[#6D28D9] to-[#8B5CF6] text-white shadow-lg shadow-violet-600/25">
          <FileStack className="h-8 w-8" />
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-500/10 px-3.5 py-1 text-xs font-bold text-violet-700 dark:text-violet-300">
          <Sparkles className="h-3.5 w-3.5" />
          {locale === "ar" ? "عن منصة PDF Master" : "About PDF Master"}
        </span>

        <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">
          {locale === "ar"
            ? "منصة متكاملة لإدارة ملفات PDF والصور باحترافية وأمان"
            : "A Unified Workspace for Fast, Private PDF & Image Workflows"}
        </h1>

        <p className="mx-auto max-w-3xl text-sm sm:text-base leading-relaxed text-slate-600 dark:text-slate-300">
          {locale === "ar"
            ? "صُمّم PDF Master ليجمع أدوات التحويل والتعديل والضغط والتوقيع والـ OCR ومعالجة الصور في واجهة واحدة سريعة وعصرية، مع التزام صارم بخصوصية ملفاتك وحذفها التلقائي."
            : "PDF Master brings document conversion, visual page organization, compression, digital signing, OCR, and image editing into one modern interface engineered around privacy and reliability."}
        </p>

        <div className="pt-2 flex flex-wrap justify-center gap-3">
          <Link href="/tools" className="btn-primary">
            <span>
              {locale === "ar" ? "تصفّح جميع الأدوات" : "Explore All Tools"}
            </span>
            <ArrowIcon className="h-4 w-4" />
          </Link>
          <Link href="/admin" className="btn-secondary">
            <ShieldCheck className="h-4 w-4 text-violet-600 dark:text-violet-400" />
            <span>
              {locale === "ar"
                ? "عرض حالة النظام والقدرات"
                : "View Live System Status"}
            </span>
          </Link>
        </div>
      </motion.section>

      {/* Metrics Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((s, idx) => (
          <div
            key={idx}
            className="glass-card rounded-2xl p-5 text-center space-y-1"
          >
            <p className="text-2xl sm:text-3xl font-black gradient-text">
              {s.value}
            </p>
            <p className="text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-400">
              {s.label[locale]}
            </p>
          </div>
        ))}
      </section>

      {/* Core Pillars */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {pillars.map((item, idx) => {
          const Icon = item.icon;
          return (
            <motion.div
              key={idx}
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.3, delay: idx * 0.06 }}
              className="glass-card rounded-3xl p-6 sm:p-7 space-y-3"
            >
              <div
                className={`flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br ${item.gradient} text-white shadow`}
              >
                <Icon className="h-6 w-6" />
              </div>
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                {item.title[locale]}
              </h2>
              <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                {item.desc[locale]}
              </p>
            </motion.div>
          );
        })}
      </section>

      {/* Bottom CTA */}
      <section className="glass-card rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div>
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white">
            {locale === "ar"
              ? "هل لديك استفسار أو اقتراح لأداة جديدة؟"
              : "Have a question or feature suggestion?"}
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            {locale === "ar"
              ? "تواصل معنا مباشرة عبر نموذج الدعم وسيسعد فريقنا بمساعدتك."
              : "Reach out anytime through our contact form and we will be glad to help."}
          </p>
        </div>
        <Link href="/contact" className="btn-primary shrink-0">
          <span>{locale === "ar" ? "تواصل معنا" : "Contact Us"}</span>
          <ArrowIcon className="h-4 w-4" />
        </Link>
      </section>
    </div>
  );
}
