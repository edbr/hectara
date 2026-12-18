import { AccountProvider } from "@/components/account";
import type { Metadata } from "next";
import "../globals.css";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";

export const metadata: Metadata = {
  title: "Hectara - Medir distância",
  description: "Aplicativo para medir distâncias geográficas no Brasil",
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
        <AccountProvider locale="pt-br">{children}</AccountProvider>
      </body>
    </html>
  );
}
