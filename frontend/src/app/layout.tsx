import type { Metadata } from "next";
import { Cairo, IBM_Plex_Sans_Arabic } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/Providers";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";

const cairo = Cairo({
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-cairo",
  display: "swap",
});

const ibmPlexArabic = IBM_Plex_Sans_Arabic({
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-ibm-plex",
  display: "swap",
});

export const metadata: Metadata = {
  title: "PDF Master | كل أدوات ملفاتك في مكان واحد",
  description:
    "منصة احترافية شاملة لتحويل وتعديل وضغط وتوقيع ملفات PDF والصور بأعلى جودة وأمان تام.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ar"
      dir="rtl"
      suppressHydrationWarning
      className={`${cairo.variable} ${ibmPlexArabic.variable}`}
    >
      <body className="min-h-screen font-sans bg-[#F8FAFC] text-[#0B1120] dark:bg-[#0B1120] dark:text-[#F8FAFC] selection:bg-violet-500/25 selection:text-violet-900 dark:selection:text-violet-100">
        {/* Ambient radial accents */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
        >
          <div className="absolute -top-40 right-[-10%] h-[420px] w-[420px] rounded-full bg-violet-600/12 dark:bg-violet-600/20 blur-[110px]" />
          <div className="absolute top-[30%] left-[-12%] h-[380px] w-[380px] rounded-full bg-blue-700/10 dark:bg-blue-700/20 blur-[120px]" />
        </div>

        <Providers>
          <div className="flex min-h-screen flex-col">
            <Navbar />
            <main className="flex-1">{children}</main>
            <Footer />
          </div>
        </Providers>
      </body>
    </html>
  );
}
