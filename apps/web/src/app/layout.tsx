import type { Metadata } from "next";
import "./globals.css";
import { Bell2BiteProvider } from "@/lib/bell2bite-store";
import { MotionShell } from "@/components/MotionShell";

export const metadata: Metadata = {
  title: "Bell2Bite — Smart Campus Break Meals & Social Dining",
  description: "Discover meals that finish before your next class, join campus tables on AfterClass, and explore live campus kitchens.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap"
        />
        <link
          rel="stylesheet"
          href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
          crossOrigin="anonymous"
        />
      </head>
      <body className="min-h-[100dvh] flex flex-col">
        <Bell2BiteProvider>
          <MotionShell>{children}</MotionShell>
        </Bell2BiteProvider>
      </body>
    </html>
  );
}
