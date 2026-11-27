"use client";

import React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
  Code2,
  Combine,
  Crop,
  Edit3,
  FileCode,
  FileImage,
  FileOutput,
  FilePlus,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  GitCompare,
  Hash,
  Image as ImageIcon,
  ImageDown,
  ImagePlus,
  Images,
  Layers,
  Lock,
  Maximize2,
  Minimize2,
  PenTool,
  Presentation,
  RefreshCw,
  RotateCw,
  ScanText,
  Scissors,
  Sheet,
  Sparkles,
  Stamp,
  Table,
  Trash2,
  Unlock,
  Wand2,
  type LucideIcon,
} from "lucide-react";
import { useAppContext } from "./Providers";
import type { ToolDefinition } from "@/lib/types";

export const ICON_MAP: Record<string, LucideIcon> = {
  FileText,
  FileImage,
  ImagePlus,
  Images,
  Presentation,
  Sheet,
  Code2,
  FileCode,
  FileSpreadsheet,
  ImageDown,
  Table,
  ScanText,
  Image: ImageIcon,
  Combine,
  Scissors,
  Minimize2,
  RotateCw,
  Trash2,
  ArrowUpDown,
  FilePlus,
  Hash,
  Stamp,
  Lock,
  Unlock,
  PenTool,
  Edit3,
  Crop,
  GitCompare,
  RefreshCw,
  Maximize2,
  Sparkles,
  Wand2,
  FilePlus2,
  FileOutput,
  Layers,
};

export function ToolIcon({
  name,
  className = "h-6 w-6",
}: {
  name: string;
  className?: string;
}) {
  const Icon = ICON_MAP[name] || FileText;
  return <Icon className={className} />;
}

export interface ToolCardProps {
  tool: ToolDefinition;
  index?: number;
  compact?: boolean;
}

export function ToolCard({ tool, index = 0, compact = false }: ToolCardProps) {
  const { locale, t } = useAppContext();
  const ArrowIcon = locale === "ar" ? ArrowLeft : ArrowRight;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.28, delay: Math.min(index * 0.025, 0.25) }}
      whileHover={{ y: -4 }}
      className="h-full"
    >
      <Link
        href={`/tools/${tool.slug}`}
        className="group glass-card flex h-full flex-col justify-between rounded-2xl p-5 hover:border-violet-500/45 hover:shadow-glow/30"
      >
        <div>
          <div className="mb-4 flex items-start justify-between gap-3">
            <div
              className={`flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br ${tool.accentGradient} text-white shadow-md transition-transform duration-300 group-hover:scale-110`}
            >
              <ToolIcon name={tool.icon} className="h-6 w-6" />
            </div>

            {tool.popular && (
              <span className="inline-flex items-center gap-1 rounded-full border border-violet-500/25 bg-violet-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-violet-700 dark:text-violet-300">
                <Sparkles className="h-3 w-3" />
                {t.common.popular}
              </span>
            )}
          </div>

          <h3 className="mb-1.5 text-base font-bold text-slate-900 dark:text-white group-hover:text-violet-700 dark:group-hover:text-violet-300 transition-colors">
            {tool.title[locale]}
          </h3>

          {!compact && (
            <p className="text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-400 line-clamp-2">
              {tool.shortDesc[locale]}
            </p>
          )}
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-slate-200/60 dark:border-slate-800/70 pt-3 text-xs font-semibold text-violet-700 dark:text-violet-300">
          <span>{t.common.openTool}</span>
          <ArrowIcon className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5" />
        </div>
      </Link>
    </motion.div>
  );
}
