import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-plus-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: "VigoPark · Aparcamiento en tiempo real en Vigo",
  description:
    "Encuentra aparcamiento libre en Vigo (Pontevedra, Galicia) combinando vista satélite, sensores oficiales del Concello de Vigo en tiempo real, cámaras de tráfico, zona XER y avisos de conductores.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0B63F6",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es" className={plusJakarta.variable}>
      <body className="font-sans bg-slate-100 text-slate-900 antialiased overflow-hidden selection:bg-blue-100 selection:text-blue-900">
        {children}
      </body>
    </html>
  );
}
