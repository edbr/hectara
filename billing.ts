import Stripe from "stripe";
import {accountId,emailLink,type Env} from "./auth";
import {prices,isCycle,type Cycle} from "./src/config/plans";

const intervals={weekly:"week",monthly:"month",annual:"year"};
type Subscription={
  id:string;customer:string;status:string;current_period_end:number;
  metadata:{cycle:string;app:string};
  latest_invoice:{paid:boolean;amount_paid:number}|null;
  items:{data:{price:{currency:string;unit_amount:number;recurring:{interval:string;interval_count:number}}}[]};
};
type Purchase={customer:string;subscription:string;cycle:Cycle};
type Receipt={
  id:string;mode:string;status:string;payment_status:string;customer:string;subscription:Subscription;
  customer_details:{email:string};metadata:{cycle:Cycle;app:string;locale:string};
};

async function stripe<T>(env:Env,path:string,body?:Record<string,string>,attempt?:string):Promise<T>{
  const response=await fetch("https://api.stripe.com/v1/"+path,{
    method:body?"POST":"GET",body:body?new URLSearchParams(body):undefined,
    headers:{Authorization:"Bearer "+env.STRIPE_SECRET_KEY,"Stripe-Version":"2024-06-20",
      ...(attempt?{"Idempotency-Key":attempt}:{})},
  });
  if(!response.ok) throw new Error("Stripe request failed");
  return response.json() as Promise<T>;
}
function paid(sub:Subscription,p:Purchase){
  const price=sub.items.data[0]?.price;
  return sub.id===p.subscription && sub.customer===p.customer && sub.metadata.app==="hectara-v2" &&
    isCycle(p.cycle) && sub.metadata.cycle===p.cycle && sub.status==="active" &&
    sub.current_period_end*1000>Date.now() && sub.latest_invoice?.paid && sub.latest_invoice.amount_paid>0 &&
    price?.currency==="brl" &&
    // Keep existing weekly subscriptions valid at their original price.
    (price.unit_amount===prices[p.cycle] || (p.cycle==="weekly" && price.unit_amount===2990)) &&
    price.recurring?.interval===intervals[p.cycle] && price.recurring.interval_count===1;
}
export async function checkout(env:Env,locale:string,cycle:Cycle,attempt:string){
  const root=env.APP_ORIGIN;
  const result=await stripe<{url:string}>(env,"checkout/sessions",{
    mode:"subscription",locale:locale==="pt-br"?"pt-BR":locale,
    success_url:root+"/api/billing/"+locale+"/complete?session_id={CHECKOUT_SESSION_ID}",
    cancel_url:root+"/"+locale+"/plans/?plan="+cycle+"&billing=cancel",
    "payment_method_types[0]":"card","metadata[app]":"hectara-v2","metadata[locale]":locale,"metadata[cycle]":cycle,
    "subscription_data[metadata][app]":"hectara-v2","subscription_data[metadata][cycle]":cycle,
    "line_items[0][quantity]":"1","line_items[0][price_data][currency]":"brl",
    "line_items[0][price_data][product_data][name]":"Hectara",
    "line_items[0][price_data][unit_amount]":String(prices[cycle]),
    "line_items[0][price_data][recurring][interval]":intervals[cycle],
  },"hectara-"+cycle+"-"+attempt);
  return result.url;
}

export async function provision(env:Env,id:string){
  if(!/^cs_(test|live)_[a-zA-Z0-9]+$/.test(id)) return false;
  const r=await stripe<Receipt>(env,"checkout/sessions/"+id+"?expand[]=subscription.latest_invoice");
  const email=r.customer_details?.email?.trim().toLowerCase();
  if(r.id!==id || r.mode!=="subscription" || r.status!=="complete" || r.payment_status!=="paid" ||
    r.metadata.app!=="hectara-v2" || !email || !r.subscription ||
    !paid(r.subscription,{customer:r.customer,subscription:r.subscription.id,cycle:r.metadata.cycle})) return false;
  const account=await accountId(env,email);
  const now=Date.now();
  const row=await env.DB.prepare("INSERT INTO purchases VALUES (?,?,?,?,?,?) ON CONFLICT(checkout) DO UPDATE SET sent=excluded.sent WHERE purchases.sent<>1 AND purchases.sent<? RETURNING checkout")
    .bind(id,account,r.customer,r.subscription.id,r.metadata.cycle,now,now-60000).first();
  if (!row) return true;
  try {
    await emailLink(env,email,r.metadata.locale);
  } catch(error) {
    await env.DB.prepare("UPDATE purchases SET sent=0 WHERE checkout=?").bind(id).run();
    throw error;
  }
  await env.DB.prepare("UPDATE purchases SET sent=1 WHERE checkout=?").bind(id).run();
  return true;
}

export async function webhook(env:Env,request:Request){
  if(!env.STRIPE_WEBHOOK_SECRET) return new Response(null,{status:503});
  const sdk=new Stripe(env.STRIPE_SECRET_KEY);
  let event;
  try {
    event=await sdk.webhooks.constructEventAsync(await request.text(),request.headers.get("stripe-signature")??"",
      env.STRIPE_WEBHOOK_SECRET,undefined,Stripe.createSubtleCryptoProvider());
  } catch {return new Response(null,{status:400});}
  if(event.type==="checkout.session.completed" && event.data.object.metadata?.app==="hectara-v2"){
    await provision(env,event.data.object.id);
  }
  return new Response(null,{status:204});
}

const cache=new Map<string,number>();
export async function billing(env:Env,account:string,locale:string,action:string){
  if(action==="tile" && (cache.get(account)??0)>Date.now()) return {paid:true};
  const rows=await env.DB.prepare("SELECT * FROM purchases WHERE account=? ORDER BY rowid DESC").bind(account).all<Purchase>();
  cache.delete(account);
  for(const p of rows.results){
    const sub=await stripe<Subscription>(env,"subscriptions/"+encodeURIComponent(p.subscription)+"?expand[]=latest_invoice");
    const active=!!paid(sub,p);
    if(active){
      if(cache.size>=1000) cache.clear();
      cache.set(account,Math.min(sub.current_period_end*1000,Date.now()+30000));
    }
    if(action==="portal" || (isCycle(action) && !active && ["active","past_due","unpaid","paused"].includes(sub.status))){
      const portal=await stripe<{url:string}>(env,"billing_portal/sessions",{customer:p.customer,return_url:env.APP_ORIGIN+"/"+locale+"/plans/"});
      return {paid:active,url:portal.url};
    }
    if(active) return {paid:true};
  }
  return {paid:false};
}
