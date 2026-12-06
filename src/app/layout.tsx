import type { Metadata } from "next";
import { Antonio, Manrope } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/ThemeProvider";

const antonio = Antonio({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-antonio",
  display: "swap",
});

const manrope = Manrope({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-manrope",
  display: "swap",
});

export const metadata: Metadata = {
  title: "SmartQueue — No More Waiting",
  description:
    "Digital queue and live token tracking for hospitals, banks, and college offices. Book a token online and watch your turn bloom live.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-theme="dark"
      className={`${antonio.variable} ${manrope.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen antialiased selection:bg-cyanGlow/30 selection:text-cream">
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
