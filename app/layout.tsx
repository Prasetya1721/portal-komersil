import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: "CertTrack · BKI Komersil",
  description: "Portal customer pemantauan sertifikat BKI Komersil Pontianak",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={inter.variable}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}

