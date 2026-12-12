import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Providers } from "@/components/Providers";
import "./globals.css";

export const metadata: Metadata = {
  title: "KigalContent — Estudio Profesional Todo-en-Uno de Contenido, Video y Ads",
  description:
    "Estudio operativo Pro NLE para producción audiovisual 9:16, huella nativa anti-penalización, KigalChat Auto-DM, campañas Ads y bucle cerrado RMT-A.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html
      lang="es"
      className="dark"
      suppressHydrationWarning
    >
      <head>
        <meta name="color-scheme" content="dark" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
        />
      </head>
      <body className="min-h-screen bg-[var(--kc-canvas)] text-slate-100 font-sans antialiased selection:bg-sky-400/30 selection:text-sky-100 kc-ambient-bg">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
