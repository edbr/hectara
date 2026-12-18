import { billing } from "./billing";
import { createClerkClient } from "@clerk/backend";

interface Env {
  ASSETS: {fetch(request:Request):Promise<Response>};
  STRIPE_SECRET_KEY?:string;
  CLERK_SECRET_KEY?:string;
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?:string;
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
    const api=path.match(/^\/api\/billing\/(pt-br|en|es)\/(status|weekly|monthly|annual|portal)\/?$/);
    if (path.startsWith("/api/billing/") && !api) return new Response(null,{status:404});
    if (!app && !tile && !api) return env.ASSETS.fetch(request);

    const headers = new Headers({"Cache-Control":"private, no-store"});
    const locale=api?.[1] ?? app?.[1] ?? "pt-br";
    const action=api?.[2] ?? (tile?"tile":"map");
    const post=api && action!=="status";
    const redirect=(target:string)=>{
      headers.set("Location",new URL(target,url).href);
      return new Response(null,{status:post?303:302,headers});
    };
    if (api && request.method!==(post?"POST":"GET")) return new Response(null,{status:405,headers});
    if (post && request.headers.get("Origin")!==url.origin) return new Response(null,{status:403,headers});
    if (!env.CLERK_SECRET_KEY || !env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) {
      return new Response("Map authentication is not configured.",{status:503,headers});
    }
    const clerk = createClerkClient({
      secretKey:env.CLERK_SECRET_KEY,
      publishableKey:env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
    });
    try {
      const auth = await clerk.authenticateRequest(request,{authorizedParties:[url.origin]});
      auth.headers.forEach((value,name)=>headers.append(name,value));
      if (auth.status==="handshake" && headers.has("location") && !tile && !api) {
        return new Response(null,{status:307,headers});
      }
      const user=auth.isAuthenticated && auth.toAuth()?.userId;
      if (!user) {
        if (tile || action==="status") return new Response(null,{status:401,headers});
        return redirect("/"+locale+"/sign-in/"+(post && action!=="portal"?"?plan="+action:""));
      }
      if (!env.STRIPE_SECRET_KEY) throw new Error("Billing unavailable");
      const result=await billing(clerk,user,env.STRIPE_SECRET_KEY,url.origin,locale,action);
      if (action==="status") return Response.json({paid:result.paid},{headers});
      if (result.url) return redirect(result.url);
      if (post && result.paid) return redirect("/"+locale+"/app/");
      if (!result.paid) {
        if (tile) return new Response(null,{status:403,headers});
        return redirect("/"+locale+"/?billing=required#plans");
      }
      const asset = await env.ASSETS.fetch(request);
      const response = new Response(asset.body,asset);
      response.headers.set("Cache-Control","private, no-store");
      auth.headers.forEach((value,name)=>response.headers.append(name,value));
      return response;
    } catch {
      if (post || app) return redirect("/"+locale+"/?billing=error#plans");
      return new Response("Unable to verify access.",{status:503,headers});
    }
  },
};

export default worker;
