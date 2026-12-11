import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Leads CRM",
  description: "Shared lead CRM for Claude, Grok, and your team",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
