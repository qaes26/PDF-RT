"use client";

import React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Clock,
  Database,
  EyeOff,
  FileCheck,
  Lock,
  Server,
  ShieldCheck,
} from "lucide-react";
import { useAppContext } from "@/components/Providers";

export default function PrivacyPage() {
  const { locale } = useAppContext();

  const sections = [
    {
      icon: Server,
      title: {
        ar: "1. معالجة محلية بدون أطراف ثالثة",
        en: "1. Local Processing with Zero Third-Party Sharing",
      },
      body: {
        ar: "تتم جميع عمليات التحويل والضغط والتوقيع والتعرف الضوئي OCR مباشرة على خادم منصة PDF Master فقط. لا نقوم بإرسال مستنداتك أو صورك أو نصوصك إلى أي خدمات سحابية خارجية أو واجهات ذكاء اصطناعي خارجية.",
        en: "All document conversions, compressions, signing, and OCR tasks run strictly on PDF Master's own server. Your files and content are never sent to external third-party APIs or remote cloud processors.",
      },
    },
    {
      icon: Clock,
      title: {
        ar: "2. التخزين المؤقت المعزول والحذف التلقائي (15 دقيقة)",
        en: "2. Isolated Temporary Storage & 15-Minute Auto-Deletion",
      },
      body: {
        ar: "يُنشأ مجلد مؤقت معزول لكل عملية باسم معرّف فريد. يقوم منظّف الخلفية بفحص المجلدات كل 60 ثانية وحذف جميع الملفات المرفوعة والمخرجات تلقائياً بمجرد مرور 15 دقيقة من إنشائها، كما تتوفر ميزة التنظيف الفوري في لوحة الإدارة.",
        en: "Every job runs in an isolated temporary directory keyed by a unique job ID. A background sweeper checks every 60 seconds and permanently deletes uploaded inputs and generated outputs 15 minutes after creation.",
      },
    },
    {
      icon: EyeOff,
      title: {
        ar: "3. عدم فحص محتوى الملفات أو الاحتفاظ بنسخ احتياطية",
        en: "3. No Content Inspection or Backups",
      },
      body: {
        ar: "نحن لا نقرأ ولا نفهرس محتوى مستنداتك ولا نحتفظ بأي نسخ احتياطية منها بعد انتهاء فترة الـ 15 دقيقة. يتم التحقق آلياً فقط من نوع الملف وتوقيعه الثنائي (Magic Bytes) لمنع رفع الملفات التنفيذية أو الضارة.",
        en: "We do not read, index, or archive the contents of your documents. Automated checks inspect only file extensions and binary magic bytes to block malicious executables.",
      },
    },
    {
      icon: Database,
      title: {
        ar: "4. القياسات التشغيلية والتخزين المحلي للمتصفح",
        en: "4. Operational Telemetry & Browser Preferences",
      },
      body: {
        ar: "يتم تسجيل إحصائيات تشغيلية عامة فقط (مثل اسم الأداة المستخدمة، وحالة النجاح أو الفشل، ومدة التنفيذ، ورسائل الخطأ التقنية) دون أي أسماء ملفات شخصية أو بيانات مستندات. كما نستخدم localStorage في متصفحك لحفظ اختيارك للغة والوضع الداكن/الفاتح فقط.",
        en: "Only anonymized aggregate operational telemetry (tool ID, job status, duration, and technical error messages) is stored for system diagnostics. Browser localStorage is used solely to remember your theme and language preferences.",
      },
    },
    {
      icon: Lock,
      title: {
        ar: "5. حماية النقل والاتصال",
        en: "5. Transport & Security Controls",
      },
      body: {
        ar: "في بيئة الإنتاج، يتم تأمين جميع الطلبات عبر HTTPS/TLS مع ترويسات أمان صارمة (HSTS وX-Content-Type-Options وCSP) وتحديد معدل الطلبات لكل عنوان IP للحماية من إساءة الاستخدام.",
        en: "In production deployments, traffic is protected over HTTPS/TLS with strict security headers (HSTS, X-Content-Type-Options, CSP) and per-IP sliding-window rate limiting.",
      },
    },
  ];

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8 space-y-8">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="glass-panel rounded-3xl p-7 sm:p-10 space-y-4"
      >
        <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/10 px-3.5 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-300">
          <ShieldCheck className="h-4 w-4" />
          <span>
            {locale === "ar"
              ? "سياسة الخصوصية وحماية البيانات"
              : "Privacy & Data Protection Policy"}
          </span>
        </div>

        <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">
          {locale === "ar" ? "سياسة الخصوصية" : "Privacy Policy"}
        </h1>
        <p className="text-sm sm:text-base leading-relaxed text-slate-600 dark:text-slate-300">
          {locale === "ar"
            ? "في PDF Master نضع خصوصية مستنداتك في المقام الأول. توضح هذه الصفحة بدقة كيف نتعامل مع ملفاتك وبياناتك أثناء استخدام المنصة."
            : "At PDF Master, your document privacy comes first. This policy transparently explains how uploaded files and operational telemetry are handled."}
        </p>
      </motion.div>

      <div className="space-y-4">
        {sections.map((sec, idx) => {
          const Icon = sec.icon;
          return (
            <motion.section
              key={idx}
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.28, delay: idx * 0.04 }}
              className="glass-card rounded-2xl p-6 space-y-2.5"
            >
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/12 text-violet-600 dark:text-violet-400">
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                  {sec.title[locale]}
                </h2>
              </div>
              <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {sec.body[locale]}
              </p>
            </motion.section>
          );
        })}
      </div>

      <div className="glass-card rounded-2xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <FileCheck className="h-5 w-5 text-violet-600 dark:text-violet-400 shrink-0" />
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            {locale === "ar"
              ? "هل لديك أي سؤال حول الخصوصية أو حذف البيانات؟"
              : "Questions about privacy or temporary file deletion?"}
          </p>
        </div>
        <Link href="/contact" className="btn-secondary shrink-0">
          {locale === "ar" ? "تواصل معنا" : "Contact Us"}
        </Link>
      </div>
    </div>
  );
}
