import type { Metadata, Viewport } from "next";
import "./indic-fonts";
import "./studio-fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: "Manabi",
  description: "A skill path for any goal, with lessons, practice and a tutor in your language.",
};

export const viewport: Viewport = { interactiveWidget: "resizes-content" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
