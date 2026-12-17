import Image from "next/image";
import Link from "next/link";
import { Preferences } from "@/components/preferences";
import { locales, tags, translation } from "@/i18n/locales";

export async function generateMetadata({ params }: PageProps<"/[locale]">) {
  const { t } = translation((await params).locale);
  return {
    title: `Hectara · ${t("measure")}`,
    description: t("description"),
    alternates: {
      languages: Object.fromEntries(locales.map((key) => [tags[key], `/${key}/`])),
    },
  };
}

export default async function LocalePage({ params }: PageProps<"/[locale]">) {
  const { locale, t } = translation((await params).locale);
  return (
    <main className="min-h-dvh flex flex-col items-center justify-center gap-6 p-6 text-center">
      <Image src="/icon.svg" alt="" width={72} height={72} unoptimized />
      <h1 className="text-4xl font-bold">Hectara</h1>
      <p>{t("description")}</p>
      <Link href={`/${locale}/app/`} className="rounded-lg bg-primary text-primary-foreground hover:bg-foreground border-b-4 border-route px-6 py-3">
        {t("appButton")}
      </Link>
      <Preferences locale={locale} language={t("language")} error={t("storage")} />
    </main>
  );
}
