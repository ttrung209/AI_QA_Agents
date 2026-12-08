import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
  display: "swap",
});

export const metadata: Metadata = {
  title: "QA.AI — Gemini AI QA Agent Portal",
  description:
    "Autonomous 4-agent QA workflow powered by Google Gemini AI: Requirements Analysis, Test Case Generation, Playwright Automation Trigger, and Bug Lifecycle Management.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable} dark`}>
      <body className="min-h-screen bg-[#0B0E11] text-[#EAECEF] antialiased selection:bg-[#F0B90B]/30 selection:text-[#FCD535]">
        {children}
      </body>
    </html>
  );
}
