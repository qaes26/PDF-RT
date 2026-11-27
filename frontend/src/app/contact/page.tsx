"use client";

import React, { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Mail,
  MessageSquare,
  Send,
  ShieldCheck,
  User,
} from "lucide-react";
import { useAppContext } from "@/components/Providers";
import { ApiError, submitContactForm } from "@/lib/api";
import type { ContactResponse } from "@/lib/types";

export default function ContactPage() {
  const { locale } = useAppContext();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successData, setSuccessData] = useState<ContactResponse | null>(null);

  const validateClient = (): string | null => {
    const n = name.trim();
    const em = email.trim();
    const sub = subject.trim();
    const msg = message.trim();

    if (n.length < 2) {
      return locale === "ar"
        ? "يرجى إدخال الاسم (حرفان على الأقل)."
        : "Please enter your name (at least 2 characters).";
    }
    if (!em.includes("@") || !em.split("@")[1]?.includes(".")) {
      return locale === "ar"
        ? "يرجى إدخال بريد إلكتروني صحيح."
        : "Please enter a valid email address.";
    }
    if (sub.length < 2) {
      return locale === "ar"
        ? "يرجى إدخال موضوع الرسالة."
        : "Please enter a message subject.";
    }
    if (msg.length < 5) {
      return locale === "ar"
        ? "يرجى كتابة تفاصيل الرسالة (5 أحرف على الأقل)."
        : "Please write your message (at least 5 characters).";
    }
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessData(null);

    const clientErr = validateClient();
    if (clientErr) {
      setErrorMsg(clientErr);
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitContactForm({
        name: name.trim(),
        email: email.trim(),
        subject: subject.trim(),
        message: message.trim(),
      });
      setSuccessData(res);
      setName("");
      setEmail("");
      setSubject("");
      setMessage("");
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.detail);
      } else {
        setErrorMsg(
          locale === "ar"
            ? "تعذر إرسال الرسالة، يرجى المحاولة لاحقاً."
            : "Could not send message. Please try again."
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8 space-y-8">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="text-center max-w-2xl mx-auto space-y-3"
      >
        <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-500/10 px-3.5 py-1 text-xs font-bold text-violet-700 dark:text-violet-300">
          <MessageSquare className="h-3.5 w-3.5" />
          {locale === "ar" ? "الدعم والتواصل" : "Support & Feedback"}
        </span>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">
          {locale === "ar" ? "تواصل معنا" : "Contact Us"}
        </h1>
        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400">
          {locale === "ar"
            ? "هل واجهت مشكلة تقنية أو لديك اقتراح لأداة جديدة؟ أرسل رسالتك وسنستلمها فوراً في النظام."
            : "Have a technical question, bug report, or feature request? Send your message directly to our backend inbox."}
        </p>
      </motion.div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Form */}
        <motion.form
          onSubmit={handleSubmit}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.05 }}
          className="glass-panel lg:col-span-2 rounded-3xl p-6 sm:p-8 space-y-5"
        >
          {successData && (
            <div
              data-testid="contact-success"
              className="flex items-start gap-3 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-4 text-sm text-emerald-800 dark:text-emerald-200"
            >
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <div>
                <p className="font-bold">
                  {locale === "ar"
                    ? successData.message_ar || successData.message
                    : successData.message || successData.message_ar}
                </p>
                <p className="mt-0.5 text-xs opacity-80">
                  {locale === "ar"
                    ? `رقم المرجع: #${successData.id}`
                    : `Reference ID: #${successData.id}`}
                </p>
              </div>
            </div>
          )}

          {errorMsg && (
            <div
              data-testid="contact-error"
              className="flex items-center gap-3 rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-sm font-medium text-red-700 dark:text-red-300"
            >
              <AlertCircle className="h-5 w-5 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="contact-name"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300"
              >
                <User className="h-3.5 w-3.5 text-violet-500" />
                {locale === "ar" ? "الاسم الكامل" : "Full Name"}
              </label>
              <input
                id="contact-name"
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={locale === "ar" ? "مثال: أحمد محمد" : "e.g. Alex Taylor"}
                className="input-field"
              />
            </div>

            <div>
              <label
                htmlFor="contact-email"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300"
              >
                <Mail className="h-3.5 w-3.5 text-violet-500" />
                {locale === "ar" ? "البريد الإلكتروني" : "Email Address"}
              </label>
              <input
                id="contact-email"
                type="email"
                required
                minLength={5}
                maxLength={160}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="input-field"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="contact-subject"
              className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-300"
            >
              {locale === "ar" ? "الموضوع" : "Subject"}
            </label>
            <input
              id="contact-subject"
              type="text"
              required
              minLength={2}
              maxLength={200}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder={
                locale === "ar"
                  ? "مثال: استفسار حول تحويل PDF إلى Word"
                  : "e.g. Question about PDF to Word conversion"
              }
              className="input-field"
            />
          </div>

          <div>
            <label
              htmlFor="contact-message"
              className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-300"
            >
              {locale === "ar" ? "نص الرسالة" : "Message"}
            </label>
            <textarea
              id="contact-message"
              rows={5}
              required
              minLength={5}
              maxLength={4000}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={
                locale === "ar"
                  ? "اكتب تفاصيل استفسارك أو ملاحظتك هنا..."
                  : "Write your inquiry or feedback in detail..."
              }
              className="input-field resize-y"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            data-testid="contact-submit-btn"
            className="btn-primary w-full sm:w-auto min-w-[200px]"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            <span>
              {submitting
                ? locale === "ar"
                  ? "جاري الإرسال..."
                  : "Sending..."
                : locale === "ar"
                  ? "إرسال الرسالة"
                  : "Send Message"}
            </span>
          </button>
        </motion.form>

        {/* Side Info */}
        <div className="space-y-4">
          <div className="glass-card rounded-3xl p-6 space-y-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/12 text-violet-600 dark:text-violet-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              {locale === "ar" ? "حفظ محلي آمن" : "Private Local Inbox"}
            </h2>
            <p className="text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              {locale === "ar"
                ? "تُحفظ رسائل التواصل محلياً داخل قاعدة بيانات المنصة دون مشاركتها مع أي طرف خارجي."
                : "Contact submissions are stored locally in the platform database with zero third-party sharing."}
            </p>
          </div>

          <div className="glass-card rounded-3xl p-6 space-y-3">
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              {locale === "ar" ? "روابط مفيدة" : "Helpful Links"}
            </h2>
            <ul className="space-y-2 text-xs sm:text-sm">
              <li>
                <Link
                  href="/admin"
                  className="font-semibold text-violet-700 dark:text-violet-300 hover:underline"
                >
                  {locale === "ar"
                    ? "فحص حالة الخادم والأدوات"
                    : "Check Server & Tool Status"}
                </Link>
              </li>
              <li>
                <Link
                  href="/privacy"
                  className="font-semibold text-violet-700 dark:text-violet-300 hover:underline"
                >
                  {locale === "ar" ? "سياسة الخصوصية" : "Privacy Policy"}
                </Link>
              </li>
              <li>
                <Link
                  href="/tools"
                  className="font-semibold text-violet-700 dark:text-violet-300 hover:underline"
                >
                  {locale === "ar" ? "استعراض جميع الأدوات" : "Browse All Tools"}
                </Link>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
