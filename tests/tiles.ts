import type { Route } from "@playwright/test";

export const tiles = "https://tile.openstreetmap.org/**";
export function localTile(route: Route) {
  return route.fulfill({
    contentType: "image/png",
    headers: { "access-control-allow-origin": "*" },
    body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64"),
  });
}

// Exercise configured styles without sending tokens or requests to the provider.
export async function mockStyles(page: import("@playwright/test").Page) {
  await mockAccount(page,true);
  await page.route("**/api/billing/*/status",route=>route.fulfill({json:{paid:true}}));
  await page.route("https://api.maptiler.com/**", route => route.fulfill({
    headers: { "access-control-allow-origin": "*" },
    json: {
      version: 8,
      sources: {
        roads: { type: "geojson", data: { type: "LineString", coordinates: [[-61,-14],[-45,-14]] } },
        osm: {
        type: "raster", tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"], tileSize: 256,
        attribution: "OpenStreetMap contributors",
      } },
      layers: [
        { id: "test", type: "raster", source: "osm" },
        { id: "Road", type: "line", source: "roads", layout: { visibility: "none" },
          paint: { "line-color": "#ff0088", "line-width": 8 } },
      ],
    },
  }));
}

export async function mockAccount(page: import("@playwright/test").Page, signedIn:boolean) {
  await page.route(/clerk.*js/,r=>r.fulfill({contentType:"application/javascript",body:"",headers:{"Access-Control-Allow-Origin":"*"}}));
  await page.addInitScript(active=>{
    const user = active ? {id:"user_test"} : null;
    const session = active ? {id:"sess_test",user,status:"active",lastActiveToken:{jwt:{claims:{sub:user?.id}}}} : null;
    const sessions = session ? [session] : [];
    const client = {sessions,activeSessions:sessions,lastActiveSessionId:session?.id};
    const resources = {client,session,user,organization:null};
    Object.assign(window,{__internal_ClerkUICtor:class {},Clerk:{
      ...resources,__internal_lastEmittedResources:resources,loaded:true,status:"ready",version:"6.0.0",load:async()=>{},
      addListener(fn:(r:typeof resources)=>void){fn(resources);return ()=>{}},
      on(event:string,fn:(s:string)=>void){if(event==="status")setTimeout(()=>fn("ready"),10)},
      off(){},mountUserButton(){},unmountUserButton(){},mountSignIn(){},unmountSignIn(){},__internal_updateProps(){}
    }});
  },signedIn);
}
