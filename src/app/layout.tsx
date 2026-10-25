import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import { LegacyBridge } from "@/components/legacy-bridge";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "رسوخ | أكاديمية العلم الشرعي", template: "%s | رسوخ" },
  description: "منهج متدرّج في العلوم الشرعية: مراحل، سلاسل دروس، كتب، واختبارات، مع شهادة لكل مرحلة.",
  applicationName: "رسوخ",
  metadataBase: new URL(process.env.APP_URL ?? "http://localhost:3000"),
  openGraph: { siteName: "رسوخ", locale: "ar_AR", type: "website" },
};

export const viewport: Viewport = { themeColor: "#0e332f", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ar" dir="rtl">
      <body className="min-h-dvh antialiased">
        {children}
        <LegacyBridge />
        <Toaster dir="rtl" position="bottom-center" richColors closeButton toastOptions={{ style: { fontFamily: "var(--font-sans)" } }} />
      </body>
    </html>
  );
}
