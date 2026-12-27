import type { Metadata, Viewport } from "next";
import "./indic-fonts";
import "./studio-fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: "Manabi: an AI tutor you can talk to in your own language",
  description: "Pick a career goal, get a day-by-day plan, ask questions by voice in 10 Indian languages and English, and prove each skill on questions you have never seen.",
  openGraph: {
    title: "Manabi: an AI tutor you can talk to in your own language",
    description: "A daily study plan, a voice tutor in 10 Indian languages and English, and skills you prove instead of tick off.",
    siteName: "Manabi",
    type: "website",
  },
};

export const viewport: Viewport = { interactiveWidget: "resizes-content" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
