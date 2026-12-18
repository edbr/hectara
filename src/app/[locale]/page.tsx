import { Marketing } from "@/components/marketing";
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
  const { locale } = translation((await params).locale);
  return <Marketing locale={locale}/>;
}
