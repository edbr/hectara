import { AccountProvider } from "@/components/account";
import "../globals.css";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { locales, tags, translation } from "@/i18n/locales";

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = translation((await params).locale);
  return (
    <html lang={tags[locale]}>
      <body className={`${GeistSans.variable} ${GeistMono.variable}`}>
        <AccountProvider locale={locale}>{children}</AccountProvider>
      </body>
    </html>
  );
}
