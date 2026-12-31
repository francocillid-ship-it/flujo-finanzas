import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: "Guita — Finanzas personales",
  description:
    "Gestión financiera personal pensada para ingresos variables y trabajo independiente en Argentina.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Guita",
  },
};

export const viewport: Viewport = {
  themeColor: "#141413",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es-AR" className={inter.variable}>
      <body className="font-sans min-h-screen antialiased">{children}</body>
    </html>
  );
}
