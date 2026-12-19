import Image from "next/image";
import { ArrowLeft } from "lucide-react";
import { Account } from "@/components/account";
import { Plans } from "@/components/plans";
import { translation } from "@/i18n/locales";

const titles = {"pt-br":"Planos", en:"Plans", es:"Planes"};

export async function generateMetadata({params}:PageProps<"/[locale]/plans">) {
  const {locale}=translation((await params).locale);
  return {title:titles[locale]+" · Hectara"};
}

export default async function PlansPage({params}:PageProps<"/[locale]/plans">) {
  const {locale}=translation((await params).locale);
  return <div className="min-h-dvh bg-[#163c34]">
    <header className="bg-[#f8faf5] text-[#163c34]">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-8 lg:px-12">
        <a className="flex min-h-11 items-center gap-2 text-xl font-bold tracking-tight" href={`/${locale}/`}>
          <ArrowLeft size={18}/><Image src="/icon.svg" width={40} height={40} alt="" unoptimized/>Hectara
        </a>
        <Account locale={locale}/>
      </div>
    </header>
    <main><Plans locale={locale}/></main>
  </div>;
}
