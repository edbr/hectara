import {afterEach,expect,it,vi} from "vitest";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import Stripe from "stripe";
import worker from "../worker";
import type {DB,Env} from "../auth";

afterEach(()=>vi.unstubAllGlobals());
const origin="https://example.org";
const sub={id:"sub_test",customer:"cus_test",metadata:{app:"hectara-v2",cycle:"weekly"},status:"active",
  current_period_end:Date.now()/1000+3600,latest_invoice:{paid:true,amount_paid:3990},
  items:{data:[{price:{currency:"brl",unit_amount:3990,recurring:{interval:"week",interval_count:1}}}]}};
const receipt={id:"cs_test_paid",customer:"cus_test",customer_details:{email:"buyer@example.org"},mode:"subscription",
  status:"complete",payment_status:"paid",subscription:sub,metadata:{...sub.metadata,locale:"en"}};
const finish="/api/billing/en/complete?session_id=cs_test_paid";

function fixture(){
  const sql=new DatabaseSync(":memory:");
  sql.exec(readFileSync("migrations/0001_accounts.sql","utf8"));
  const DB:DB={prepare(query){const stmt=sql.prepare(query);return {bind(...args){return {
    async first<T>(){return (stmt.get(...args)??null) as T|null;},
    async all<T>(){return {results:stmt.all(...args) as T[]};},
    async run(){return stmt.run(...args);}
  }}}}};
  const asset=vi.fn(async()=>new Response("asset"));
  const env:Env={DB,ASSETS:{fetch:asset},STRIPE_SECRET_KEY:"sk_test_fake",APP_ORIGIN:origin,
    STRIPE_WEBHOOK_SECRET:"test",RESEND_API_KEY:"test",EMAIL_FROM:"login@example.org"};
  const api=vi.fn<(url:string,init:RequestInit)=>Promise<Response>>();
  vi.stubGlobal("fetch",api);
  function reply(...items:unknown[]){
    items.forEach(item=>api.mockResolvedValueOnce(Response.json(item)));
  }
  function request(path:string,body?:Record<string,string>,cookie="",source=origin){
    return worker.fetch(new Request(origin+path,{method:body?"POST":"GET",headers:{Origin:source,Cookie:cookie},
      body:body?new URLSearchParams(body):undefined}),env);
  }
  function link(index=1){
    const mail=JSON.parse(String(api.mock.calls[index][1].body));
    return mail.text.split("#token=")[1].split("\n")[0] as string;
  }
  async function login(){
    reply(receipt,{});
    await request(finish);
    const result=await request("/api/billing/en/verify",{token:link()});
    return result.headers.get("set-cookie")!.split(";")[0];
  }
  return {env,sql,asset,request,api,reply,login,link};
}

it("keeps landing and login pages public but protects map, route data and tiles",async()=>{
  const {request,asset}=fixture();
  for(const path of ["/","/en/","/es/sign-up/","/pt-br/sign-in/"]) expect((await request(path)).status).toBe(200);
  for(const path of ["/en/app","/en/app/index.txt","/en//%61pp/"]) expect((await request(path)).headers.get("location")).toBe(origin+"/en/sign-in/");
  expect((await request("/tiles/a.pmtiles")).status).toBe(401);
  expect(asset).toHaveBeenCalledTimes(4);
});
it.each([["weekly","week","3990"],["monthly","month","6990"],["annual","year","59990"]])("starts %s before login using trusted BRL prices",async(cycle,period,price)=>{
  const {reply,request,api}=fixture();
  reply({url:"https://checkout.stripe.com/test"});
  const result=await request("/api/billing/pt-br/"+cycle,{amount:"1",customer:"cus_fake"});
  expect(result.status).toBe(303);
  expect(result.headers.get("location")).toBe("https://checkout.stripe.com/test");
  const params=api.mock.calls[0][1].body as URLSearchParams;
  expect(params.has("customer")).toBe(false);
  expect(params.get("line_items[0][price_data][unit_amount]")).toBe(price);
  expect(params.get("line_items[0][price_data][recurring][interval]")).toBe(period);
  expect(params.get("success_url")).toContain("{CHECKOUT_SESSION_ID}");
});
it("rejects cross-site checkout, unconfigured email and unknown cycles",async()=>{
  const {request,env,api}=fixture();
  expect((await request("/api/billing/en/weekly",{},"","https://invalid.example")).status).toBe(403);
  expect((await request("/api/billing/en/cheap",{})).status).toBe(404);
  env.RESEND_API_KEY="";
  expect((await request("/api/billing/en/annual",{})).headers.get("location")).toContain("billing=error");
  expect(api).not.toHaveBeenCalled();
});
it.each([{status:"past_due"},{status:"canceled"},{current_period_end:1},{customer:"wrong"},
  {latest_invoice:{paid:false,amount_paid:0}},{items:{data:[]}}])("rejects invalid subscription %j",async override=>{
  const {request,reply,api}=fixture();
  reply({...receipt,subscription:{...sub,...override}});
  expect((await request(finish)).headers.get("location")).toContain("state=pending");
  expect(api).toHaveBeenCalledTimes(1);
});
it("only unlocks after one-time verification and denies access after logout",async()=>{
  const {request,reply,link,login}=fixture();
  const cookie=await login();
  expect((await request("/api/billing/en/verify",{token:link()})).headers.has("set-cookie")).toBe(false);
  reply(sub);
  const res=await request("/en/app/",undefined,cookie);
  expect(await res.text()).toBe("asset");
  expect(res.headers.get("cache-control")).toContain("no-store");
  await request("/api/billing/en/logout",{},cookie);
  expect((await request("/tiles/a",undefined,cookie)).status).toBe(401);
});
it("checks renewal and redirects current subscribers without a duplicate checkout",async()=>{
  const {request,reply,login}=fixture();
  const cookie=await login();
  reply(sub,{...sub,status:"canceled"});
  expect((await request("/api/billing/en/monthly",{},cookie)).headers.get("location")).toBe(origin+"/en/app/");
  expect((await request("/en/app/",undefined,cookie)).headers.get("location")).toContain("billing=required");
});
it("opens the portal only for the authenticated customer",async()=>{
  const {request,reply,login,api}=fixture();
  const cookie=await login();
  reply(sub,{url:"https://billing.stripe.com/test"});
  expect((await request("/api/billing/en/portal",{},cookie)).headers.get("location")).toContain("billing.stripe.com");
  expect((api.mock.calls.at(-1)![1].body as URLSearchParams).get("customer")).toBe("cus_test");
});
it("rejects unsigned webhooks and sends one email across webhook and return",async()=>{
  const {request,env,reply,api}=fixture();
  const payload=JSON.stringify({type:"checkout.session.completed",data:{object:receipt}});
  const sig=new Stripe("sk_test_fake").webhooks.generateTestHeaderString({payload,secret:"test"});
  const hook=(signature:string)=>worker.fetch(new Request(origin+"/api/stripe/webhook",{method:"POST",headers:{"stripe-signature":signature},body:payload}),env);
  expect((await hook("invalid")).status).toBe(400);
  reply(receipt,{},receipt);
  expect((await hook(sig)).status).toBe(204);
  expect((await request(finish)).headers.has("set-cookie")).toBe(false);
  expect(api.mock.calls.filter(([url])=>url.includes("resend.com"))).toHaveLength(1);
});
it("resends to returning customers, hides unknown addresses and rejects expired links",async()=>{
  const {request,reply,link,sql,api}=fixture();
  reply(receipt,{},{});
  await request(finish);
  for(const email of ["nobody@example.org","Buyer@example.org"])expect((await request("/api/billing/en/login",{email})).status).toBe(202);
  expect(api).toHaveBeenCalledTimes(3);
  sql.exec("UPDATE credentials SET expires=0");
  expect((await request("/api/billing/en/verify",{token:link(2)})).headers.has("set-cookie")).toBe(false);
});

it("keeps paid weekly subscribers at the previous R$ 29,90 rate authorized",async()=>{
  const {request,reply,login}=fixture();
  const cookie=await login();
  const price=sub.items.data[0].price;
  reply({...sub,latest_invoice:{paid:true,amount_paid:2990},items:{data:[{price:{...price,unit_amount:2990}}]}});
  expect((await request("/en/app/",undefined,cookie)).status).toBe(200);
});

it("requires email verification for owner access and revokes it when the secret changes",async()=>{
  const {env,request,reply,link,api}=fixture();
  env.OWNER_EMAIL="Owner@example.org";
  const address="owner@example.org";
  reply({});
  await request("/api/billing/en/login",{email:"owner+other@example.org"});
  expect(api).not.toHaveBeenCalled();
  await request("/api/billing/en/login",{email:address});
  expect((await request("/tiles/a")).status).toBe(401);
  const result=await request("/api/billing/en/verify",{token:link(0)});
  const cookie=result.headers.get("set-cookie")!.split(";")[0];
  const status=await request("/api/billing/en/status",undefined,cookie);
  expect(await status.json()).toMatchObject({owner:true,paid:false,canManage:false});
  for(const path of ["/pt-br/app/","/tiles/a"]){
    expect((await request(path,undefined,cookie)).status).toBe(200);
  }
  expect((await request("/api/billing/en/weekly",{},cookie)).headers.get("location")).toBe(origin+"/en/app/");
  expect(api).toHaveBeenCalledTimes(1);
  delete env.OWNER_EMAIL;
  expect((await request("/tiles/a",undefined,cookie)).status).toBe(403);
  expect((await request("/en/app/",undefined,cookie)).headers.get("location")).toContain("billing=required");
});

it("invalidates undelivered links and logs only the Resend status and error code",async()=>{
  const {env,request,api,sql}=fixture();
  env.OWNER_EMAIL="owner@example.org";
  const log=vi.spyOn(console,"error").mockImplementation(()=>{});
  try{
    api.mockResolvedValueOnce(Response.json({name:"validation_error",message:"Private delivery details"},{status:403}));
    expect((await request("/api/billing/en/login",{email:env.OWNER_EMAIL})).status).toBe(503);
    expect(log).toHaveBeenCalledWith("Resend rejected sign-in email",403,"validation_error");
    expect(sql.prepare("SELECT count(*) AS total FROM credentials").get()?.total).toBe(0);
  } finally {log.mockRestore();}
});

it("isolates the opt-in loopback owner shortcut from production and billing",async()=>{
  const {env,api,request}=fixture();
  const base="http://localhost:3001";
  const path="/api/billing/en/local-owner";
  const local=(url:string,method="GET",cookie="",source=base)=>worker.fetch(new Request(base+url,{
    method,headers:{Origin:source,Cookie:cookie}
  }),env);
  env.OWNER_EMAIL="owner@example.org";
  expect((await local(path,"POST")).status).toBe(404);
  env.LOCAL_OWNER_LOGIN="1";
  expect((await request(path,{})).status).toBe(404);
  expect((await local(path,"POST","",origin)).status).toBe(403);
  expect((await local(path)).status).toBe(204);
  const login=await local(path,"POST");
  expect(login.status).toBe(303);
  const cookie=login.headers.get("set-cookie")!.split(";")[0];
  expect(await (await local("/en/app/","GET",cookie)).text()).toBe("asset");
  expect(await (await local("/api/billing/en/status","GET",cookie)).json()).toMatchObject({owner:true,paid:false});
  expect((await request("/api/billing/en/status",undefined,cookie)).status).toBe(401);
  expect((await local("/api/billing/en/portal","POST",cookie)).headers.get("location")).toContain("sign-in");
  delete env.LOCAL_OWNER_LOGIN;
  expect((await local("/api/billing/en/status","GET",cookie)).status).toBe(401);
  env.LOCAL_OWNER_LOGIN="1";
  await local("/api/billing/en/logout","POST",cookie);
  expect((await local("/api/billing/en/status","GET",cookie)).status).toBe(401);
  expect(api).not.toHaveBeenCalled();
});

it("stores valid outlines per account and limits changes to their owner",async()=>{
  const {env,sql,request}=fixture();
  sql.exec(readFileSync("migrations/0002_saved_areas.sql","utf8"));
  const path="/api/billing/en/areas";
  expect((await request(path)).status).toBe(401);
  env.LOCAL_OWNER_LOGIN="1";
  const base="http://localhost:3001";
  async function access(email:string){
    env.OWNER_EMAIL=email;
    const r=await worker.fetch(new Request(base+"/api/billing/en/local-owner",{method:"POST",headers:{Origin:base}}),env);
    const cookie=r.headers.get("Set-Cookie")!.split(";")[0];
    return (body?:object)=>worker.fetch(new Request(base+path,{method:body?"POST":"GET",
      headers:{Origin:base,Cookie:cookie,"Content-Type":"application/json"},body:body?JSON.stringify(body):undefined}),env);
  }
  const alice=await access("alice@example.org");
  const rings=[[[-47,-16],[-47.001,-16],[-47,-16.001]]];
  expect((await alice({action:"create",name:"A",rings:[]})).status).toBe(400);
  const row=await (await alice({action:"create",name:"A",rings})).json() as {id:string};
  expect(await (await alice()).json()).toMatchObject([{name:"A",rings}]);
  const bob=await access("bob@example.org");
  expect(await (await bob()).json()).toEqual([]);
  expect((await bob({action:"rename",id:row.id,name:"B"})).status).toBe(404);
  expect((await bob({action:"delete",id:row.id})).status).toBe(404);
  env.OWNER_EMAIL="alice@example.org";
  expect((await alice({action:"rename",id:row.id,name:"B"})).status).toBe(200);
  expect((await alice({action:"delete",id:row.id})).status).toBe(200);
  expect(await (await alice()).json()).toEqual([]);
});

it("serves authenticated PMTiles ranges across asset chunks without a content length",async()=>{
  const {env,asset,login}=fixture();
  env.OWNER_EMAIL="buyer@example.org";
  const cookie=await login();
  function read(range:string) {
    asset.mockResolvedValueOnce(new Response(new ReadableStream({
      start(controller) {
        for (const part of ["abc","def","ghi"]) controller.enqueue(new TextEncoder().encode(part));
        controller.close();
      }
    })));
    return worker.fetch(new Request(origin+"/tiles/states.pmtiles",{headers:{cookie,range}}),env);
  }
  const response=await read("bytes=2-6");
  expect(response.status).toBe(206);
  expect(response.headers.get("content-range")).toBe("bytes 2-6/*");
  expect(response.headers.get("cache-control")).toContain("private");
  expect(await response.text()).toBe("cdefg");
  expect(await (await read("bytes=7-20")).text()).toBe("hi");
  expect((await read("bytes=9-11")).status).toBe(416);
});
