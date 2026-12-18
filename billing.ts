import type { createClerkClient } from "@clerk/backend";
import { prices, isCycle, type Cycle } from "./src/config/plans";

const intervals = {weekly:"week",monthly:"month",annual:"year"};
type Clerk = ReturnType<typeof createClerkClient>;
type Subscription = {
  status:string;
  metadata:{hectara_user?:string;cycle?:string};
  latest_invoice:{paid:boolean;amount_paid:number}|null;
  current_period_end:number;
  items:{data:{price:{currency:string;unit_amount:number;recurring:{interval:string;interval_count:number}}}[]};
};

export function paidUntil(sub:Subscription,user:string) {
  const cycle=sub.metadata.cycle;
  const price=sub.items.data[0]?.price;
  if (sub.metadata.hectara_user!==user || !isCycle(cycle) || sub.status!=="active" ||
      !sub.latest_invoice?.paid || !(sub.latest_invoice.amount_paid>0) ||
      price?.currency!=="brl" || price.unit_amount!==prices[cycle] ||
      price.recurring?.interval!==intervals[cycle] || price.recurring.interval_count!==1) return 0;
  return sub.current_period_end*1000;
}

// Reuse a recent positive check for tile bursts only. Never cache an anonymous response.
const tileAccess=new Map<string,number>();
export async function billing(clerk:Clerk,user:string,key:string,origin:string,locale:string,action:string) {
  const mode=key.includes("_live_")?"live":"test";
  const cacheKey=origin+":"+mode+":"+user;
  if (action==="tile" && (tileAccess.get(cacheKey)??0)>Date.now()) return {paid:true};
  async function stripe<T>(path:string,body?:Record<string,string>,idempotency?:string):Promise<T> {
    const response=await fetch("https://api.stripe.com/v1/"+path,{
      method:body?"POST":"GET",
      headers:{Authorization:"Bearer "+key,"Stripe-Version":"2024-06-20",
        ...(idempotency?{"Idempotency-Key":idempotency}:{})},
      body:body?new URLSearchParams(body):undefined,
    });
    if (!response.ok) throw new Error("Stripe request failed");
    return response.json() as Promise<T>;
  }

  const account=await clerk.users.getUser(user);
  const field="hectaraStripe_"+mode;
  let customer=account.privateMetadata[field];
  if (!customer && isCycle(action)) {
    const email=account.emailAddresses.find(e=>e.id===account.primaryEmailAddressId && e.verification?.status==="verified");
    const created=await stripe<{id:string}>("customers",{
      "metadata[hectara_user]":user,...(email?{email:email.emailAddress}:{})
    },"hectara-customer-"+user);
    customer=created.id;
    await clerk.users.updateUserMetadata(user,{privateMetadata:{[field]:customer}});
  }
  if (typeof customer!=="string" || !/^cus_[a-zA-Z0-9]+$/.test(customer)) return {paid:false};
  const base=origin+"/"+locale+"/";
  const subscriptions=await stripe<{data:Subscription[]}>(
    "subscriptions?customer="+customer+"&limit=100&expand[]=data.latest_invoice");
  const own=subscriptions.data.filter(s=>s.metadata.hectara_user===user);
  const until=Math.max(0,...own.map(s=>paidUntil(s,user)));
  const paid=until>Date.now();
  if (paid) {
    if (tileAccess.size>=1000) tileAccess.clear();
    tileAccess.set(cacheKey,Math.min(until,Date.now()+30000));
  } else tileAccess.delete(cacheKey);
  if (action==="portal" || (isCycle(action) && !paid && own.some(s=>["active","past_due","unpaid","trialing","paused"].includes(s.status)))) {
    const portal=await stripe<{url:string}>("billing_portal/sessions",{customer,return_url:base+"#plans"});
    return {paid,url:portal.url};
  }
  if (paid || !isCycle(action)) return {paid};
  const cycle:Cycle=action;
  const open=await stripe<{data:{id:string;url:string;metadata:{cycle:string;hectara_user:string};success_url:string}[]}>(
    "checkout/sessions?customer="+customer+"&status=open");
  const success=base+"app/";
  for (const session of open.data) {
    if (session.metadata.hectara_user!==user) continue;
    if (session.metadata.cycle===cycle && session.success_url===success) return {paid:false,url:session.url};
    await stripe("checkout/sessions/"+session.id+"/expire",{});
  }
  const session=await stripe<{url:string}>("checkout/sessions",{
    customer,mode:"subscription",client_reference_id:user,locale:locale==="pt-br"?"pt-BR":locale,
    success_url:success,cancel_url:base+"?plan="+cycle+"&billing=cancel#plans",
    "payment_method_types[0]":"card",
    "metadata[hectara_user]":user,"metadata[cycle]":cycle,
    "subscription_data[metadata][hectara_user]":user,"subscription_data[metadata][cycle]":cycle,
    "line_items[0][quantity]":"1","line_items[0][price_data][currency]":"brl",
    "line_items[0][price_data][product_data][name]":"Hectara",
    "line_items[0][price_data][unit_amount]":String(prices[cycle]),
    "line_items[0][price_data][recurring][interval]":intervals[cycle],
  },"hectara-checkout-"+customer+"-"+Math.floor(Date.now()/60000)+"-"+open.data.map(s=>s.id).join("-").slice(0,120));
  return {paid:false,url:session.url};
}
