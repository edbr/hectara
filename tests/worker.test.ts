import {afterEach,expect,it,vi} from "vitest";
import worker from "../worker";

const verify = vi.hoisted(()=>vi.fn());
const getUser=vi.hoisted(()=>vi.fn());
const update=vi.hoisted(()=>vi.fn());
vi.mock("@clerk/backend",()=>({createClerkClient:()=>({authenticateRequest:verify,users:{getUser,updateUserMetadata:update}})}));
afterEach(()=>{vi.unstubAllGlobals();vi.clearAllMocks()});
function signedIn(user="user_test"){
  verify.mockResolvedValue({headers:new Headers(),isAuthenticated:true,toAuth:()=>({userId:user})});
  getUser.mockResolvedValue({privateMetadata:{hectaraStripe_test:"cus_test"}});
}
function stripe(...responses:unknown[]){
  const api=vi.fn<(url:string,init:RequestInit)=>Promise<Response>>(async ()=>Response.json(responses.shift()));
  vi.stubGlobal("fetch",api);
  return api;
}
const subscription={
  status:"active",metadata:{hectara_user:"user_test",cycle:"weekly"},
  current_period_end:Date.now()/1000+3600,
  latest_invoice:{paid:true,amount_paid:2990},
  items:{data:[{price:{currency:"brl",unit_amount:2990,recurring:{interval:"week",interval_count:1}}}]}
};

function fixture() {
  const fetch = vi.fn(async()=>new Response("asset"));
  const env = {ASSETS:{fetch},STRIPE_SECRET_KEY:"test",CLERK_SECRET_KEY:"test",NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY:"test"};
  return {fetch,env,request:(path:string)=>worker.fetch(new Request("https://example.org"+path),env)};
}

it("keeps the landing and account pages public",async()=>{
  const {request}=fixture();
  for (const path of ["/","/en/","/es/sign-up/","/pt-br/sign-in/"]) expect((await request(path)).status).toBe(200);
});

it("blocks anonymous map documents, route data and tiles",async()=>{
  const {request,fetch}=fixture();
  verify.mockResolvedValue({headers:new Headers(),isAuthenticated:false});
  for (const path of ["/en/app","/en/app/index.txt","/en//%61pp/"]) {
    const response=await request(path);
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("https://example.org/en/sign-in/");
  }
  expect((await request("/tiles/test.pmtiles")).status).toBe(401);
  expect(fetch).not.toHaveBeenCalled();
});

it("serves verified users without shared caching",async()=>{
  signedIn();
  stripe({data:[subscription]});
  const response=await fixture().request("/pt-br/app/");
  expect(await response.text()).toBe("asset");
  expect(response.headers.get("cache-control")).toContain("no-store");
});

it("fails closed when verification is unavailable",async()=>{
  const {request,env,fetch}=fixture();
  verify.mockRejectedValue(new Error("unavailable"));
  expect((await request("/es/app/")).headers.get("Location")).toContain("billing=error");
  env.CLERK_SECRET_KEY="";
  expect((await request("/tiles/test.pmtiles")).status).toBe(503);
  expect(fetch).not.toHaveBeenCalled();
});

it.each([{status:"past_due"},{status:"canceled"},{current_period_end:1},
  {latest_invoice:{paid:false,amount_paid:0}},{metadata:{hectara_user:"someone_else",cycle:"weekly"}},
  {items:{data:[]}}])("denies unpaid or mismatched subscriptions %j",async override=>{
  signedIn();
  const data=[{...subscription,...override}];
  stripe({data},{data},{data});
  const {request,fetch}=fixture();
  expect((await request("/en/app/?success=true")).headers.get("location")).toContain("billing=required");
  expect((await request("/tiles/a.pmtiles")).status).toBe(403);
  expect(await (await request("/api/billing/en/status")).json()).toEqual({paid:false});
  expect(fetch).not.toHaveBeenCalled();
});

function checkout(plan:string,origin="https://example.org") {
  return worker.fetch(new Request("https://example.org/api/billing/pt-br/"+plan,{
    method:"POST",headers:{Origin:origin},body:"amount=1&customer=cus_fake"
  }),fixture().env);
}
it.each([["weekly","week","2990"],["monthly","month","6990"],["annual","year","59990"]])("creates a trusted %s subscription",async (cycle,period,cents)=>{
  signedIn();
  getUser.mockResolvedValue({privateMetadata:{},emailAddresses:[]});
  const api=stripe({id:"cus_real"},{data:[]},{data:[]},{url:"https://checkout.stripe.com/test"});
  const response=await checkout(cycle);
  expect(response.status).toBe(303);
  expect(response.headers.get("location")).toBe("https://checkout.stripe.com/test");
  expect(update).toHaveBeenCalledWith("user_test",{privateMetadata:{hectaraStripe_test:"cus_real"}});
  const params=api.mock.calls[3][1].body as URLSearchParams;
  expect(params.get("customer")).toBe("cus_real");
  expect(params.get("subscription_data[metadata][hectara_user]")).toBe("user_test");
  expect(params.get("line_items[0][price_data][unit_amount]")).toBe(cents);
  expect(params.get("line_items[0][price_data][recurring][interval]")).toBe(period);
});
it("rejects cross-site checkout and unknown cycles, then preserves a guest choice",async()=>{
  expect((await checkout("weekly","https://invalid.example")).status).toBe(403);
  expect((await checkout("cheap")).status).toBe(404);
  verify.mockResolvedValue({headers:new Headers(),isAuthenticated:false});
  expect((await checkout("annual")).headers.get("location")).toContain("/pt-br/sign-in/?plan=annual");
});
it("avoids a second subscription for a paying customer",async()=>{
  signedIn();
  const api=stripe({data:[subscription]});
  expect((await checkout("monthly")).headers.get("location")).toBe("https://example.org/pt-br/app/");
  expect(api).toHaveBeenCalledTimes(1);
});

it("opens the portal only for the signed-in customer",async()=>{
  signedIn();
  const api=stripe({data:[subscription]},{url:"https://billing.stripe.com/session"});
  expect((await checkout("portal")).headers.get("location")).toBe("https://billing.stripe.com/session");
  expect((api.mock.calls[1][1].body as URLSearchParams).get("customer")).toBe("cus_test");
});
it("reuses a pending checkout for the same account and plan",async()=>{
  signedIn();
  const api=stripe({data:[]},{data:[{metadata:subscription.metadata,success_url:"https://example.org/pt-br/app/",url:"https://checkout.stripe.com/pending"}]});
  expect((await checkout("weekly")).headers.get("location")).toBe("https://checkout.stripe.com/pending");
  expect(api).toHaveBeenCalledTimes(2);
});
