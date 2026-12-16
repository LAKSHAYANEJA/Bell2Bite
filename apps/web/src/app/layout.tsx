import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { Bell2BiteProvider } from "@/lib/bell2bite-store";
import { Navbar } from "@/components/Navbar";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-jakarta",
});

export const metadata: Metadata = {
  title: "BELL2BITE — Schedule-Aware Campus Food Discovery",
  description: "Timetable-aware food discovery, AFTERCLASS social dining, and CRAVEGRAPH campus insights.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={jakarta.variable}>
      <body className="min-h-[100dvh] flex flex-col">
        <Bell2BiteProvider>
          <Navbar />
          <main className="flex-1 max-w-6xl w-full mx-auto px-4 pt-0 pb-24 md:py-7">
            {children}
          </main>
        </Bell2BiteProvider>
      </body>
    </html>
  );
}
