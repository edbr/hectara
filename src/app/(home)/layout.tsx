import type { Metadata } from "next";
import "../globals.css";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";

export const metadata: Metadata = {
  title: "Hectara · Meça. Calcule. Planeje.",
  description: "Meça terrenos e distâncias no mapa, explore o relevo e estime materiais para seu projeto no Brasil.",
};

const fonts = GeistSans.variable + " " + GeistMono.variable;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body className={fonts}>
        {children}
      </body>
    </html>
  );
}
