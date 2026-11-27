"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { Layers, RotateCcw, Search, Sparkles, X } from "lucide-react";
import { useAppContext } from "@/components/Providers";
import { ToolCard, ToolIcon } from "@/components/ToolCard";
import {
  CATEGORIES,
  TOOL_CARDS,
  TOOLS,
  getToolsByCategory,
  searchTools,
} from "@/lib/tools";
import type { ToolCategoryId } from "@/lib/types";

const VALID_CATEGORIES = new Set<ToolCategoryId>([
  "to-pdf",
  "from-pdf",
  "pdf-edit",
  "image-tools",
]);

function AllToolsContent() {
  const { locale, t } = useAppContext();
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialCatParam = searchParams.get("category");
  const initialQueryParam = searchParams.get("q") || "";

  const resolvedParamCat: ToolCategoryId | "all" =
    initialCatParam && VALID_CATEGORIES.has(initialCatParam as ToolCategoryId)
      ? (initialCatParam as ToolCategoryId)
      : "all";

  const [activeCategory, setActiveCategory] = useState<ToolCategoryId | "all">(
    resolvedParamCat
  );
  const [query, setQuery] = useState(initialQueryParam);

  useEffect(() => {
    setActiveCategory(resolvedParamCat);
  }, [resolvedParamCat]);

  const handleCategoryChange = (cat: ToolCategoryId | "all") => {
    setActiveCategory(cat);
    const params = new URLSearchParams();
    if (cat !== "all") params.set("category", cat);
    if (query.trim()) params.set("q", query.trim());
    const qs = params.toString();
    router.replace(qs ? `/tools?${qs}` : "/tools", { scroll: false });
  };

  const filteredTools = useMemo(
    () => searchTools(query, activeCategory),
    [query, activeCategory]
  );

  const activeCategoryMeta = useMemo(
    () => CATEGORIES.find((c) => c.id === activeCategory),
    [activeCategory]
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="glass-panel rounded-3xl p-6 sm:p-8"
      >
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-500/10 px-3 py-1 text-xs font-bold text-violet-700 dark:text-violet-300">
              <Sparkles className="h-3.5 w-3.5" />
              {locale === "ar"
                ? `${TOOL_CARDS.length} بطاقة أداة عبر 4 أقسام`
                : `${TOOL_CARDS.length} Tool Cards Across 4 Categories`}
            </span>
            <h1 className="mt-2.5 text-2xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">
              {activeCategoryMeta
                ? activeCategoryMeta.title[locale]
                : t.common.allTools}
            </h1>
            <p className="mt-1.5 text-sm sm:text-base text-slate-600 dark:text-slate-400">
              {activeCategoryMeta
                ? activeCategoryMeta.description[locale]
                : locale === "ar"
                  ? "ابحث بالاسم أو الوصف أو تصفّح حسب القسم للوصول الفوري إلى أي أداة."
                  : "Search by name or keyword, or filter by category to jump straight into any tool."}
            </p>
          </div>

          {/* Live Search Bar */}
          <div className="relative w-full lg:w-96">
            <Search className="pointer-events-none absolute inset-y-0 start-3.5 my-auto h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              data-testid="tools-search-input"
              placeholder={
                locale === "ar"
                  ? "ابحث عن أداة (مثل: دمج، ضغط، Word، توقيع، OCR)..."
                  : "Search tools (e.g. merge, compress, Word, sign, OCR)..."
              }
              className="input-field ps-10 pe-10 py-3 text-sm"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label={locale === "ar" ? "مسح البحث" : "Clear search"}
                className="absolute inset-y-0 end-2.5 my-auto flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-slate-200/70 dark:border-slate-800 pt-5">
          <button
            type="button"
            onClick={() => handleCategoryChange("all")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition-all ${
              activeCategory === "all"
                ? "bg-gradient-to-r from-[#1E3A8A] via-[#6D28D9] to-[#7C3AED] text-white shadow-md shadow-violet-600/25"
                : "border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/70 text-slate-700 dark:text-slate-300 hover:border-violet-400"
            }`}
          >
            <Layers className="h-4 w-4" />
            <span>{t.common.allTools}</span>
            <span className="rounded-full bg-black/15 dark:bg-white/15 px-2 py-0.5 text-[11px]">
              {TOOLS.length}
            </span>
          </button>

          {CATEGORIES.map((cat) => {
            const isSelected = activeCategory === cat.id;
            const count = getToolsByCategory(cat.id).length;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleCategoryChange(cat.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition-all ${
                  isSelected
                    ? "bg-gradient-to-r from-[#1E3A8A] via-[#6D28D9] to-[#7C3AED] text-white shadow-md shadow-violet-600/25"
                    : "border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/70 text-slate-700 dark:text-slate-300 hover:border-violet-400"
                }`}
              >
                <ToolIcon name={cat.icon} className="h-4 w-4" />
                <span>{cat.title[locale]}</span>
                <span className="rounded-full bg-black/10 dark:bg-white/15 px-2 py-0.5 text-[11px]">
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </motion.div>

      {/* Results Count */}
      <div className="flex items-center justify-between text-xs sm:text-sm text-slate-600 dark:text-slate-400">
        <span>
          {locale === "ar"
            ? `عرض ${filteredTools.length} أداة`
            : `Showing ${filteredTools.length} tool(s)`}
        </span>
        {(query || activeCategory !== "all") && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              handleCategoryChange("all");
            }}
            className="inline-flex items-center gap-1.5 font-semibold text-violet-700 dark:text-violet-300 hover:underline"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {locale === "ar" ? "إعادة ضبط الفلاتر" : "Reset filters"}
          </button>
        )}
      </div>

      {/* Grid OR Empty State */}
      {filteredTools.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredTools.map((tool, idx) => (
            <ToolCard key={tool.id} tool={tool} index={idx} />
          ))}
        </div>
      ) : (
        <div className="glass-card rounded-3xl p-12 text-center space-y-4">
          <Search className="mx-auto h-10 w-10 text-slate-400" />
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
            {locale === "ar"
              ? "لم يتم العثور على أدوات مطابقة"
              : "No matching tools found"}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {locale === "ar"
              ? "جرّب كلمات أخرى مثل PDF أو JPG أو ضغط أو توقيع."
              : "Try another search term such as PDF, JPG, compress, or sign."}
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              handleCategoryChange("all");
            }}
            className="btn-primary"
          >
            {locale === "ar" ? "عرض جميع الأدوات" : "Show All Tools"}
          </button>
        </div>
      )}
    </div>
  );
}

export default function ToolsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="glass-panel h-44 animate-pulse rounded-3xl" />
        </div>
      }
    >
      <AllToolsContent />
    </Suspense>
  );
}
