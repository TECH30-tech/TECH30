import type { Metadata } from "next";
import { Anton, Space_Mono } from "next/font/google";
import "./globals.css";
import Cursor from "@/components/Cursor";
import { BackgroundLayers } from "./components/BackgroundLayers";
import { devAuthEmail } from "@/lib/dev-auth";

// Nonce-based CSP requires dynamic rendering so every request gets a fresh nonce.
export const dynamic = "force-dynamic";

const anton = Anton({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-anton",
  display: "swap",
});

const spaceMono = Space_Mono({
  weight: ["400", "700"],
  style: ["normal", "italic"],
  subsets: ["latin"],
  variable: "--font-space-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "—— // ENCRYPTED FEED",
  description: "TECH30 — encrypted signal feed and early-access member portal.",
  openGraph: {
    title: "TECH30 // ENCRYPTED FEED",
    description: "TECH30 — encrypted signal feed and early-access member portal.",
    siteName: "TECH30",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "TECH30 // ENCRYPTED FEED",
    description: "TECH30 — encrypted signal feed and early-access member portal.",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const devEmail = devAuthEmail();
  return (
    <html lang="en" className={`${anton.variable} ${spaceMono.variable} h-full`}>
      {/* data-dev-auth tells the client widgets the dev login is on (next dev only) */}
      <body className="min-h-full" data-dev-auth={devEmail ?? undefined}>
        {devEmail && <div className="t30-dev-banner">DEV LOGIN · {devEmail}</div>}
        <BackgroundLayers />
        {children}
        <Cursor />
      </body>
    </html>
  );
}
