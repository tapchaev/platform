import type { Metadata } from "next";
import { Golos_Text, IBM_Plex_Mono, IBM_Plex_Serif } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const displayFont = IBM_Plex_Serif({
  weight: "500",
  subsets: ["cyrillic"],
  display: "swap",
  variable: "--font-plex-serif",
});

const bodyFont = Golos_Text({
  subsets: ["cyrillic", "latin"],
  display: "swap",
  variable: "--font-golos-text",
});

const monoFont = IBM_Plex_Mono({
  weight: "600",
  subsets: ["cyrillic", "latin"],
  preload: false,
  display: "swap",
  variable: "--font-plex-mono",
});

export const metadata: Metadata = {
  title: "Древо Инженера",
  description: "Карта направлений CYBER.OBARG. Начните с Linux и изучайте инженерию на практике.",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="ru" className={`${displayFont.variable} ${bodyFont.variable} ${monoFont.variable}`}>
      <body>{children}</body>
    </html>
  );
}
