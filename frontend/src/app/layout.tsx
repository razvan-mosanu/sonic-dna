import type { Metadata, Viewport } from "next";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: "#07090f",
};

export const metadata: Metadata = {
  title: "Sonic DNA — Hook Engine",
  description:
    "AI platform that extracts a song's Sonic DNA, maps fan micro-communities in 3D, and generates 15-second viral TikTok & Reels concepts.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ro" className="dark">
      <body className="min-h-screen bg-[#07090f] text-slate-100 antialiased">
        {children}
      </body>
    </html>
  );
}
