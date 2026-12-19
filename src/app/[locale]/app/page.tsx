import { Account, MapAccess } from "@/components/account";
import Image from "next/image";
import { MapLanguage } from "@/components/map-language";
import { MapWorkspace } from "@/components/map-workspace";
import Link from "next/link";
import { translation } from "@/i18n/locales";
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
        <Link className="mr-auto flex min-h-11 items-center gap-1 text-base sm:text-xl font-bold tracking-tight" aria-label="Hectara" href={`/${locale}/`}>
          <Image src="/icon.svg" alt="" width={40} height={40} unoptimized />
          <span className="hidden min-[390px]:inline">Hectara</span>
        </Link>
        <span className="hidden items-center gap-1.5 text-sm font-medium sm:flex">
          <span aria-hidden>🇧🇷</span><span className="hidden sm:inline">{t("country")}</span>
          <span className="sm:hidden">{country.iso}</span>
        </span>
        <div id="areas-nav" />
        <MapLanguage locale={locale} label={t("language")} />
        <Account locale={locale} compact />
      </header>
      <main className="flex min-h-0 flex-1 flex-col md:flex-row">
        <MapWorkspace locale={locale} />
      </main>
    </div>
    </MapAccess>
  );
}
