import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { PortalProvider } from "@/lib/portal-context";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: {
    template: "%s · CertTrack BKI Komersil",
    default: "CertTrack · BKI Komersil Pontianak",
  },
  description:
    "Portal customer BKI Cabang Komersil Pontianak untuk pemantauan sertifikat secara realtime, pengingat jatuh tempo, dokumen resmi, dan pengajuan perpanjangan.",
  manifest: "/manifest.json",
  icons: {
    icon: "/brand/bki-mark.svg",
    apple: "/brand/bki-mark.svg",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0A2540",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={inter.variable}>
      <body className="antialiased">
        <PortalProvider>{children}</PortalProvider>
      </body>
    </html>
  );
}
