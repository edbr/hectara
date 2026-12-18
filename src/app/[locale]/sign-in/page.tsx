import { AccountScreen } from "@/components/account";
import { translation } from "@/i18n/locales";

export default async function Page({params}:PageProps<"/[locale]/sign-in">) {
  const {locale} = translation((await params).locale);
  return <AccountScreen locale={locale} mode="sign-in" />;
}
