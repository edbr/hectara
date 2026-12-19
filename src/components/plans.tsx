"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, X } from "lucide-react";
import { tags, type Locale } from "@/i18n/locales";

import {prices,isCycle,type Cycle} from "@/config/plans";
const content = {
  "pt-br": {
    title:"Escolha seu plano", intro:"Todas as ferramentas do Hectara em todos os planos. Escolha a frequência de pagamento.",
    weekly:"Semanal", week:"semana", weeklyText:"Um pagamento por semana", comparison:"em relação a 12 mensalidades",
    annual:"Anual", monthly:"Mensal", year:"ano", month:"mês", save:"Economize", perYear:"por ano",
    yearly:"Um pagamento por ano", monthlyText:"Um pagamento por mês",
    cta:"Continuar com o plano", review:"Revisar plano", confirm:"Continuar para o Stripe", edit:"Alterar plano", close:"Fechar",
    terms:"Assinatura com renovação automática. Pague pelo Stripe e receba o link de acesso por e-mail. Cancele quando quiser.", cancel:"Pagamento cancelado. Você pode tentar novamente.", error:"Não foi possível verificar o pagamento. Tente novamente.", required:"Escolha um plano para acessar o mapa.", manage:"Gerenciar assinatura",
    open:"Abrir o mapa", included:["Medições e GPS","Camadas do terreno","11 calculadoras de serviços"],
  },
  en:{
    title:"Choose your plan", intro:"All plans include all Hectara tools. Choose how often you’d like to pay.",
    weekly:"Weekly", week:"week", weeklyText:"One payment per week", comparison:"compared with 12 monthly payments",
    annual:"Annual", monthly:"Monthly", year:"year", month:"month", save:"Save", perYear:"per year",
    yearly:"One payment per year", monthlyText:"One payment per month",
    review:"Review plan", confirm:"Continue to Stripe", edit:"Change plan", close:"Close",
    terms:"Subscriptions renew automatically. Pay through Stripe and receive a sign-in link by email. Cancel anytime.", cancel:"Checkout canceled. You can try again.", error:"We couldn’t verify payment. Please try again.", required:"Choose a plan to access the map.", manage:"Manage subscription",
    open:"Open map", included:["Measurements and GPS","Terrain layers","11 job calculators"],
  },
  es:{
    title:"Elige tu plan", intro:"Todos los planes incluyen todas las herramientas de Hectara. Elige la frecuencia de pago.",
    weekly:"Semanal", week:"semana", weeklyText:"Un pago por semana", comparison:"frente a 12 pagos mensuales",
    annual:"Anual", monthly:"Mensual", year:"año", month:"mes", save:"Ahorra", perYear:"al año",
    yearly:"Un pago al año", monthlyText:"Un pago al mes",
    review:"Revisar plan", confirm:"Continuar a Stripe", edit:"Cambiar plan", close:"Cerrar",
    terms:"La suscripción se renueva automáticamente. Paga con Stripe y recibe el enlace de acceso por correo. Cancela cuando quieras.", cancel:"Pago cancelado. Puedes volver a intentarlo.", error:"No se pudo verificar el pago. Inténtalo de nuevo.", required:"Elige un plan para acceder al mapa.", manage:"Gestionar suscripción",
    open:"Abrir mapa", included:["Mediciones y GPS","Capas del terreno","11 calculadoras de servicios"],
  },
};

export function Plans({locale}:{locale:Locale}) {
  const t = content[locale];
  const [cycle,setCycle] = useState<Cycle>("annual");
  const [notice,setNotice] = useState<"error"|"cancel"|"required"|null>(null);
  const [access,setAccess] = useState<"none"|"owner"|"subscriber">("none");
  const [attempt,setAttempt]=useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const money = (cents:number)=> (cents/100).toLocaleString(tags[locale],{style:"currency",currency:"BRL",currencyDisplay:"narrowSymbol"});
  const periods = {weekly:t.week, monthly:t.month, annual:t.year};
  const billing = {weekly:t.weeklyText, monthly:t.monthlyText, annual:t.yearly};
  const savings = prices.monthly*12-prices.annual;
  useEffect(()=>{
    const params=new URLSearchParams(location.search);
    const plan=params.get("plan");
    const status=params.get("billing");
    const frame=requestAnimationFrame(()=>{
      if (isCycle(plan)) setCycle(plan);
      if (status==="cancel" || status==="required" || status==="error") setNotice(status);
      if (status==="review" && isCycle(plan)) dialog.current?.showModal();
    });
    const controller=new AbortController();
    fetch("/api/billing/"+locale+"/status",{cache:"no-store",signal:controller.signal})
      .then(async response=>{
        if (!response.ok) return;
        const status=await response.json();
        if (status.paid===true || status.owner===true) {
          dialog.current?.close();
          setAccess(status.paid || status.canManage ? "subscriber" : "owner");
        }
      }).catch(()=>{ /* Checkout independently verifies the account. */ });
    return ()=>{cancelAnimationFrame(frame);controller.abort();};
  },[locale]);
  return <section id="plans" aria-labelledby="plan-title" className="scroll-mt-4 bg-[#163c34] px-5 py-16 text-center text-white md:py-24">
    <div className="mx-auto max-w-5xl">
      <h1 id="plan-title" className="text-4xl font-semibold tracking-tight md:text-5xl">{t.title}</h1>
      <p className="mx-auto mt-4 max-w-lg text-secondary">{t.intro}</p>
      <ul className="my-7 flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm">
        {t.included.map(item=><li className="flex items-center gap-1" key={item}><Check size={16} className="text-accent"/>{item}</li>)}
      </ul>
      {notice && <p role="alert" className="mb-5 text-accent">{t[notice]}</p>}
      {access!=="none" ? <div className="flex flex-wrap items-center justify-center gap-5">
        <a href={`/${locale}/app/`} className="rounded-xl bg-accent px-6 py-3 font-semibold text-foreground">{t.open}</a>
        {access==="subscriber" && <form method="post" action={`/api/billing/${locale}/portal`}>
          <button className="rounded-xl border border-white px-6 py-3">{t.manage}</button>
        </form>}
      </div> : <>
      <fieldset className="grid gap-4 text-left md:grid-cols-3">
        <legend className="sr-only">{t.title}</legend>
        {(["weekly","monthly","annual"] as const).map(option=>
          <label key={option} className={`cursor-pointer rounded-2xl border-2 p-5 text-foreground focus-within:ring-2 focus-within:ring-white focus-within:ring-offset-4 focus-within:ring-offset-primary lg:p-7 ${cycle===option?"border-accent bg-[#effbdc]":"border-white bg-white"}`}>
            <span className="flex flex-wrap items-center gap-2 text-lg font-semibold">
              <input type="radio" name="cycle" value={option} aria-label={t[option]} checked={cycle===option}
                onChange={()=>setCycle(option)} className="size-5 accent-primary"/>
              {t[option]}
              {option==="annual" && <span className="ml-auto rounded-full bg-accent px-2 py-1 text-xs font-semibold">{t.save} {money(savings)}</span>}
            </span>
            <span className="mt-5 block"><span className="text-3xl lg:text-4xl font-semibold tracking-tight">{money(prices[option])}</span> / {periods[option]}</span>
            <span className="mt-2 block text-sm text-muted-foreground">{billing[option]}</span>
          </label>)}
      </fieldset>
      <button className="mt-7 inline-flex min-h-12 items-center gap-3 rounded-xl bg-accent px-7 font-semibold text-foreground hover:bg-white"
        onClick={()=>{setAttempt(crypto.randomUUID());dialog.current?.showModal();}}>{"cta" in t ? t.cta : t.review}<ArrowRight size={18}/></button>
      <p className="mx-auto mt-4 max-w-md text-sm text-secondary">{t.terms}</p>
      </>}
    </div>
    <dialog ref={dialog} aria-labelledby="review-title" className="m-auto w-[min(92%,28rem)] rounded-3xl bg-white p-6 text-left text-foreground shadow-xl backdrop:bg-black/50">
      <div className="flex items-center justify-between">
        <h3 id="review-title" className="text-2xl font-semibold">{t.review}</h3>
        <button aria-label={t.close} className="grid size-11 place-items-center rounded-full border hover:bg-muted" onClick={()=>dialog.current?.close()}><X size={18}/></button>
      </div>
      <div className="my-5 rounded-xl bg-muted p-5">
        <p className="font-semibold">Hectara · {t[cycle]}</p>
        <p className="my-2 text-3xl font-bold">{money(prices[cycle])}</p>
        <p>{billing[cycle]}</p>
        {cycle==="annual" && <p className="mt-2 text-sm">{t.save} {money(savings)} {t.perYear} {t.comparison}.</p>}
      </div>
      <p className="text-sm leading-6">{t.terms}</p>
      <form method="post" action={`/api/billing/${locale}/${cycle}`}>
      <input type="hidden" name="attempt" value={attempt}/>
      <button type="submit" className="mt-5 h-12 w-full rounded-xl bg-primary font-semibold text-white hover:bg-foreground">{t.confirm}</button>
      </form>
      <button onClick={()=>dialog.current?.close()} className="mt-2 h-11 w-full rounded-xl border border-primary">{t.edit}</button>
    </dialog>
  </section>;
}
