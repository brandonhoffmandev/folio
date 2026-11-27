import type { Metadata } from "next";
import { Inter, Source_Serif_4 } from "next/font/google";
import "./globals.css";

const ui = Inter({ subsets: ["latin"], variable: "--font-ui" });
const docFont = Source_Serif_4({ subsets: ["latin"], variable: "--font-doc" });

export const metadata: Metadata = {
  title: { default: "Folio", template: "%s · Folio" },
  description: "Write, share and revise team documents.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${ui.variable} ${docFont.variable}`}>
      <body className="min-h-dvh font-sans">{children}</body>
    </html>
  );
}
