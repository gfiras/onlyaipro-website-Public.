import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: process.env.NEXT_PUBLIC_SITE_URL ? new URL(process.env.NEXT_PUBLIC_SITE_URL) : undefined,
  title: {
    default: "OnlyAiPro — Discover the right AI tools",
    template: "%s | OnlyAiPro"
  },
  description: "Turn your business needs into transparent, testable solutions assembled from verified AI tools and services.",
  applicationName: "OnlyAiPro",
  openGraph: {
    title: "OnlyAiPro — Discover the right AI tools",
    description: "Find the right AI tools for the work that matters.",
    type: "website"
  },
  robots: {
    index: true,
    follow: true
  }
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
