"use client";

import React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Scale,
  ShieldAlert,
  Timer,
} from "lucide-react";
import { useAppContext } from "@/components/Providers";

export default function TermsPage() {
  const { locale } = useAppContext();

  const clauses = [
    {
      icon: CheckCircle2,
      title: {
        ar: "1. قبول الشروط والاستخدام المشروع",
        en: "1. Acceptance & Lawful Use",
      },
      body: {
        ar: "باستخدامك لمنصة PDF Master وأدواتها، فإنك توافق على الالتزام بهذه الشروط واستخدام المنصة لأغراض مشروعة فقط دون انتهاك حقوق الآخرين أو القوانين المعمول بها.",
        en: "By accessing and using PDF Master, you agree to comply with these Terms of Use and to use the platform solely for lawful purposes without infringing third-party rights.",
      },
    },
    {
      icon: FileText,
      title: {
        ar: "2. ملكية الملفات والمحتوى",
        en: "2. File Ownership & Intellectual Property",
      },
      body: {
        ar: "تحتفظ أنت بالكامل بملكية وحقوق النشر الخاصة بجميع الملفات التي ترفعها والملفات الناتجة عن المعالجة. لا تدّعي منصة PDF Master أي ملكية أو ترخيص على مستنداتك أو صورك.",
        en: "You retain 100% ownership and copyright over all files you upload and all resulting outputs. PDF Master claims no ownership or license over your documents or images.",
      },
    },
    {
      icon: ShieldAlert,
      title: {
        ar: "3. المحتوى المحظور وحدود الحماية",
        en: "3. Prohibited Content & Abuse Prevention",
      },
      body: {
        ar: "يُمنع رفع الملفات التنفيذية أو البرمجيات الخبيثة أو الملفات المموّهة، أو محاولة تجاوز حدود الحجم (100 ميجابايت افتراضياً) أو حدود معدل الطلبات. يقوم الخادم برفض أي صيغ غير مصرح بها تلقائياً.",
        en: "Uploading executables, malware, disguised binaries, or attempting to bypass file size caps (100 MB default) and rate limits is strictly prohibited. Invalid signatures are rejected automatically.",
      },
    },
    {
      icon: Timer,
      title: {
        ar: "4. مسؤولية تحميل النتائج قبل انتهاء المهلة",
        en: "4. Temporary Storage & Download Responsibility",
      },
      body: {
        ar: "تُحفظ الملفات الناتجة بشكل مؤقت لمدة أقصاها 15 دقيقة ثم تُحذف تلقائياً ولا يمكن استرجاعها بعد الحذف. يرجى تحميل ملفاتك فور اكتمال المعالجة.",
        en: "Processed output files remain available temporarily for up to 15 minutes before automatic permanent deletion. Please download your results immediately after completion.",
      },
    },
    {
      icon: AlertCircle,
      title: {
        ar: "5. دقة التحويل والأدوات الاختيارية",
        en: "5. Conversion Accuracy & Optional Engines",
      },
      body: {
        ar: "نبذل قصارى جهدنا لتقديم أعلى دقة ممكنة للتحويل والـ OCR، إلا أن بعض المستندات المعقدة جداً أو المصوّرة منخفضة الدقة قد تختلف مخرجاتها حسب توفر الأدوات الاختيارية مثل LibreOffice وTesseract على الخادم.",
        en: "While we strive for maximum fidelity across all tools, heavily complex layouts or low-resolution scans may vary depending on optional host engines such as LibreOffice and Tesseract.",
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
        <div className="inline-flex items-center gap-2 rounded-full bg-violet-500/10 px-3.5 py-1 text-xs font-bold text-violet-700 dark:text-violet-300">
          <Scale className="h-4 w-4" />
          <span>{locale === "ar" ? "الأحكام والشروط" : "Legal & Terms"}</span>
        </div>

        <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">
          {locale === "ar" ? "شروط الاستخدام" : "Terms of Use"}
        </h1>
        <p className="text-sm sm:text-base leading-relaxed text-slate-600 dark:text-slate-300">
          {locale === "ar"
            ? "تحكم هذه الشروط استخدامك لجميع أدوات وخدمات PDF Master المتاحة عبر الويب."
            : "These terms govern your access to and use of all PDF Master web tools and processing endpoints."}
        </p>
      </motion.div>

      <div className="space-y-4">
        {clauses.map((clause, idx) => {
          const Icon = clause.icon;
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
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-500/12 text-blue-600 dark:text-blue-400">
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                  {clause.title[locale]}
                </h2>
              </div>
              <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {clause.body[locale]}
              </p>
            </motion.section>
          );
        })}
      </div>

      <div className="glass-card rounded-2xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
          {locale === "ar"
            ? "راجع أيضاً سياسة الخصوصية أو تواصل معنا لأي استفسار."
            : "Also review our Privacy Policy or contact us with any inquiry."}
        </p>
        <div className="flex gap-2">
          <Link href="/privacy" className="btn-secondary">
            {locale === "ar" ? "الخصوصية" : "Privacy"}
          </Link>
          <Link href="/contact" className="btn-primary">
            {locale === "ar" ? "تواصل معنا" : "Contact"}
          </Link>
        </div>
      </div>
    </div>
  );
}
