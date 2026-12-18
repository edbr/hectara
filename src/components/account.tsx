"use client";

import { ClerkProvider, SignIn, SignUp, UserButton, useAuth } from "@clerk/react";
import { enUS, esES, ptBR } from "@clerk/localizations";
import { shadcn } from "@clerk/ui/themes";
import { ArrowLeft, LogIn } from "lucide-react";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import {isCycle} from "@/config/plans";
import { messages, type Locale } from "@/i18n/locales";

const key = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
const languages = {
  "pt-br": { localization:{...ptBR, formFieldInputPlaceholder__signUpPassword:"Crie uma senha"}, login:"Entrar", register:"Criar conta", back:"Voltar ao início",
    unavailable:"O acesso à conta ainda não está configurado.", loading:"Carregando…", signed:"Você já está conectado." },
  en: { localization:enUS, login:"Sign in", register:"Sign up", back:"Back to home",
    unavailable:"Account access isn’t configured yet.", loading:"Loading…", signed:"You’re signed in." },
  es: { localization:{...esES, formFieldInputPlaceholder__signUpPassword:"Crea una contraseña"}, login:"Iniciar sesión", register:"Crear cuenta", back:"Volver al inicio",
    unavailable:"El acceso a la cuenta aún no está configurado.", loading:"Cargando…", signed:"Ya iniciaste sesión." },
};

export function AccountProvider({locale,children}:{locale:Locale;children:React.ReactNode}) {
  if (!key) return children;
  return <ClerkProvider publishableKey={key} localization={languages[locale].localization}
    signInUrl={`/${locale}/sign-in/`} signUpUrl={`/${locale}/sign-up/`}
    signInFallbackRedirectUrl={`/${locale}/app/`} signUpFallbackRedirectUrl={`/${locale}/app/`}
    appearance={{
      theme:shadcn,
      // Hectara's Tailwind 3 tokens are HSL channels. Clerk needs complete CSS colors.
      variables:{
        colorBackground:"#ffffff", colorForeground:"#193830", colorInput:"#ffffff",
        colorInputForeground:"#193830", colorPrimary:"#31534b", colorPrimaryForeground:"#ffffff",
        colorNeutral:"#223b34", colorMuted:"#f3f6f5", colorMutedForeground:"#526761",
        colorRing:"#296855", colorDanger:"#b42318", borderRadius:"0.5rem",
        fontFamily:"var(--font-geist-sans), sans-serif",
        fontWeight:{normal:400,medium:500,semibold:600,bold:700},
      },
      options:{socialButtonsVariant:"blockButton"},
      elements:{
        cardBox:{border:"1px solid #d1ddd9",borderRadius:"16px",boxShadow:"0 6px 24px #16382f10"},
        headerTitle:{fontSize:"1.5rem",fontWeight:700},
        formFieldLabel:{fontWeight:600,fontSize:"14px"},
        footerActionLink:{color:"#24594c",fontWeight:600,textDecoration:"underline"},
        footer:{backgroundColor:"#f6f9f8"},
      },
    }} afterSignOutUrl={`/${locale}/`}>
    {children}
  </ClerkProvider>;
}

function Session({children}:{children:React.ReactNode}) {
  const {isSignedIn} = useAuth();
  return isSignedIn ? <UserButton/> : children;
}

export function Account({locale,compact=false}:{locale:Locale;compact?:boolean}) {
  const t = languages[locale];
  const links = <div className="flex items-center justify-center gap-2 text-sm">
    <Link href={`/${locale}/sign-in/`} aria-label={t.login}
      className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl bg-primary px-2 font-medium text-white hover:bg-foreground">
      <LogIn size={17} aria-hidden/><span className={compact ? "hidden min-[380px]:inline" : ""}>{t.login}</span>
    </Link>
    {!compact && <Link href={`/${locale}/sign-up/`} className="inline-flex min-h-11 items-center rounded-lg border border-[#788d86] px-3 font-medium hover:bg-muted">{t.register}</Link>}
  </div>;
  return key ? <Session>{links}</Session> : links;
}

type Screen = {locale:Locale;mode:"sign-in"|"sign-up"};
function Form({locale,mode}:Screen) {
  const {isLoaded,isSignedIn} = useAuth();
  const t = languages[locale];
  if (!isLoaded) return <p role="status">{t.loading}</p>;
  const plan=new URLSearchParams(window.location.search).get("plan");
  const query=isCycle(plan)?"?plan="+plan:"";
  const destination=query?`/${locale}/${query}&billing=review#plans`:`/${locale}/app/`;
  if (isSignedIn) return <div className="flex items-center gap-3"><UserButton/>
    <a className="underline" href={destination}>{messages[locale].appButton}</a>
  </div>;
  return mode==="sign-in" ?
    <SignIn routing="hash" signUpUrl={`/${locale}/sign-up/${query}`} forceRedirectUrl={destination}/> :
    <SignUp routing="hash" signInUrl={`/${locale}/sign-in/${query}`} forceRedirectUrl={destination}/>;
}

export function AccountScreen({locale,mode}:Screen) {
  const t = languages[locale];
  return <main className="account-screen flex min-h-dvh flex-col items-center justify-center gap-5 bg-[#f4f7f6] px-3 py-6">
    <Link href={`/${locale}/`} className="flex items-center gap-3 text-2xl font-bold tracking-tight">
      <Image src="/icon.svg" alt="" width={48} height={48} unoptimized/>Hectara
    </Link>
    {key ? <Form locale={locale} mode={mode}/> :
      <div className="max-w-sm rounded-2xl border bg-background p-6 text-center shadow-sm">
        <h1 className="mb-3 text-xl font-semibold">{mode==="sign-in" ? t.login : t.register}</h1>
        <p>{t.unavailable}</p>
      </div>}
    <Link href={`/${locale}/`} className="inline-flex min-h-11 items-center gap-2 text-sm font-medium hover:underline">
      <ArrowLeft size={16}/>{t.back}
    </Link>
  </main>;
}

type AccessProps = {locale:Locale;children:React.ReactNode};

function SignedInMap({locale,children}:AccessProps) {
  const {isLoaded,isSignedIn,userId} = useAuth();
  const router = useRouter();
  const [error,setError]=useState(false);
  const [owner,setOwner] = useState<string|null>(null);
  useEffect(()=>{
    if (!isLoaded) return;
    if (!isSignedIn) {
      router.replace(`/${locale}/sign-in/`);
      return;
    }
    // Don't restore another account's measurements in a shared browser tab.
    try {
      const previous = sessionStorage.getItem("hectara.owner");
      if (previous && previous!==userId) {
        for (const item of ["view","measurement","marker","circle","tool","jobInputs"]) {
          sessionStorage.removeItem("hectara."+item);
        }
      }
      sessionStorage.setItem("hectara.owner",userId);
    } catch { /* Storage may be unavailable. */ }
    const controller=new AbortController();
    async function check() {
      try {
        const response=await fetch("/api/billing/"+locale+"/status",{cache:"no-store",signal:controller.signal});
        if (response.status===401) return router.replace(`/${locale}/sign-in/`);
        if (!response.ok) throw new Error();
        const result=await response.json();
        if (controller.signal.aborted) return;
        if (result.paid!==true) {
          setOwner(null);
          window.location.replace(new URL(`/${locale}/?billing=required#plans`,location.origin));
          return;
        }
        setError(false);
        setOwner(userId ?? null);
      } catch {
        if (!controller.signal.aborted) {setOwner(null);setError(true);}
      }
    }
    void check();
    const timer=setInterval(check,300000);
    window.addEventListener("pageshow",check);
    return ()=>{controller.abort();clearInterval(timer);window.removeEventListener("pageshow",check);};
  },[isLoaded,isSignedIn,userId,locale,router]);
  if (isLoaded && isSignedIn && owner===userId) return children;
  return <main className="grid min-h-dvh place-items-center">
    {error ? <a href={`/${locale}/?billing=error#plans`} className="underline">{languages[locale].back}</a> :
      <p role="status">{languages[locale].loading}</p>}
  </main>;
}

export function MapAccess({locale,children}:AccessProps) {
  return key ? <SignedInMap locale={locale}>{children}</SignedInMap> :
    <AccountScreen locale={locale} mode="sign-in"/>;
}
