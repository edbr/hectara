import {savedAreas} from "./areas";
import {billing,checkout,provision,webhook} from "./billing";
import {digest,localSession,accountId,allowed,authenticate,clearCookie,emailLink,isOwner,session,type Env} from "./auth";
import {isCycle} from "./src/config/plans";

// Some ASSETS implementations ignore Range. PMTiles requires partial responses.
// Skip chunks incrementally so parallel reads never buffer the entire archive.
async function tileRange(asset: Response, range: string | null) {
  const match = range?.match(/^bytes=(\d+)-(\d+)$/i);
  if (!match || asset.status !== 200 || !asset.body) return asset;
  const start = Number(match[1]);
  const end = Number(match[2]);
  // The Workers binding may omit Content-Length even on a fixed-size asset.
  let size = Number(asset.headers.get("content-length")) || undefined;
  const reader = asset.body.getReader();
  const chunks: Uint8Array[] = [];
  let offset = 0;
  try {
    while (offset <= end && start <= end && (!size || start < size)) {
      const {value, done} = await reader.read();
      if (done) {
        size = offset;
        break;
      }
      const base = offset;
      offset += value.length;
      if (offset > start) chunks.push(value.slice(Math.max(0, start - base), end + 1 - base));
    }
  } finally {
    await reader.cancel();
  }
  if (!chunks.length) {
    return new Response(null, {status:416, headers:size !== undefined ? {"Content-Range":"bytes */" + size} : {}});
  }
  const last = Math.min(end, offset - 1);
  const body = new Uint8Array(last - start + 1);
  let cursor = 0;
  for (const chunk of chunks) {
    body.set(chunk, cursor);
    cursor += chunk.length;
  }
  const headers = new Headers(asset.headers);
  headers.set("Accept-Ranges", "bytes");
  headers.set("Content-Range", `bytes ${start}-${last}/${size ?? "*"}`);
  headers.set("Content-Length", String(body.length));
  return new Response(body, {status:206, headers});
}

const worker = {
  async fetch(request:Request, env:Env):Promise<Response> {
    const url = new URL(request.url);
    let path:string;
    try {
      const decoded = decodeURIComponent(url.pathname);
      if (/[\\%\x00]/.test(decoded) || decoded.split("/").includes("..")) return new Response(null,{status:400});
      path = decoded.replace(/\/+/g,"/").toLowerCase();
    } catch { return new Response(null,{status:400}); }
    const app = path.match(/^\/(pt-br|en|es)\/app(?:\/|\.|$)/);
    const tile = path.startsWith("/tiles/");
    const local=["localhost","127.0.0.1"].includes(url.hostname);
    if(local) env={...env,APP_ORIGIN:url.origin};
    if(path==="/api/stripe/webhook" && request.method==="POST") return webhook(env,request);
    const api=path.match(/^\/api\/billing\/(pt-br|en|es)\/(areas|local-owner|login|verify|logout|complete|status|weekly|monthly|annual|portal)\/?$/);
    if (path.startsWith("/api/billing/") && !api) return new Response(null,{status:404});
    if (!app && !tile && !api) return env.ASSETS.fetch(request);

    const headers = new Headers({"Cache-Control":"private, no-store"});
    const locale=api?.[1] ?? app?.[1] ?? "pt-br";
    const action=api?.[2] ?? (tile?"tile":"map");
    const localOwner=local && env.LOCAL_OWNER_LOGIN==="1" && env.OWNER_EMAIL?.trim();
    if(action==="local-owner"){
      if(!localOwner) return new Response(null,{status:404,headers});
      if(request.method==="GET") return new Response(null,{status:204,headers});
    }
    const areas=action==="areas";
    const post=api && !(areas && request.method==="GET") && !["status","complete"].includes(action);
    const redirect=(target:string)=>{
      headers.set("Location",new URL(target,url).href);
      return new Response(null,{status:post?303:302,headers});
    };
    if (api && request.method!==(post?"POST":"GET")) return new Response(null,{status:405,headers});
    if (post && request.headers.get("Origin")!==url.origin) return new Response(null,{status:403,headers});
    const base="/"+locale+"/";
    const ip=request.headers.get("CF-Connecting-IP")??"local";
    const fail=()=>new Response(null,{status:503,headers});
    try {
      if(action==="logout"){
        await session(request,env.DB,true);
        headers.set("Set-Cookie",clearCookie);
        return redirect(base);
      }
      if(action==="verify"){
        const token=String((await request.formData()).get("token"));
        const cookie=await authenticate(env.DB,token);
        if(!cookie) return redirect(base+"sign-in/?state=expired");
        headers.set("Set-Cookie",cookie);
        return redirect(base+"app/");
      }
      // Separate local identity and credential type, never accepted for billing or production.
      const development=localOwner?await digest("development:"+url.origin+":"+localOwner.toLowerCase()):undefined;
      if(action==="local-owner" && development){
        headers.set("Set-Cookie",await localSession(env.DB,development));
        return redirect(base+"app/");
      }
      if(!env.DB || (!env.STRIPE_SECRET_KEY && !(development && (app || tile || areas || action==="status")))){
        if(app && !request.headers.get("cookie")?.includes("__Host-hectara=")) return redirect(base+"sign-in/");
        throw new Error("Missing runtime configuration");
      }
      if(action==="login"){
        if(!env.RESEND_API_KEY || !env.EMAIL_FROM) return fail();
        const email=String((await request.formData()).get("email")).trim().toLowerCase();
        if(email.length>254 || !/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(email)) return new Response(null,{status:400});
        const account=await accountId(env,email);
        if(await allowed(env.DB,"email:"+ip,15) && await allowed(env.DB,account,3) &&
            (await isOwner(env,account) || await env.DB.prepare("SELECT 1 FROM purchases WHERE account=?").bind(account).first())){
          await emailLink(env,email,locale);
        }
        return new Response(null,{status:202,headers});
      }
      if(action==="complete"){
        headers.set("Referrer-Policy","no-referrer");
        const success=await provision(env,url.searchParams.get("session_id")??"");
        return redirect(base+"sign-in/?state="+(success?"sent":"pending"));
      }
      const current=await session(request,env.DB,false,app || tile || areas || action==="status"?development:undefined);
      if(!current && !isCycle(action)){
        if(tile || areas || action==="status") return new Response(null,{status:401,headers});
        return redirect(base+"sign-in/");
      }
      // The authenticated session determines ownership. Recheck on every request
      // so changing the secret also revokes access for existing sessions.
      const owner=current && ("development" in current || await isOwner(env,current.account));
      if(areas && current){
        if(!owner && !(await billing(env,current.account,locale,"status")).paid)return new Response(null,{headers,status:403});
        return await savedAreas(request,env.DB,current.account,headers);
      }
      if(owner && current){
        if(action==="status"){
          const purchase=await env.DB.prepare("SELECT 1 FROM purchases WHERE account=?").bind(current.account).first();
          return Response.json({owner:true,paid:false,canManage:!!purchase,account:current.account},{headers});
        }
        if(action==="portal"){
          const portal=await billing(env,current.account,locale,action);
          if(portal.url) return redirect(portal.url);
        }
        if(post) return redirect(base+"app/");
      }
      const result=current && !owner?await billing(env,current.account,locale,action):{paid:false};
      if(action==="status") return Response.json({paid:result.paid,account:current?.account},{headers});
      if(result.url) return redirect(result.url);
      if(post && result.paid) return redirect(base+"app/");
      if(isCycle(action)){
        if(!env.RESEND_API_KEY || !env.EMAIL_FROM || !env.STRIPE_WEBHOOK_SECRET || url.origin!==env.APP_ORIGIN)
          throw new Error("Checkout unavailable");
        if(!await allowed(env.DB,"checkout:"+ip,30)) return new Response(null,{status:429});
        const attempt=String((await request.formData()).get("attempt"));
        return redirect(await checkout(env,locale,action,/^[a-f0-9-]{36}$/.test(attempt)?attempt:crypto.randomUUID()));
      }
      if(!owner && !result.paid){
        if(tile) return new Response(null,{status:403,headers});
        return redirect(base+"plans/?billing=required");
      }
      const asset=await env.ASSETS.fetch(request);
      const served=tile && request.method==="GET" ? await tileRange(asset,request.headers.get("range")) : asset;
      const response=new Response(served.body,served);
      response.headers.set("Cache-Control","private, no-store");
      return response;
    } catch {
      if(action==="complete") return redirect(base+"sign-in/?state=pending");
      if(areas || action==="login") return fail();
      if(post || app) return redirect(base+"plans/?billing=error");
      return fail();
    }
  },
};
export default worker;
