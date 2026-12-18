import type {Map as MapLibreMap} from "maplibre-gl";
import encoded from "./brazil.json";
import type {Coordinate} from "@/features/measurement/model";

// IBGE BR_UF_2024. Index edges by latitude for repeated pan and GPS checks.
type Edge = [number,number,number,number];
const rows = new Map<number,Edge[]>();
const rings = encoded.map(deltas=>{
  const ring:Coordinate[]=[];
  let x=0,y=0;
  for(let i=0;i<deltas.length;i+=2){
    x+=deltas[i];
    y+=deltas[i+1];
    const point:Coordinate=[x/1e5,y/1e5];
    const previous=ring.at(-1);
    if(previous){
      const edge:Edge=[...previous,...point];
      const start=Math.floor(Math.min(previous[1],point[1])*10);
      const end=Math.floor(Math.max(previous[1],point[1])*10);
      for(let row=start;row<=end;row++){
        if(!rows.has(row)) rows.set(row,[]);
        rows.get(row)!.push(edge);
      }
    }
    ring.push(point);
  }
  return ring;
});

export function inBrazil([x,y]:Coordinate){
  let inside=false;
  for(const [a,b,c,d] of rows.get(Math.floor(y*10)) ?? []){
    if((b>y)!==(d>y) && x<a+(c-a)*(y-b)/(d-b)) inside=!inside;
  }
  return inside;
}

// Project an attempted pan beyond the country back onto the nearest border.
export function clampBrazil(point:Coordinate):Coordinate {
  if(inBrazil(point)) return point;
  const [x,y]=point;
  let closest:Coordinate=[-53,-14], best=Infinity;
  for(const ring of rings){
    for(let i=1;i<ring.length;i++){
      const [a,b]=ring[i-1], dx=ring[i][0]-a, dy=ring[i][1]-b;
      const t=Math.min(1,Math.max(0,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy || 1)));
      const lng=a+dx*t, lat=b+dy*t;
      const distance=(lng-x)**2+(lat-y)**2;
      if(distance<best){best=distance;closest=[lng,lat];}
    }
  }
  return closest;
}

export function maskOutsideBrazil(map:MapLibreMap){
  const id="brazil-mask";
  map.addSource(id,{type:"geojson",maxzoom:16,data:{
    type:"Feature",properties:{},geometry:{type:"Polygon",coordinates:[
      [[-180,-85],[-180,85],[180,85],[180,-85],[-180,-85]],...rings,
    ]},
  },attribution:"IBGE 2024"});
  map.addLayer({id,type:"fill",source:id,paint:{"fill-color":"#dce7e8"}});
}
