import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "OnlyAiPro — Discover the right AI tools",
  description: "The smarter way to find, compare, and choose AI tools.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
