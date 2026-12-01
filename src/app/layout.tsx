import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { Cormorant_Garamond, Inter } from "next/font/google";
import { env } from "@/lib/env";
import { ToastProvider } from "@/components/ui/Toast";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], weight: ["400", "500", "600"], display: "swap", variable: "--font-inter" });
const display = Cormorant_Garamond({ subsets: ["latin"], weight: ["600", "700"], display: "swap", variable: "--font-display-serif" });

export const metadata: Metadata = {
  metadataBase: new URL(env.NEXT_PUBLIC_SITE_URL),
  title: { default: "Estúdio É · Agende seu horário", template: "%s · Estúdio É" },
  description: "Corte, barba e sobrancelha na Cachoeirinha. Escolha o barbeiro e o horário em menos de 1 minuto.",
  icons: {
    icon: [{ url: "/brand/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: "/brand/apple-touch-icon.png",
  },
  appleWebApp: { capable: true, title: "Estúdio É", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#04045C",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Lê o nonce da CSP: deixa toda página dinâmica, para cada resposta ter um nonce novo
  await headers();
  return (
    <html lang="pt-BR" className={`${inter.variable} ${display.variable}`}>
      <body className="min-h-dvh">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
