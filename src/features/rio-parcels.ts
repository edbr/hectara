import distance from "@turf/distance";
import type { GeoJSONSource, Map as MapLibreMap } from "maplibre-gl";

const cadParcel = "https://pgeo3.rio.rj.gov.br/arcgis/rest/services/CadParcel/";
export const rioLayer = cadParcel + "IMOVEIS_TERRITORIAIS/MapServer/0";
export const rioPoints = cadParcel + "GeoPAL/MapServer/0";
const source = "boundary-rio";
const empty: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

export type ParcelStatus = "outside" | "closer" | "fetching" | "noLots" | "lotsFailed" |
  "lotsReady" | "numbersOnly" | "partialResponse" | "zoomNumbers";

export function parcelRequest([west,south,east,north]: number[], zoom: number, points = false) {
  if (east < -43.81 || west > -43.09 || north < -23.09 || south > -22.72) return "outside";
  if (zoom < (points ? 16 : 14)) return "closer";
  const params = new URLSearchParams({
    where: points ? "lote IS NOT NULL" : "tipo_do_lote IN ('LOTE','L','FAZENDA','TERRENO')",
    geometry: [west,south,east,north].join(","),
    geometryType: "esriGeometryEnvelope",
    spatialRel: "esriSpatialRelIntersects",
    inSR: "4326", outSR: "4326", outFields: points ? "lote,quadra,num_projeto" : "objectid,lote",
    returnGeometry: "true", f: "geojson",
  });
  return (points ? rioPoints : rioLayer) + "/query?" + params;
}

async function read(url:string, signal:AbortSignal, points:boolean) {
  const response = await fetch(url, {signal});
  if (!response.ok) throw new Error("Rio service unavailable");
  const data = await response.json();
  if (data.type !== "FeatureCollection" || !Array.isArray(data.features)) throw new Error("Invalid response");
  const features: GeoJSON.Feature[] = data.features.filter((f: GeoJSON.Feature) => points
    ? f.geometry?.type === "Point" && String(f.properties?.lote ?? "").trim().length > 0
    : f.geometry?.type === "Polygon" || f.geometry?.type === "MultiPolygon");
  return { features, truncated: !!data.exceededTransferLimit || !!data.properties?.exceededTransferLimit };
}

export type NearbyLot = { lot:string; block?:string; plan?:string; meters:number };

export function watchParcels(map: MapLibreMap, report: (status: ParcelStatus, nearby?:NearbyLot) => void, lotLabel:string) {
  map.addSource(source, {
    type: "geojson", data: empty, maxzoom: 20, tolerance: 0,
    attribution: '<a href="' + rioLayer + '" target="_blank" rel="noopener">Prefeitura do Rio · CadParcel</a> / <a href="'+rioPoints+'" target="_blank" rel="noopener">GeoPAL</a>',
  });
  const target = map.getSource<GeoJSONSource>(source)!;
  const ids = ["parcel-fill","parcel-shade","parcel-edge","parcel-dot","parcel-label","parcel-number"];
  map.addLayer({id:ids[0],source,type:"fill", filter:["==","$type","Polygon"],
    paint:{"fill-color":"#caff56","fill-opacity":0.14},
  }, "hectara-outline");
  for (const [i, color] of ["#12372f","#caff56"].entries()) {
    map.addLayer({
      id: ids[i+1], type: "line", source, filter:["==","$type","Polygon"],
      paint: { "line-color": color, "line-width": i ? 2.5 : 5 },
    }, "hectara-outline");
  }
  map.addLayer({id:ids[3],source,type:"circle",minzoom:16,filter:["==","$type","Point"],
    paint:{"circle-color":"#7550b1","circle-radius":4,"circle-stroke-width":2,"circle-stroke-color":"white"},
  },"hectara-outline");
  for (const [i,kind] of (["Polygon","Point"] as const).entries()) {
    map.addLayer({
      id:ids[i+4],source,type:"symbol",minzoom:17,filter:["all",["==","$type",kind],["has","lote"]],
      layout:{
        "text-field":["concat",lotLabel+" ",["to-string",["get","lote"]]],
        "text-size":13,"text-offset":i ? [0,-1.3] : [0,0],
      },
      paint:{"text-color":i ? "#502b83" : "#173b3a","text-halo-color":"#fff","text-halo-width":2},
    },"hectara-outline");
  }

  let pending: AbortController | undefined;
  let timer: number;
  function cancel() {
    clearTimeout(timer);
    pending?.abort();
  }
  function refresh() {
    cancel();
    const bounds = map.getBounds();
    const box = [bounds.getWest(),bounds.getSouth(),bounds.getEast(),bounds.getNorth()];
    const zoom = map.getZoom();
    const url = parcelRequest(box, zoom);
    target.setData(empty);
    if (url === "outside" || url === "closer") return report(url);
    report("fetching");
    const controller = new AbortController();
    pending = controller;
    timer = window.setTimeout(async () => {
      const timeout = window.setTimeout(() => controller.abort("timeout"), 12000);
      const queries = [read(url,controller.signal,false)];
      if (zoom >= 16) queries.push(read(parcelRequest(box,zoom,true),controller.signal,true));
      const results = await Promise.allSettled(queries);
      clearTimeout(timeout);
      if (controller !== pending || (controller.signal.aborted && controller.signal.reason !== "timeout")) return;
      const loaded = results.flatMap(r => r.status === "fulfilled" ? [r.value] : []);
      if (!loaded.length) return report("lotsFailed");
      const features = loaded.flatMap(r => r.features);
      target.setData({type:"FeatureCollection", features});
      let nearby: NearbyLot | undefined;
      if (zoom >= 17) {
        const center = map.getCenter();
        for (const feature of features) {
          if (feature.geometry.type !== "Point") continue;
          const [lng,lat] = feature.geometry.coordinates;
          const meters = distance(center.toArray(), [lng,lat], {units:"meters"});
          if (meters <= 30 && (!nearby || meters < nearby.meters)) {
            const props = feature.properties!;
            nearby = {lot:props.lote, block:props.quadra, plan:props.num_projeto, meters};
          }
        }
      }
      if (loaded.length !== results.length || loaded.some(r => r.truncated)) {
        return report(features.length ? "partialResponse" : "lotsFailed", nearby);
      }
      if (features.some(f => f.geometry.type !== "Point")) return report("lotsReady", nearby);
      report(features.length ? "numbersOnly" : zoom < 16 ? "zoomNumbers" : "noLots", nearby);
    }, 300);
  }
  refresh();
  map.on("moveend",refresh);
  return () => {
    cancel();
    pending = undefined;
    map.off("moveend",refresh);
    if (map.style && map.getSource(source) === target) {
      for (const id of ids) map.removeLayer(id);
      map.removeSource(source);
    }
  };
}
