"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  Cpu,
  FolderOpen,
  HardDrive,
  Loader2,
  Mail,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Wrench,
} from "lucide-react";
import { useAppContext } from "@/components/Providers";
import {
  ApiError,
  fetchAdminStats,
  fetchCapabilities,
  triggerAdminCleanup,
} from "@/lib/api";
import { formatBytes } from "@/lib/i18n";
import { getToolBySlug } from "@/lib/tools";
import type {
  AdminCleanupResponse,
  AdminStatsResponse,
  CapabilitiesResponse,
  CapabilityItem,
} from "@/lib/types";

function formatDurationMs(ms: number, locale: "ar" | "en"): string {
  if (!Number.isFinite(ms) || ms <= 0) return locale === "ar" ? "0 م.ث" : "0 ms";
  if (ms < 1000) {
    return `${Math.round(ms)} ${locale === "ar" ? "م.ث" : "ms"}`;
  }
  return `${(ms / 1000).toFixed(2)} ${locale === "ar" ? "ث" : "s"}`;
}

export default function AdminDashboardPage() {
  const { locale } = useAppContext();

  const [stats, setStats] = useState<AdminStatsResponse | null>(null);
  const [caps, setCaps] = useState<CapabilitiesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [cleaningMode, setCleaningMode] = useState<"none" | "expired" | "all">(
    "none"
  );
  const [cleanupNotice, setCleanupNotice] =
    useState<AdminCleanupResponse | null>(null);

  const loadDashboard = useCallback(async (isInitial = false) => {
    if (isInitial) setLoading(true);
    else setRefreshing(true);
    setErrorMsg(null);
    try {
      const [statsRes, capsRes] = await Promise.all([
        fetchAdminStats(),
        fetchCapabilities(),
      ]);
      setStats(statsRes);
      setCaps(capsRes);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.detail
          : err instanceof Error
            ? err.message
            : "Failed to load admin telemetry"
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard(true);
  }, [loadDashboard]);

  const handleCleanup = async (expiredOnly: boolean) => {
    setCleaningMode(expiredOnly ? "expired" : "all");
    setCleanupNotice(null);
    setErrorMsg(null);
    try {
      const res = await triggerAdminCleanup(expiredOnly);
      setCleanupNotice(res);
      await loadDashboard(false);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.detail
          : err instanceof Error
            ? err.message
            : "Cleanup request failed"
      );
    } finally {
      setCleaningMode("none");
    }
  };

  const maxToolRuns = useMemo(() => {
    if (!stats?.tool_usage?.length) return 1;
    return Math.max(1, ...stats.tool_usage.map((u) => u.total_runs));
  }, [stats]);

  const capabilityRows: Array<{
    key: string;
    label: { ar: string; en: string };
    item: CapabilityItem;
  }> = useMemo(() => {
    if (!caps) return [];
    return [
      {
        key: "libreoffice",
        label: { ar: "LibreOffice (soffice)", en: "LibreOffice (soffice)" },
        item: caps.libreoffice,
      },
      {
        key: "edge_headless",
        label: { ar: "Edge / Chrome Headless", en: "Edge / Chrome Headless" },
        item: caps.edge_headless,
      },
      {
        key: "tesseract",
        label: { ar: "Tesseract OCR", en: "Tesseract OCR" },
        item: caps.tesseract,
      },
      {
        key: "rapidocr",
        label: { ar: "RapidOCR (ONNX)", en: "RapidOCR (ONNX)" },
        item: caps.rapidocr,
      },
      {
        key: "rembg",
        label: { ar: "rembg (إزالة الخلفية)", en: "rembg (Background AI)" },
        item: caps.rembg,
      },
    ];
  }, [caps]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-panel rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
      >
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-500/10 px-3 py-1 text-xs font-bold text-violet-700 dark:text-violet-300">
            <Activity className="h-3.5 w-3.5" />
            {locale === "ar" ? "المراقبة والتشغيل" : "Live Telemetry & Ops"}
          </span>
          <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
            {locale === "ar"
              ? "لوحة الإدارة وحالة النظام"
              : "Admin Dashboard & System Status"}
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            {locale === "ar"
              ? "متابعة حية لاستخدام الأدوات، سجل الأخطاء، قدرات النظام، وإدارة التخزين المؤقت."
              : "Real-time usage counts, error logs, host tool capabilities, and temporary storage cleanup."}
          </p>
        </div>

        <button
          type="button"
          disabled={loading || refreshing}
          onClick={() => loadDashboard(false)}
          data-testid="admin-refresh-btn"
          className="btn-secondary shrink-0"
        >
          <RefreshCw
            className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
          />
          <span>{locale === "ar" ? "تحديث البيانات" : "Refresh Data"}</span>
        </button>
      </motion.div>

      {/* Error Banner */}
      {errorMsg && (
        <div className="flex items-center gap-3 rounded-2xl border border-red-500/35 bg-red-500/10 p-4 text-sm font-medium text-red-700 dark:text-red-300">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Cleanup Confirmation Banner */}
      {cleanupNotice && (
        <div
          data-testid="cleanup-result-banner"
          className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-4 text-sm text-emerald-800 dark:text-emerald-200"
        >
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <div>
              <p className="font-bold">
                {locale === "ar"
                  ? `تم حذف ${cleanupNotice.deleted_jobs} مجلد مؤقت وتحرير ${formatBytes(cleanupNotice.freed_bytes, locale)}`
                  : cleanupNotice.message}
              </p>
              <p className="text-xs opacity-80">
                {locale === "ar"
                  ? `المجلدات المتبقية حالياً: ${cleanupNotice.remaining_dirs}`
                  : `Remaining temp directories: ${cleanupNotice.remaining_dirs}`}
              </p>
            </div>
          </div>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="glass-card h-32 animate-pulse rounded-2xl"
            />
          ))}
        </div>
      ) : (
        <>
          {/* KPI Summary Cards */}
          {stats && (
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="glass-card rounded-2xl p-5 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
                  <span>
                    {locale === "ar" ? "إجمالي المهام" : "Total Jobs"}
                  </span>
                  <BarChart3 className="h-4 w-4 text-violet-500" />
                </div>
                <p
                  data-testid="stat-total-jobs"
                  className="text-3xl font-black text-slate-900 dark:text-white"
                >
                  {stats.total_jobs}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {locale === "ar"
                    ? `ناجحة: ${stats.completed_jobs} • فاشلة: ${stats.failed_jobs} • ملغاة: ${stats.cancelled_jobs}`
                    : `Done: ${stats.completed_jobs} • Failed: ${stats.failed_jobs} • Cancelled: ${stats.cancelled_jobs}`}
                </p>
              </div>

              <div className="glass-card rounded-2xl p-5 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
                  <span>
                    {locale === "ar" ? "نسبة النجاح" : "Success Rate"}
                  </span>
                  <ShieldCheck className="h-4 w-4 text-emerald-500" />
                </div>
                <p className="text-3xl font-black text-emerald-600 dark:text-emerald-400">
                  {stats.success_rate.toFixed(1)}%
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {locale === "ar"
                    ? `مهام نشطة بالذاكرة: ${stats.active_jobs_in_memory}`
                    : `Active jobs in memory: ${stats.active_jobs_in_memory}`}
                </p>
              </div>

              <div className="glass-card rounded-2xl p-5 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
                  <span>
                    {locale === "ar" ? "متوسط زمن المعالجة" : "Avg Duration"}
                  </span>
                  <Clock className="h-4 w-4 text-blue-500" />
                </div>
                <p className="text-3xl font-black text-slate-900 dark:text-white">
                  {formatDurationMs(stats.avg_duration_ms, locale)}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
                  <Mail className="h-3.5 w-3.5" />
                  {locale === "ar"
                    ? `رسائل التواصل: ${stats.contact_messages_count}`
                    : `Contact messages: ${stats.contact_messages_count}`}
                </p>
              </div>

              <div className="glass-card rounded-2xl p-5 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
                  <span>
                    {locale === "ar" ? "التخزين المؤقت" : "Temp Storage"}
                  </span>
                  <HardDrive className="h-4 w-4 text-fuchsia-500" />
                </div>
                <p className="text-3xl font-black text-slate-900 dark:text-white">
                  {formatBytes(stats.temp_storage_bytes, locale)}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
                  <FolderOpen className="h-3.5 w-3.5" />
                  {locale === "ar"
                    ? `${stats.temp_dirs_count} مجلد مؤقت`
                    : `${stats.temp_dirs_count} temp directory(s)`}
                </p>
              </div>
            </section>
          )}

          {/* Temp Storage Cleanup Controls */}
          <section className="glass-card rounded-3xl p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Trash2 className="h-5 w-5 text-violet-600 dark:text-violet-400" />
                <span>
                  {locale === "ar"
                    ? "إدارة وتنظيف الملفات المؤقتة"
                    : "Temporary Files Cleanup Control"}
                </span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                {locale === "ar"
                  ? "يتم التنظيف تلقائياً كل دقيقة للملفات الأقدم من 15 دقيقة، ويمكنك تشغيل التنظيف الفوري يدوياً من هنا."
                  : "Background cleanup runs every minute for jobs older than 15 minutes. Trigger manual cleanup anytime below."}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                disabled={cleaningMode !== "none"}
                onClick={() => handleCleanup(true)}
                data-testid="cleanup-expired-btn"
                className="btn-secondary"
              >
                {cleaningMode === "expired" && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                <span>
                  {locale === "ar"
                    ? "حذف المنتهية فقط"
                    : "Clean Expired Only"}
                </span>
              </button>

              <button
                type="button"
                disabled={cleaningMode !== "none"}
                onClick={() => handleCleanup(false)}
                data-testid="cleanup-all-btn"
                className="btn-primary"
              >
                {cleaningMode === "all" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                )}
                <span>
                  {locale === "ar"
                    ? "تنظيف كل الملفات الخاملة الآن"
                    : "Clean All Idle Temp Files"}
                </span>
              </button>
            </div>
          </section>

          {/* System Capabilities */}
          {caps && (
            <section className="glass-card rounded-3xl p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Cpu className="h-5 w-5 text-violet-600 dark:text-violet-400" />
                  <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                    {locale === "ar"
                      ? "قدرات النظام والأدوات المثبتة"
                      : "System Capabilities & External Engines"}
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1 font-mono">
                    Python {caps.python_version}
                  </span>
                  <span className="rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1 font-mono max-w-[260px] truncate">
                    {caps.platform}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {capabilityRows.map((row) => (
                  <div
                    key={row.key}
                    className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/75 dark:bg-slate-950/60 p-4 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900 dark:text-white">
                        {row.label[locale]}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          row.item.available
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                        }`}
                      >
                        {row.item.available ? (
                          <>
                            <CheckCircle2 className="h-3 w-3" />
                            {locale === "ar" ? "متاح" : "Available"}
                          </>
                        ) : (
                          <>
                            <AlertTriangle className="h-3 w-3" />
                            {locale === "ar" ? "غير مثبت" : "Optional / Fallback"}
                          </>
                        )}
                      </span>
                    </div>

                    {row.item.version && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {row.item.version}
                      </p>
                    )}
                    {row.item.path && (
                      <p
                        dir="ltr"
                        className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate"
                        title={row.item.path}
                      >
                        {row.item.path}
                      </p>
                    )}
                    {row.item.note && (
                      <p className="text-[11px] text-slate-600 dark:text-slate-400">
                        {row.item.note}
                      </p>
                    )}
                  </div>
                ))}
              </div>

              {/* Tools Status & Arabic Fonts */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <Wrench className="h-3.5 w-3.5" />
                    {locale === "ar"
                      ? "وضع المحركات النشطة"
                      : "Active Engine Modes"}
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {Object.entries(caps.tools_status || {}).map(
                      ([k, v]) => (
                        <span
                          key={k}
                          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900 px-3 py-1 text-xs"
                        >
                          <strong className="text-slate-700 dark:text-slate-200">
                            {k}:
                          </strong>{" "}
                          <span className="font-mono text-violet-700 dark:text-violet-300">
                            {v}
                          </span>
                        </span>
                      )
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {locale === "ar"
                      ? `الخطوط العربية المكتشفة (${caps.arabic_fonts.length})`
                      : `Detected Arabic Fonts (${caps.arabic_fonts.length})`}
                  </h3>
                  {caps.arabic_fonts.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {caps.arabic_fonts.slice(0, 10).map((font) => (
                        <span
                          key={font}
                          className="rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 font-mono text-[11px] text-slate-700 dark:text-slate-300"
                        >
                          {font}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {locale === "ar"
                        ? "لم يتم الإبلاغ عن مسارات خطوط محددة."
                        : "No custom font entries reported."}
                    </p>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* Usage Breakdown & Recent Errors */}
          {stats && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Tool Usage */}
              <section className="glass-card rounded-3xl p-6 space-y-4">
                <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  {locale === "ar"
                    ? "إحصائيات استخدام الأدوات"
                    : "Tool Usage Breakdown"}
                </h2>

                {stats.tool_usage.length === 0 ? (
                  <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                    {locale === "ar"
                      ? "لم يتم تنفيذ أي مهام معالجة حتى الآن."
                      : "No tool runs recorded yet."}
                  </p>
                ) : (
                  <div className="space-y-3 max-h-[380px] overflow-y-auto pe-1">
                    {stats.tool_usage.map((item) => {
                      const toolMeta = getToolBySlug(item.tool_id);
                      const pct = Math.round(
                        (item.total_runs / maxToolRuns) * 100
                      );
                      return (
                        <div
                          key={item.tool_id}
                          className="rounded-xl border border-slate-200/70 dark:border-slate-800 bg-white/70 dark:bg-slate-950/60 p-3.5 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                            <span className="font-bold text-slate-900 dark:text-white">
                              {toolMeta
                                ? toolMeta.title[locale]
                                : item.tool_id}
                            </span>
                            <span className="font-mono text-xs text-slate-600 dark:text-slate-400">
                              {item.total_runs}{" "}
                              {locale === "ar" ? "عملية" : "runs"} •{" "}
                              {formatDurationMs(item.avg_duration_ms, locale)}
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                            <div
                              style={{ width: `${pct}%` }}
                              className="h-full rounded-full bg-gradient-to-r from-[#1E3A8A] via-[#6D28D9] to-[#8B5CF6]"
                            />
                          </div>
                          <div className="flex gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="text-emerald-600 dark:text-emerald-400">
                              {locale === "ar" ? "نجاح" : "OK"}:{" "}
                              {item.completed}
                            </span>
                            <span className="text-red-600 dark:text-red-400">
                              {locale === "ar" ? "فشل" : "Fail"}: {item.failed}
                            </span>
                            <span>
                              {locale === "ar" ? "إلغاء" : "Cancel"}:{" "}
                              {item.cancelled}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Recent Error Logs */}
              <section className="glass-card rounded-3xl p-6 space-y-4">
                <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  {locale === "ar" ? "سجل الأخطاء الأخيرة" : "Recent Error Logs"}
                </h2>

                {stats.recent_errors.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-10 text-center space-y-2">
                    <CheckCircle2 className="h-8 w-8 text-emerald-500" />
                    <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                      {locale === "ar"
                        ? "لا توجد أخطاء مسجلة حالياً"
                        : "No errors recorded"}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-[380px] overflow-y-auto pe-1">
                    {stats.recent_errors.map((err, idx) => (
                      <div
                        key={`${err.job_id}-${idx}`}
                        className="rounded-xl border border-red-500/25 bg-red-500/5 p-3.5 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-red-700 dark:text-red-300">
                            {err.tool_id}
                          </span>
                          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            {err.created_at}
                          </span>
                        </div>
                        <p className="text-xs text-slate-700 dark:text-slate-300 break-words">
                          {err.error_message}
                        </p>
                        <p className="font-mono text-[10px] text-slate-400">
                          job: {err.job_id}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
}
