import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "ExamRadar: predict your GTU exam from past papers",
  description:
    "ExamRadar reads years of GTU past papers, predicts the topics most likely to come, and generates practice papers with model answers.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <header className="border-b border-line bg-paper/80 backdrop-blur sticky top-0 z-20 print:hidden">
          <div className="mx-auto max-w-6xl px-5 h-14 flex items-center justify-between">
            <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
              <span aria-hidden className="relative inline-flex h-6 w-6 items-center justify-center rounded-full border-2 border-accent">
                <span className="h-1.5 w-1.5 rounded-full bg-accent" />
              </span>
              ExamRadar
            </Link>
            <nav className="text-sm text-muted flex gap-5">
              <Link href="/#subjects" className="hover:text-ink">Subjects</Link>
              <Link href="/my" className="hover:text-ink">My subjects</Link>
              <Link href="/add" className="hover:text-ink">+ Add subject</Link>
              <Link href="/how-it-works" className="hover:text-ink">How it works</Link>
            </nav>
          </div>
        </header>
        <main className="flex-1">{children}</main>
        <footer className="border-t border-line text-xs text-muted print:hidden">
          <div className="mx-auto max-w-6xl px-5 py-6 flex flex-wrap justify-between gap-2">
            <span>Built in 48 hours for Rack It Up 2026 · AI by Adaption</span>
            <span>Predictions are study guidance, not a guarantee.</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
