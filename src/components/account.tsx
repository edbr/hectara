"use client";

import {useEffect,useState} from "react";
import Image from "next/image";
import {LogIn,LogOut} from "lucide-react";
import {messages,type Locale} from "@/i18n/locales";

const copy={
  "pt-br":{login:"Entrar",logout:"Sair",plans:"Ver planos",back:"Voltar ao início",email:"Seu e-mail",send:"Enviar link de acesso",help:"Use o e-mail informado no pagamento.",sent:"Confira seu e-mail. Se houver uma assinatura, você receberá um link válido por 15 minutos.",pending:"Estamos verificando seu pagamento. Não pague de novo. Se o link não chegar, solicite outro abaixo.",expired:"Link inválido ou expirado. Solicite outro.",error:"Serviço indisponível. Tente novamente.",loading:"Aguarde…",confirm:"Confirme o acesso neste dispositivo."},
  en:{login:"Sign in",logout:"Sign out",plans:"View plans",back:"Back to home",email:"Email address",send:"Send sign-in link",help:"Use the email you entered at checkout.",sent:"Check your email. If a subscription exists, you’ll receive a link valid for 15 minutes.",pending:"We’re checking your payment. Please don’t pay again. If your link doesn’t arrive, request another below.",expired:"Invalid or expired link. Request another.",error:"Service unavailable. Please try again.",loading:"Please wait…",confirm:"Confirm sign-in on this device."},
  es:{login:"Iniciar sesión",logout:"Salir",plans:"Ver planes",back:"Volver al inicio",email:"Correo electrónico",send:"Enviar enlace de acceso",help:"Usa el correo que ingresaste al pagar.",sent:"Revisa tu correo. Si tienes una suscripción, recibirás un enlace válido durante 15 minutos.",pending:"Estamos verificando el pago. No vuelvas a pagar. Si no llega el enlace, solicita otro.",expired:"Enlace inválido o vencido. Solicita otro.",error:"Servicio no disponible. Inténtalo de nuevo.",loading:"Espera…",confirm:"Confirma el acceso en este dispositivo."},
};
const button="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl border border-primary bg-primary px-3 text-sm font-semibold text-white hover:bg-foreground";
export function Account({locale,compact=false}:{locale:Locale;compact?:boolean}){
  const t=copy[locale];
  const [signed,setSigned]=useState(compact);
  useEffect(()=>{
    if(!compact) fetch("/api/billing/"+locale+"/status",{cache:"no-store"}).then(r=>setSigned(r.ok)).catch(()=>{});
  },[compact,locale]);
  return signed?<form method="post" action={`/api/billing/${locale}/logout`}>
    <button aria-label={t.logout} className={button}><LogOut size={16}/><span className="hidden sm:inline">{t.logout}</span></button>
  </form>:<a className={button} href={`/${locale}/sign-in/`}><LogIn size={16}/>{t.login}</a>;
}

export function AccountScreen({locale}:{locale:Locale;mode:"sign-in"|"sign-up"}){
  const t=copy[locale];
  const [token,setToken]=useState("");
  const [state,setState]=useState("help");
  useEffect(()=>{
    const frame=requestAnimationFrame(()=>{
      const value=new URLSearchParams(location.hash.slice(1)).get("token");
      if(value){
        setToken(value);
        history.replaceState(null,"",location.pathname);
      }else setState(new URLSearchParams(location.search).get("state")??"help");
    });
    return ()=>cancelAnimationFrame(frame);
  },[]);
  const notice=state==="sent"||state==="expired"||state==="pending"||state==="error"||state==="loading"?state:"help";
  return <main className="account-screen flex min-h-dvh flex-col items-center justify-center gap-6 bg-[#f4f7f6] px-4">
    <a href={`/${locale}/`} className="flex items-center gap-3 text-2xl font-bold tracking-tight">
      <Image src="/icon.svg" alt="" width={48} height={48} unoptimized/>Hectara
    </a>
    <section className="w-full max-w-sm rounded-3xl border border-[#b4c8be] bg-white p-7 shadow-sm">
      <h1 className="text-center text-2xl font-semibold">{t.login}</h1>
      <p role="status" className="my-5 text-center text-sm">{token?t.confirm:t[notice]}</p>
      {token?<form method="post" action={`/api/billing/${locale}/verify`}>
        <input type="hidden" name="token" value={token}/>
        <button className={button+" w-full"}>{t.login}</button>
      </form>:<form onSubmit={async e=>{
        e.preventDefault();
        const data=new FormData(e.currentTarget);
        setState("loading");
        try{
          const result=await fetch("/api/billing/"+locale+"/login",{method:"POST",body:data});
          setState(result.status===202?"sent":"error");
        }catch{setState("error");}
      }}>
        <label className="text-sm font-medium">{t.email}
          <input type="email" required autoComplete="email" name="email" maxLength={254} className="mb-4 mt-2 block min-h-12 w-full rounded-xl border border-[#637d75] px-3 text-base"/>
        </label>
        <button disabled={state==="loading"} className={button+" w-full"}>{t.send}</button>
        <a href={`/${locale}/#plans`} className="mt-5 block text-center text-sm underline">{t.plans}</a>
      </form>}
    </section>
    <a className="py-3 font-medium" href={`/${locale}/`}>← {t.back}</a>
  </main>;
}

export function MapAccess({locale,children}:{locale:Locale;children:React.ReactNode}){
  const [state,setState]=useState<"loading"|"error"|"paid">("loading");
  useEffect(()=>{
    let active=true;
    async function check(){
      try{
        const response=await fetch("/api/billing/"+locale+"/status",{cache:"no-store"});
        if(!active) return;
        const base=new URL("/"+locale+"/",location.origin);
        if(response.status===401) return location.replace(new URL("sign-in/",base));
        if(!response.ok) throw new Error();
        const result=await response.json();
        if(!active) return;
        if(result.paid!==true) return location.replace(new URL("?billing=required#plans",base));
        try{
          const previous=sessionStorage.getItem("hectara.owner");
          if(previous && previous!==result.account){
            for(const item of ["view","measurement","marker","circle","tool","jobInputs"]) sessionStorage.removeItem("hectara."+item);
          }
          sessionStorage.setItem("hectara.owner",result.account);
        }catch{/* Browser storage is optional. */}
        setState("paid");
      }catch{if(active)setState("error");}
    }
    void check();
    const timer=setInterval(check,300000);
    window.addEventListener("pageshow",check);
    return ()=>{active=false;clearInterval(timer);window.removeEventListener("pageshow",check);};
  },[locale]);
  if(state==="paid") return children;
  return <main className="grid min-h-dvh place-items-center">
    {state==="error"?<a className="underline" href={`/${locale}/`}>{copy[locale].error} {messages[locale].appButton}</a>:<p>{copy[locale].loading}</p>}
  </main>;
}
