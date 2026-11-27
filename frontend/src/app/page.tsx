"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileCheck2,
  FilePlus2,
  HelpCircle,
  Layers,
  Lock,
  ShieldCheck,
  Sparkles,
  Trash2,
  UploadCloud,
  UserX,
  Wand2,
  Zap,
} from "lucide-react";
import { useAppContext } from "@/components/Providers";
import { ToolCard, ToolIcon } from "@/components/ToolCard";
import { formatBytes } from "@/lib/i18n";
import {
  CATEGORIES,
  TOOL_CARDS,
  getPopularTools,
  getToolBySlug,
  getToolsByCategory,
  suggestToolsForFile,
} from "@/lib/tools";
import type { ToolDefinition } from "@/lib/types";

interface FaqItem {
  q: { ar: string; en: string };
  a: { ar: string; en: string };
}

const FAQ_ITEMS: FaqItem[] = [
  {
    q: {
      ar: "هل ملفاتي آمنة؟ وهل يتم مشاركتها مع أي جهة خارجية؟",
      en: "Are my files private? Are they shared with any third parties?",
    },
    a: {
      ar: "خصوصيتك مضمونة بالكامل. تتم معالجة جميع الملفات محلياً داخل خادم المنصة دون إرسالها إلى أي طرف ثالث، وتُحذف الملفات المؤقتة تلقائياً بعد 15 دقيقة من المعالجة.",
      en: "Your privacy is fully protected. All files are processed strictly on our server without third-party APIs, and temporary job directories are automatically deleted after 15 minutes.",
    },
  },
  {
    q: {
      ar: "هل تدعم المنصة النصوص العربية واتجاه RTL في التحويل وOCR؟",
      en: "Does PDF Master support Arabic text, RTL layouts, and Arabic OCR?",
    },
    a: {
      ar: "نعم! جميع أدواتنا تدعم اللغة العربية بالكامل: تحويل Word وHTML وTXT إلى PDF بالربط الصحيح للحروف واتجاه RTL، بالإضافة إلى استخراج النصوص المصوّرة بتقنية OCR باللغتين العربية والإنجليزية.",
      en: "Yes! All converters support Arabic typography, proper character shaping, and RTL layouts, plus automatic Arabic & English OCR on scanned PDFs.",
    },
  },
  {
    q: {
      ar: "هل أحتاج إلى إنشاء حساب أو تسجيل الدخول لاستخدام الأدوات؟",
      en: "Do I need to create an account or sign up?",
    },
    a: {
      ar: "لا، يمكنك استخدام جميع الأدوات الـ 38 مباشرةً بدون تسجيل حساب أو اشتراك وبدون إضافة أي علامات مائية إعلانية على ملفاتك.",
      en: "No account or sign-up is required. All 38 tools are ready to use immediately with zero promotional watermarks.",
    },
  },
  {
    q: {
      ar: "ما هو الحد الأقصى لحجم الملف وعدد الملفات في العملية الواحدة؟",
      en: "What is the maximum file size limit per upload?",
    },
    a: {
      ar: "يدعم النظام افتراضياً ملفات حتى 100 ميجابايت للملف الواحد (وقابل للتخصيص من إعدادات الخادم)، مع دعم رفع ملفات متعددة دفعة واحدة وتحميل جميع المخرجات في أرشيف ZIP.",
      en: "The default limit is 100 MB per file (configurable on the server), with multi-file batch uploads and instant one-click ZIP downloads.",
    },
  },
  {
    q: {
      ar: "كيف يمكنني البدء بسرعة من الصفحة الرئيسية؟",
      en: "How does the homepage quick upload box work?",
    },
    a: {
      ar: "اسحب أي ملف PDF أو Word أو Excel أو PowerPoint أو صورة وأفلته في مربع الرفع العلوي؛ سيتعرّف النظام على نوع الملف ويقترح الأدوات الأنسب وينقل ملفك معك تلقائياً دون إعادة رفع.",
      en: "Drop any PDF, Office document, or image in the Hero Upload Box; PDF Master detects the format, suggests matching tools, and carries your files straight into the workspace.",
    },
  },
  {
    q: {
      ar: "ماذا يحدث للملفات بعد إغلاق الصفحة؟",
      en: "What happens to temporary files after I finish?",
    },
    a: {
      ar: "يقوم منظّف الخلفية التلقائي بحذف مجلدات المهام المنتهية كل دقيقة بعد انقضاء مهلة الـ 15 دقيقة، كما يمكن متابعة حالة التخزين والتنظيف الفوري من لوحة الإدارة.",
      en: "Our background cleanup worker sweeps expired job directories every minute once the 15-minute TTL expires, and admins can inspect or trigger immediate cleanup from the Admin Dashboard.",
    },
  },
];

export default function HomePage() {
  const { locale, t, setPendingFiles } = useAppContext();
  const router = useRouter();
  const heroInputRef = useRef<HTMLInputElement | null>(null);

  const [heroFiles, setHeroFiles] = useState<File[]>([]);
  const [heroDragOver, setHeroDragOver] = useState(false);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  const ArrowIcon = locale === "ar" ? ArrowLeft : ArrowRight;

  const popularTools = useMemo(() => getPopularTools(), []);

  const suggestedTools = useMemo<ToolDefinition[]>(() => {
    if (heroFiles.length === 0) return [];
    const base = suggestToolsForFile(heroFiles[0]);
    const allPdf = heroFiles.every(
      (f) =>
        f.name.toLowerCase().endsWith(".pdf") ||
        f.type === "application/pdf"
    );
    const allImages = heroFiles.every(
      (f) =>
        f.type.startsWith("image/") ||
        /\.(jpe?g|png|webp|bmp|tiff?)$/i.test(f.name)
    );

    const priorityIds: string[] = [];
    if (heroFiles.length >= 2 && allPdf) {
      priorityIds.push("merge-pdf");
      if (heroFiles.length === 2) priorityIds.push("compare-pdf");
    } else if (heroFiles.length >= 2 && allImages) {
      priorityIds.push("images-to-pdf");
    }

    const prioritized = priorityIds
      .map((id) => getToolBySlug(id))
      .filter((item): item is ToolDefinition => Boolean(item));
    const seen = new Set(prioritized.map((item) => item.id));
    const merged = [
      ...prioritized,
      ...base.filter((item) => {
        if (seen.has(item.id)) return false;
        seen.add(item.id);
        return true;
      }),
    ];
    return merged.slice(0, 8);
  }, [heroFiles]);

  const handleHeroFilesSelected = (incoming: FileList | File[]) => {
    const arr = Array.from(incoming);
    if (arr.length === 0) return;
    setHeroFiles(arr);
  };

  const handleLaunchToolFromHero = (tool: ToolDefinition) => {
    if (heroFiles.length > 0) {
      setPendingFiles(heroFiles);
    }
    router.push(`/tools/${tool.slug}`);
  };

  const steps = [
    {
      num: "01",
      icon: UploadCloud,
      title: {
        ar: "اختر الأداة وارفع ملفاتك",
        en: "Select a Tool & Upload",
      },
      desc: {
        ar: "اسحب ملفاتك وأفلتها أو اخترها من جهازك مع معاينة فورية للصفحات والصور.",
        en: "Drag and drop one or multiple files with instant PDF page and image previews.",
      },
    },
    {
      num: "02",
      icon: Wand2,
      title: {
        ar: "خصّص الخيارات أو عدّل تفاعلياً",
        en: "Customize & Edit Visually",
      },
      desc: {
        ar: "رتّب الصفحات بالسحب، ارسم توقيعك، اضبط القص أو جودة الضغط بمرونة تامة.",
        en: "Reorder pages, draw signatures, crop visually, or tune quality & DPI settings.",
      },
    },
    {
      num: "03",
      icon: FileCheck2,
      title: {
        ar: "معالجة فورية وتحميل مباشر",
        en: "Process & Download",
      },
      desc: {
        ar: "تابع شريط التقدم الحقيقي وحمّل ملفاتك فردياً أو مجمّعة في ملف ZIP بضغطة واحدة.",
        en: "Watch live job progress and download individual outputs or a single ZIP archive.",
      },
    },
  ];

  const features = [
    {
      icon: Zap,
      gradient: "from-blue-600 to-indigo-600",
      title: { ar: "سرعة معالجة فائقة", en: "Blazing Fast Engines" },
      desc: {
        ar: "معالجة متوازية في الخلفية مع شريط تقدم حي وإمكانية إلغاء العملية في أي لحظة.",
        en: "Concurrent background execution with real-time progress tracking and instant cancellation.",
      },
    },
    {
      icon: Lock,
      gradient: "from-violet-600 to-purple-600",
      title: {
        ar: "خصوصية وحذف تلقائي بعد 15 دقيقة",
        en: "Privacy & 15-Min Auto-Delete",
      },
      desc: {
        ar: "مجلدات معزولة لكل مهمة، فحص توقيع الملفات لمنع الملفات الضارة، وحذف تلقائي كل 15 دقيقة.",
        en: "Isolated per-job workspaces, magic-byte validation, and automatic 15-minute file purging.",
      },
    },
    {
      icon: Sparkles,
      gradient: "from-indigo-600 to-cyan-600",
      title: {
        ar: "دقة عالية ودعم عربي كامل",
        en: "High Precision & Arabic RTL",
      },
      desc: {
        ar: "حفاظ على الجداول والصور والتنسيقات، مع دعم كامل لتشكيل العربية والـ OCR للصفحات المصوّرة.",
        en: "Preserves layout, tables, and graphics with full Arabic BiDi shaping and smart OCR.",
      },
    },
    {
      icon: UserX,
      gradient: "from-fuchsia-600 to-violet-600",
      title: {
        ar: "بدون تسجيل حساب أو قيود معقدة",
        en: "No Sign-Up Required",
      },
      desc: {
        ar: "ابدأ العمل فوراً بدون إنشاء حساب وبدون علامات مائية مزعجة على ملفاتك.",
        en: "Start working right away without registration walls or intrusive watermarks.",
      },
    },
  ];

  return (
    <div className="relative">
      {/* ==================== 1. HERO SECTION ==================== */}
      <section className="relative overflow-hidden pt-10 pb-16 sm:pt-14 sm:pb-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-4xl text-center">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="inline-flex items-center gap-2 rounded-full border border-violet-500/30 bg-violet-500/10 px-4 py-1.5 text-xs sm:text-sm font-semibold text-violet-700 dark:text-violet-300"
            >
              <Sparkles className="h-4 w-4" />
              <span>
                {locale === "ar"
                  ? `${TOOL_CARDS.length} أداة احترافية للـ PDF والصور • مجانية وآمنة`
                  : `${TOOL_CARDS.length} Professional PDF & Image Tools • Fast & Private`}
              </span>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.06 }}
              className="mt-5 text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-[1.18]"
            >
              <span className="gradient-text">
                {locale === "ar"
                  ? "كل أدوات ملفاتك في مكان واحد"
                  : "All Your File Tools in One Place"}
              </span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.12 }}
              className="mx-auto mt-4 max-w-2xl text-base sm:text-xl text-slate-600 dark:text-slate-300 leading-relaxed"
            >
              {locale === "ar"
                ? "حوّل، عدّل، اضغط، ونظّم ملفاتك بسهولة وأمان"
                : "Convert, edit, compress, and organize your files effortlessly and securely"}
            </motion.p>

            {/* Quick Trust Pills */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.16 }}
              className="mt-6 flex flex-wrap items-center justify-center gap-3 text-xs sm:text-sm text-slate-600 dark:text-slate-300"
            >
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 dark:bg-slate-900/75 border border-slate-200/80 dark:border-slate-700/60 px-3 py-1">
                <ShieldCheck className="h-4 w-4 text-emerald-500" />
                {locale === "ar"
                  ? "حذف تلقائي بعد 15 دقيقة"
                  : "Auto-delete in 15 min"}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 dark:bg-slate-900/75 border border-slate-200/80 dark:border-slate-700/60 px-3 py-1">
                <Clock className="h-4 w-4 text-violet-500" />
                {locale === "ar"
                  ? "بدون تسجيل أو علامات مائية"
                  : "No sign-up required"}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 dark:bg-slate-900/75 border border-slate-200/80 dark:border-slate-700/60 px-3 py-1">
                <Layers className="h-4 w-4 text-blue-500" />
                {locale === "ar"
                  ? "دعم كامل للعربية وOCR"
                  : "Full Arabic RTL & OCR"}
              </span>
            </motion.div>
          </div>

          {/* ==================== CLEAR HERO UPLOAD BOX ==================== */}
          <motion.div
            initial={{ opacity: 0, y: 22 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.2 }}
            className="mx-auto mt-10 max-w-4xl"
          >
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setHeroDragOver(true);
              }}
              onDragLeave={() => setHeroDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setHeroDragOver(false);
                if (e.dataTransfer.files?.length) {
                  handleHeroFilesSelected(e.dataTransfer.files);
                }
              }}
              className={`glass-panel relative rounded-3xl border-2 border-dashed p-6 sm:p-10 transition-all duration-300 ${
                heroDragOver
                  ? "border-violet-500 bg-violet-500/10 scale-[1.01] shadow-glow"
                  : "border-slate-300/90 dark:border-slate-700/80 hover:border-violet-400/80"
              }`}
            >
              <input
                ref={heroInputRef}
                type="file"
                multiple
                accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.html,.htm,.txt,.jpg,.jpeg,.png,.webp,.bmp,.tiff,.tif"
                onChange={(e) => {
                  if (e.target.files?.length) {
                    handleHeroFilesSelected(e.target.files);
                    e.target.value = "";
                  }
                }}
                className="hidden"
              />

              {heroFiles.length === 0 ? (
                <div className="text-center">
                  <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#1E3A8A] via-[#6D28D9] to-[#8B5CF6] text-white shadow-lg shadow-violet-600/30 animate-float-slow">
                    <UploadCloud className="h-8 w-8" />
                  </div>

                  <h2 className="text-lg sm:text-2xl font-extrabold text-slate-900 dark:text-white">
                    {locale === "ar"
                      ? "اسحب أي ملف هنا للبدء الفوري"
                      : "Drop Any File Here to Get Started"}
                  </h2>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                    {locale === "ar"
                      ? "سنتعرّف على صيغة ملفك ونقترح عليك الأدوات المناسبة مع نقله تلقائياً لمساحة العمل"
                      : "We detect your file format, suggest matching tools, and carry it straight into the workspace"}
                  </p>

                  <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => heroInputRef.current?.click()}
                      data-testid="hero-upload-btn"
                      className="btn-primary px-7 py-3.5 text-base shadow-glow"
                    >
                      <FilePlus2 className="h-5 w-5" />
                      {locale === "ar" ? "اختر ملفاً من جهازك" : "Choose File"}
                    </button>

                    <Link href="/tools" className="btn-secondary px-6 py-3.5">
                      <span>
                        {locale === "ar"
                          ? `استكشف جميع الأدوات (${TOOL_CARDS.length})`
                          : `Browse All ${TOOL_CARDS.length} Tools`}
                      </span>
                      <ArrowIcon className="h-4 w-4" />
                    </Link>
                  </div>

                  <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
                    {locale === "ar"
                      ? "يدعم PDF • Word • Excel • PowerPoint • JPG • PNG • WEBP • HTML • TXT (حتى 100 ميجابايت)"
                      : "Supports PDF • Word • Excel • PowerPoint • JPG • PNG • WEBP • HTML • TXT (up to 100 MB)"}
                  </p>
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Selected Files Header */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800 pb-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-6 w-6" />
                      </div>
                      <div>
                        <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                          {locale === "ar"
                            ? `تم اختيار ${heroFiles.length} ملف — اختر الأداة المناسبة:`
                            : `${heroFiles.length} file(s) ready — pick a matching tool:`}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {heroFiles
                            .slice(0, 3)
                            .map((f) => `${f.name} (${formatBytes(f.size, locale)})`)
                            .join(" • ")}
                          {heroFiles.length > 3
                            ? ` +${heroFiles.length - 3}`
                            : ""}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => heroInputRef.current?.click()}
                        className="btn-secondary !py-2 !px-3 !text-xs"
                      >
                        <FilePlus2 className="h-3.5 w-3.5" />
                        {locale === "ar" ? "تغيير الملفات" : "Change Files"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setHeroFiles([])}
                        aria-label={t.workspace.clearAll}
                        className="btn-secondary !py-2 !px-3 !text-xs !text-red-600 dark:!text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {t.workspace.clearAll}
                      </button>
                    </div>
                  </div>

                  {/* Suggested Instant Tool Shortcuts */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {suggestedTools.map((tool) => (
                      <button
                        key={tool.id}
                        type="button"
                        onClick={() => handleLaunchToolFromHero(tool)}
                        className="group flex items-center gap-3 rounded-2xl border border-slate-200/90 dark:border-slate-700/70 bg-white/90 dark:bg-slate-900/90 p-3.5 text-start transition-all hover:border-violet-500/60 hover:shadow-md hover:-translate-y-0.5"
                      >
                        <div
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${tool.accentGradient} text-white shadow`}
                        >
                          <ToolIcon name={tool.icon} className="h-5 w-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-slate-900 dark:text-white group-hover:text-violet-700 dark:group-hover:text-violet-300">
                            {tool.title[locale]}
                          </p>
                          <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                            {locale === "ar"
                              ? "فتح مع الملف فوراً"
                              : "Launch with file"}
                          </p>
                        </div>
                        <ArrowIcon className="h-4 w-4 shrink-0 text-violet-600 dark:text-violet-400 opacity-75 group-hover:opacity-100" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      </section>

      {/* ==================== 2. MOST USED TOOLS ==================== */}
      <section className="py-12 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-500/10 px-3 py-1 text-xs font-bold text-violet-700 dark:text-violet-300">
                <Sparkles className="h-3.5 w-3.5" />
                {t.common.popular}
              </span>
              <h2 className="mt-2 text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                {locale === "ar"
                  ? "الأدوات الأكثر استخداماً"
                  : "Most Popular Tools"}
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                {locale === "ar"
                  ? "الأدوات اليومية الأسرع للتحويل والدمج والضغط والتوقيع وإزالة الخلفية"
                  : "Everyday favorites for converting, merging, compressing, signing, and background removal"}
              </p>
            </div>

            <Link href="/tools" className="btn-secondary">
              <span>{t.common.allTools}</span>
              <ArrowIcon className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {popularTools.map((tool, idx) => (
              <ToolCard key={tool.id} tool={tool} index={idx} />
            ))}
          </div>
        </div>
      </section>

      {/* ==================== 3. CATEGORIZED TOOL GRID (ALL 38 CARDS) ==================== */}
      <section className="py-12 sm:py-16 border-y border-slate-200/60 dark:border-slate-800/70 bg-white/40 dark:bg-slate-950/30">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-14">
          <div className="text-center max-w-2xl mx-auto">
            <h2 className="text-2xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">
              {locale === "ar"
                ? "مجموعة الأدوات الكاملة (38 أداة)"
                : "Complete Suite of 38 Tools"}
            </h2>
            <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-400">
              {locale === "ar"
                ? "مرتّبة في 4 أقسام واضحة لتصل إلى الأداة المناسبة خلال ثوانٍ"
                : "Organized into 4 clear categories so you find the exact tool in seconds"}
            </p>
          </div>

          {CATEGORIES.map((category) => {
            const catTools = getToolsByCategory(category.id);
            return (
              <div key={category.id} id={`cat-${category.id}`} className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800 pb-4">
                  <div className="flex items-center gap-3.5">
                    <div
                      className={`flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br ${category.accent} text-white shadow-md`}
                    >
                      <ToolIcon name={category.icon} className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2.5">
                        <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
                          {category.title[locale]}
                        </h3>
                        <span className="rounded-full bg-slate-200/80 dark:bg-slate-800 px-2.5 py-0.5 text-xs font-bold text-slate-700 dark:text-slate-300">
                          {catTools.length}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                        {category.description[locale]}
                      </p>
                    </div>
                  </div>

                  <Link
                    href={`/tools?category=${category.id}`}
                    className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-violet-700 dark:text-violet-300 hover:underline"
                  >
                    <span>
                      {locale === "ar" ? "عرض القسم" : "Filter Category"}
                    </span>
                    <ArrowIcon className="h-4 w-4" />
                  </Link>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                  {catTools.map((tool, idx) => (
                    <ToolCard
                      key={`${category.id}:${tool.id}`}
                      tool={tool}
                      index={idx}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ==================== 4. HOW IT WORKS IN 3 STEPS ==================== */}
      <section className="py-14 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
              {t.common.stepsTitle}
            </h2>
            <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-400">
              {locale === "ar"
                ? "خطوات بسيطة ومباشرة لإنجاز مهامك اليومية بأعلى كفاءة"
                : "A clean three-step workflow designed for clarity and speed"}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {steps.map((step, idx) => {
              const Icon = step.icon;
              return (
                <motion.div
                  key={step.num}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.35, delay: idx * 0.08 }}
                  className="glass-card relative rounded-3xl p-6 sm:p-7"
                >
                  <div className="mb-4 flex items-center justify-between">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#1E3A8A] via-[#6D28D9] to-[#8B5CF6] text-white shadow-md">
                      <Icon className="h-6 w-6" />
                    </div>
                    <span className="text-3xl font-black text-slate-200 dark:text-slate-800">
                      {step.num}
                    </span>
                  </div>
                  <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                    {step.title[locale]}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    {step.desc[locale]}
                  </p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ==================== 5. PLATFORM FEATURES ==================== */}
      <section className="py-12 sm:py-16 border-t border-slate-200/60 dark:border-slate-800/70">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
              {locale === "ar"
                ? "لماذا يثق المستخدمون في PDF Master؟"
                : "Why Choose PDF Master?"}
            </h2>
            <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-400">
              {locale === "ar"
                ? "بنية تقنية حقيقية تجمع بين الأمان والسرعة والدقة في التعامل مع المستندات"
                : "Real processing engines built around security, speed, and bilingual document precision"}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {features.map((feat, idx) => {
              const Icon = feat.icon;
              return (
                <motion.div
                  key={idx}
                  initial={{ opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.3, delay: idx * 0.06 }}
                  className="glass-card rounded-2xl p-6"
                >
                  <div
                    className={`mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br ${feat.gradient} text-white shadow`}
                  >
                    <Icon className="h-6 w-6" />
                  </div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                    {feat.title[locale]}
                  </h3>
                  <p className="mt-2 text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    {feat.desc[locale]}
                  </p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ==================== 6. INTERACTIVE FAQ ACCORDION ==================== */}
      <section className="py-12 sm:py-16">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-10">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-500/10 px-3 py-1 text-xs font-bold text-violet-700 dark:text-violet-300">
              <HelpCircle className="h-3.5 w-3.5" />
              {locale === "ar" ? "الأسئلة الشائعة" : "FAQ"}
            </span>
            <h2 className="mt-2 text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
              {locale === "ar"
                ? "إجابات سريعة حول الأمان والاستخدام"
                : "Frequently Asked Questions"}
            </h2>
          </div>

          <div className="space-y-3">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div
                  key={idx}
                  className="glass-card overflow-hidden rounded-2xl"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-start font-bold text-sm sm:text-base text-slate-900 dark:text-white hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <span>{item.q[locale]}</span>
                    <ChevronDown
                      className={`h-5 w-5 shrink-0 text-violet-600 dark:text-violet-400 transition-transform duration-200 ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.22 }}
                        className="overflow-hidden"
                      >
                        <div className="border-t border-slate-200/70 dark:border-slate-800 px-5 py-4 text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                          {item.a[locale]}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
