import type { Map as MapLibreMap, GeoJSONSource } from "maplibre-gl";
import { colors } from "./tiles";

export type SigefStatus = "fetching" | "noLots" | "lotsFailed" | "limited" | "sigefReady" | "ruralZoom" | "outsideBrazil";
export const sigefEndpoint = "https://geoportal.incra.gov.br/geoserver/wfs";
const limit = 500;

export function sigefRequest([west,south,east,north]: number[], zoom:number) {
  if (east < -74 || west > -28 || north < -34 || south > 5.5) return "outsideBrazil";
  if (zoom < 12) return "ruralZoom";
  const bounds = [west,south,east,north].map(n => n.toFixed(7)).join(",");
  const params = new URLSearchParams({
    service:"WFS", version:"2.0.0", request:"GetFeature", typeNames:"geonode:sigef_geo",
    outputFormat:"application/json", propertyName:"status,municipio_id,geometry", srsName:"EPSG:4326",
    count:String(limit), cql_filter:"status IN ('CERTIFICADA','REGISTRADA') AND BBOX(geometry," + bounds + ",'EPSG:4674')",
  });
  return sigefEndpoint + "?" + params;
}

export function sigefFeatures(data: GeoJSON.FeatureCollection) {
  if (data.type !== "FeatureCollection" || !Array.isArray(data.features)) throw new Error("Invalid WFS data");
  return data.features.filter(f => (f.geometry?.type === "Polygon" || f.geometry?.type === "MultiPolygon") &&
    ["CERTIFICADA","REGISTRADA"].includes(f.properties?.status)).map(f => ({
      type:"Feature" as const, geometry:f.geometry, properties:{status:f.properties?.status,
        ...(/^\d{7}$/.test(String(f.properties?.municipio_id)) ? {municipio_id:String(f.properties?.municipio_id)} : {})},
    }));
}

export function watchSigef(map: MapLibreMap, report:(status:SigefStatus) => void) {
  const source = "boundary-sigef";
  const empty: GeoJSON.FeatureCollection = { type:"FeatureCollection", features:[] };
  map.addSource(source,{ type:"geojson", data:empty, maxzoom:19, tolerance:0, attribution:"INCRA · SIGEF" });
  const target = map.getSource<GeoJSONSource>(source)!;
  for (const [i,color] of ["#102d42", colors.sigef].entries()) {
    map.addLayer({id:source+i, source, type:"line", minzoom:12,
      paint:{"line-color":color,"line-width":i ? 2 : 4},
    }, "hectara-outline");
  }
  let pending: AbortController | undefined;
  let timer: number;
  function cancel() {
    clearTimeout(timer);
    pending?.abort();
  }
  function refresh() {
    cancel();
    const b = map.getBounds();
    const url = sigefRequest([b.getWest(),b.getSouth(),b.getEast(),b.getNorth()],map.getZoom());
    target.setData(empty);
    if (url === "outsideBrazil" || url === "ruralZoom") return report(url);
    report("fetching");
    const controller = new AbortController();
    pending = controller;
    timer = window.setTimeout(async () => {
      const timeout = window.setTimeout(() => controller.abort("timeout"),18000);
      try {
        const response = await fetch(url,{signal:controller.signal});
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (controller.signal.aborted) return;
        const features = sigefFeatures(data);
        target.setData({type:"FeatureCollection",features});
        report(data.numberMatched > data.features.length || data.features.length >= limit ?
          "limited" : features.length ? "sigefReady" : "noLots");
      } catch {
        if (!controller.signal.aborted || controller.signal.reason === "timeout") report("lotsFailed");
      } finally {
        clearTimeout(timeout);
      }
    },400);
  }
  refresh();
  map.on("moveend",refresh);
  return () => {
    cancel();
    map.off("moveend",refresh);
    if (map.style && map.getSource(source) === target) {
      map.removeLayer(source+0);
      map.removeLayer(source+1);
      map.removeSource(source);
    }
  };
}
