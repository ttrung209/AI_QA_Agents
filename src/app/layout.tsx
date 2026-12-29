import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "QA.AI — QA workspace",
  description:
    "Manual requirements and AI-assisted QA workflow with Requirements Analysis, Test Case Generation, Playwright Automation Trigger, and Bug Lifecycle Management.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#0B0E11] text-[#EAECEF] antialiased selection:bg-[#F0B90B]/30 selection:text-[#FCD535]">
        {children}
      </body>
    </html>
  );
}
