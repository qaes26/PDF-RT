"use client";

import React from "react";
import Link from "next/link";
import { FileStack, Lock, Sparkles } from "lucide-react";
import { useAppContext } from "./Providers";
import { CATEGORIES } from "@/lib/tools";

export function Footer() {
  const { t, locale } = useAppContext();

  return (
    <footer className="mt-20 border-t border-slate-200/80 dark:border-slate-800/80 bg-white/70 dark:bg-[#0B1120]/90 backdrop-blur-lg">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-4">
          {/* Brand Summary */}
          <div className="space-y-4">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#1E3A8A] via-[#6D28D9] to-[#8B5CF6] text-white">
                <FileStack className="h-5 w-5" />
              </div>
              <span className="text-lg font-extrabold text-slate-900 dark:text-white">
                {t.brand.name}
              </span>
            </Link>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              {t.footer.desc}
            </p>
            <div className="inline-flex items-center gap-2 rounded-full border border-violet-500/20 bg-violet-500/10 px-3 py-1 text-xs font-medium text-violet-700 dark:text-violet-300">
              <Sparkles className="h-3.5 w-3.5" />
              <span>
                {locale === "ar"
                  ? "38 أداة متكاملة للـ PDF والصور"
                  : "38 Integrated PDF & Image Tools"}
              </span>
            </div>
          </div>

          {/* Categories */}
          <div>
            <h3 className="mb-4 text-sm font-bold text-slate-900 dark:text-white">
              {t.footer.categories}
            </h3>
            <ul className="space-y-2.5 text-sm">
              {CATEGORIES.map((cat) => (
                <li key={cat.id}>
                  <Link
                    href={`/tools?category=${cat.id}`}
                    className="text-slate-600 dark:text-slate-400 hover:text-violet-600 dark:hover:text-violet-400 transition-colors"
                  >
                    {cat.title[locale]}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Quick Links */}
          <div>
            <h3 className="mb-4 text-sm font-bold text-slate-900 dark:text-white">
              {t.footer.company}
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link
                  href="/about"
                  className="text-slate-600 dark:text-slate-400 hover:text-violet-600 dark:hover:text-violet-400 transition-colors"
                >
                  {t.footer.about}
                </Link>
              </li>
              <li>
                <Link
                  href="/privacy"
                  className="text-slate-600 dark:text-slate-400 hover:text-violet-600 dark:hover:text-violet-400 transition-colors"
                >
                  {t.footer.privacy}
                </Link>
              </li>
              <li>
                <Link
                  href="/terms"
                  className="text-slate-600 dark:text-slate-400 hover:text-violet-600 dark:hover:text-violet-400 transition-colors"
                >
                  {t.footer.terms}
                </Link>
              </li>
              <li>
                <Link
                  href="/contact"
                  className="text-slate-600 dark:text-slate-400 hover:text-violet-600 dark:hover:text-violet-400 transition-colors"
                >
                  {t.footer.contact}
                </Link>
              </li>
              <li>
                <Link
                  href="/admin"
                  className="text-slate-600 dark:text-slate-400 hover:text-violet-600 dark:hover:text-violet-400 transition-colors"
                >
                  {t.footer.admin}
                </Link>
              </li>
            </ul>
          </div>

          {/* Privacy Highlight */}
          <div className="glass-card rounded-2xl p-5">
            <div className="mb-2 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <Lock className="h-4 w-4 text-violet-600 dark:text-violet-400" />
              <span>{t.footer.privacyTitle}</span>
            </div>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              {t.footer.privacyNote}
            </p>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-slate-200/70 dark:border-slate-800 pt-6 text-xs text-slate-500 dark:text-slate-400 sm:flex-row">
          <p>{t.footer.rights}</p>
          <p>
            {locale === "ar"
              ? "مصمم للأداء العالي والخصوصية الكاملة"
              : "Built for speed, precision, and privacy"}
          </p>
        </div>
      </div>
    </footer>
  );
}
