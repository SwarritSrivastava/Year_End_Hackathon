import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./indic-fonts";
import "./studio-fonts";
import "./globals.css";

const atkinson = localFont({
  src: [
    { path: "./fonts/atkinson-hyperlegible-next-latin-wght-normal.woff2", weight: "200 800", style: "normal" },
    { path: "./fonts/atkinson-hyperlegible-next-latin-wght-italic.woff2", weight: "200 800", style: "italic" },
  ],
  variable: "--font-atkinson",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Manabi",
  description: "A skill path for any goal, with lessons, practice and a tutor in your language.",
};

export const viewport: Viewport = { interactiveWidget: "resizes-content" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={atkinson.variable}>
      <body className="antialiased">{children}</body>
    </html>
  );
}
