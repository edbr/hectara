import { Account, MapAccess } from "@/components/account";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { MapWorkspace } from "@/components/map-workspace";
import Link from "next/link";
import { locales, names, tags, translation } from "@/i18n/locales";
import { country } from "@/config/countries";

export async function generateMetadata({ params }: PageProps<"/[locale]/app">) {
  const { t } = translation((await params).locale);
  return { title: `${t("measure")} · Hectara`, description: t("description") };
}

export default async function AppPage({ params }: PageProps<"/[locale]/app">) {
  const { locale, t } = translation((await params).locale);
  return (
    <MapAccess locale={locale}>
    <div className="flex h-dvh flex-col bg-white text-foreground" style={{
      padding: "env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)"
    }}>
      <header className="flex flex-wrap items-center gap-2 border-b px-3 py-2 md:px-6">
        <Link className="mr-auto flex min-h-11 items-center gap-1 text-base sm:text-xl font-bold tracking-tight" href={`/${locale}/`}>
          <Image src="/icon.svg" alt="" width={40} height={40} unoptimized />
          Hectara
        </Link>
        <span className="hidden items-center gap-1.5 text-sm font-medium sm:flex">
          <span aria-hidden>🇧🇷</span><span className="hidden sm:inline">{t("country")}</span>
          <span className="sm:hidden">{country.iso}</span>
        </span>
        <nav aria-label={t("language")} className="flex border-l pl-1 md:ml-3 md:pl-3">
          {locales.map((key) => (
            <Button asChild key={key} className="aria-current:bg-accent aria-current:font-bold aria-current:text-foreground">
              <a lang={tags[key]} aria-label={names[key]} aria-current={key === locale ? "page" : undefined}
                href={`/${key}/app/`}>{key.slice(0, 2).toUpperCase()}</a>
            </Button>
          ))}
        </nav>
        <Account locale={locale} compact />
      </header>
      <main className="flex min-h-0 flex-1 flex-col md:flex-row">
        <MapWorkspace locale={locale} />
      </main>
    </div>
    </MapAccess>
  );
}
