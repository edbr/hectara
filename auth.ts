export interface DB {
  prepare(sql:string):{
    bind(...values:(string|number)[]):{
      first<T>():Promise<T|null>;
      all<T>():Promise<{results:T[]}>;
      run():Promise<unknown>;
    }
  }
}
export interface Env {
  DB:DB;
  APP_ORIGIN:string;
  STRIPE_SECRET_KEY:string;
  STRIPE_WEBHOOK_SECRET?:string;
  OWNER_EMAIL?:string;
  LOCAL_OWNER_LOGIN?:string;
  EMAIL_FROM:string;
  RESEND_API_KEY:string;
  ASSETS:{fetch(request:Request):Promise<Response>};
}
const now=()=>Math.floor(Date.now()/1000);
const random=()=>crypto.randomUUID()+crypto.randomUUID();
export async function digest(value:string){
  const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,"0")).join("");
}
export function accountId(env:Env,email:string){
  return digest(env.APP_ORIGIN+":"+(env.STRIPE_SECRET_KEY.includes("_live_")?"live":"test")+":"+email.trim().toLowerCase());
}
export async function isOwner(env:Env,account:string){
  const email=env.OWNER_EMAIL?.trim();
  return !!email && account===await accountId(env,email);
}
export async function allowed(db:DB,scope:string,limit:number){
  const time=now();
  const bucket=await digest(scope+":"+Math.floor(time/600));
  const result=await db.prepare("INSERT INTO requests VALUES (?,1,?) ON CONFLICT(bucket) DO UPDATE SET count=count+1 RETURNING count").bind(bucket,time+600).first<{count:number}>();
  if (Math.random()<0.03) {
    await db.prepare("DELETE FROM requests WHERE expires<=?").bind(time).run();
    await db.prepare("DELETE FROM credentials WHERE expires<=?").bind(time).run();
  }
  return !!result && result.count<=limit;
}
async function issue(db:DB,account:string,kind:string,seconds:number){
  const token=random();
  await db.prepare("INSERT INTO credentials VALUES (?,?,?,?)").bind(await digest(token),account,kind,now()+seconds).run();
  return token;
}
const mail={
  "pt-br":["Entrar no Hectara","Use este link em até 15 minutos. Se você não solicitou o acesso, ignore esta mensagem."],
  en:["Sign in to Hectara","Use this link within 15 minutes. If you didn’t request it, ignore this email."],
  es:["Entrar en Hectara","Usa este enlace en 15 minutos. Si no solicitaste el acceso, ignora este correo."],
};
export async function emailLink(env:Env,email:string,locale:string){
  const account=await accountId(env,email);
  const token=await issue(env.DB,account,"link",900);
  const link=env.APP_ORIGIN+"/"+locale+"/sign-in/#token="+token;
  const [subject,help]=mail[locale as keyof typeof mail]??mail.en;
  try {
    const response=await fetch("https://api.resend.com/emails",{
      method:"POST",headers:{Authorization:"Bearer "+env.RESEND_API_KEY,"Content-Type":"application/json"},
      body:JSON.stringify({from:env.EMAIL_FROM,to:[email],subject,text:subject+"\n\n"+link+"\n\n"+help}),
    });
    if(response.ok) return;
    const error=await response.json().catch(()=>null) as {name?:string}|null;
    const code=error?.name && /^[a-z_]{1,64}$/.test(error.name)?error.name:"unknown";
    console.error("Resend rejected sign-in email",response.status,code);
  } catch {
    console.error("Resend sign-in request failed");
  }
  await env.DB.prepare("DELETE FROM credentials WHERE digest=? AND kind='link'").bind(await digest(token)).run();
  throw new Error("Email delivery failed");
}
const cookie="__Host-hectara";
const lifetime=30*86400;
export async function authenticate(db:DB,token:string){
  if (!/^[a-f0-9-]{72}$/.test(token)) return null;
  const row=await db.prepare("DELETE FROM credentials WHERE digest=? AND kind='link' AND expires>? RETURNING account")
    .bind(await digest(token),now()).first<{account:string}>();
  if (!row) return null;
  return cookie+"="+await issue(db,row.account,"session",lifetime)+"; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age="+lifetime;
}
export async function localSession(db:DB,account:string){
  const seconds=8*3600;
  return cookie+"="+await issue(db,account,"development",seconds)+"; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age="+seconds;
}
export async function session(request:Request,db:DB,logout=false,localAccount?:string){
  const token=request.headers.get("Cookie")?.match(/(?:^|;\s*)__Host-hectara=([a-f0-9-]{72})(?:;|$)/)?.[1];
  if (!token) return null;
  const key=await digest(token);
  if(logout){
    await db.prepare("DELETE FROM credentials WHERE digest=? AND kind IN ('session','development')").bind(key).run();
    return null;
  }
  if(localAccount){
    const dev=await db.prepare("SELECT account FROM credentials WHERE digest=? AND kind='development' AND account=? AND expires>?")
      .bind(key,localAccount,now()).first<{account:string}>();
    if(dev) return {...dev,development:true};
  }
  return db.prepare("SELECT account FROM credentials WHERE digest=? AND kind='session' AND expires>?").bind(key,now()).first<{account:string}>();
}
export const clearCookie=cookie+"=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0";
