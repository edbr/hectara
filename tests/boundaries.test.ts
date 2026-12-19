import { expect, test } from "vitest";
import { sigefFeatures, sigefRequest } from "../src/features/boundaries/sigef";
import { archiveLayers, archiveURL } from "../src/features/boundaries/tiles";

test("SIGEF only requests nearby geometry, municipality and certification status", () => {
  const box = [-55.8,-12.7,-55.6,-12.5];
  expect(sigefRequest(box,6)).toBe("ruralZoom");
  expect(sigefRequest([3,40,5,41],16)).toBe("outsideBrazil");
  const params = new URL(sigefRequest(box,13)).searchParams;
  expect(params.get("propertyName")).toBe("status,municipio_id,geometry");
  expect(params.get("cql_filter")).toContain("BBOX(geometry,-55.8000000,-12.7000000,-55.6000000,-12.5000000");
  expect(params.get("count")).toBe("500");
});

test("SIGEF discards unrelated statuses, attributes and points", () => {
  const features: GeoJSON.Feature[] = ["REGISTRADA","CERTIFICADA","TITULACAO","CANCELADA"].map(status=>({
    type:"Feature", properties:{status, other:"private"}, geometry:{type:"Polygon",coordinates:[]},
  }));
  features.push({type:"Feature",properties:{status:"REGISTRADA"},geometry:{type:"Point",coordinates:[0,0]}});
  const rows = sigefFeatures({type:"FeatureCollection", features});
  expect(rows.map(f => f.properties)).toEqual([{status:"REGISTRADA"},{status:"CERTIFICADA"}]);
});

test("administrative and parcel tiles use different zoom ranges", () => {
  expect(archiveLayers.states.min).toBe(0);
  expect(archiveLayers.saopaulo.min).toBeGreaterThan(archiveLayers.municipalities.min);
  expect(archiveURL("states","https://example.org")).toBe("https://example.org/tiles/states.pmtiles");
});
