import { booleanPointInPolygon } from "@turf/boolean-point-in-polygon";
import { validCoordinate, type Coordinate } from "./model";

type Way = { nodes: number[]; geometry: { lon: number; lat: number }[] };
type Node = { p: Coordinate; links: Set<Node>; ordered: Node[]; visited: Set<Node> };

// Follow the left face of each directed edge. Only shared OSM node IDs
// connect roads. The query boundary is never part of a measured perimeter.
export function roadBlock(ways: Way[], tap: Coordinate, box: number[]) {
  const nodes = new Map<number, Node>();
  const [w, s, e, n] = box;
  for (const way of ways) {
    let last: Node | undefined;
    if (!way.nodes || way.nodes.length !== way.geometry?.length) throw Error("Incomplete geometry");
    for (let i = 0; i < way.nodes.length; i++) {
      const id = way.nodes[i],
        { lon, lat } = way.geometry[i];
      if (!validCoordinate([lon, lat]) || lon <= w || lon >= e || lat <= s || lat >= n) {
        last = undefined;
        continue;
      }
      let node = nodes.get(id);
      if (!node) {
        if (nodes.size >= 60000) throw Error("Dense network");
        node = { p: [lon, lat], links: new Set(), ordered: [], visited: new Set() };
        nodes.set(id, node);
      }
      if (last && last !== node) {
        last.links.add(node);
        node.links.add(last);
      }
      last = node;
    }
  }
  for (const v of nodes.values()) {
    const angle = (a: Node) => Math.atan2(a.p[1] - v.p[1], a.p[0] - v.p[0]);
    v.ordered = [...v.links].sort((a, b) => angle(a) - angle(b));
  }
  let best: Coordinate[] | undefined,
    smallest = Infinity;
  for (const origin of nodes.values())
    for (const first of origin.ordered) {
      if (origin.visited.has(first)) continue;
      let a = origin,
        b = first;
      const stack: Node[] = [];
      const index = new Map<Node, number>();
      // Split a face at repeated vertices to discard dead ends and spurs.
      while (!a.visited.has(b)) {
        a.visited.add(b);
        const i = index.get(a);
        if (i !== undefined) {
          const ring = stack.splice(i);
          for (const v of ring) index.delete(v);
          consider(ring);
        }
        index.set(a, stack.length);
        stack.push(a);
        const around = b.ordered;
        const next = around[(around.indexOf(a) + around.length - 1) % around.length];
        a = b;
        b = next;
      }
      if (a === origin && b === first) consider(stack);
    }
  function consider(loop: Node[]) {
    if (loop.length < 3) return;
    let area = 0;
    const ring = loop.map((v) => v.p);
    ring.push(ring[0]);
    for (let i = 1; i < ring.length; i++)
      area +=
        (ring[i - 1][0] - tap[0]) * (ring[i][1] - tap[1]) - (ring[i][0] - tap[0]) * (ring[i - 1][1] - tap[1]);
    if (
      area > 0 &&
      area < smallest &&
      booleanPointInPolygon(tap, { type: "Polygon", coordinates: [ring] }, { ignoreBoundary: true })
    ) {
      smallest = area;
      best = ring.slice(0, -1);
    }
  }
  return best;
}

export async function traceRoads(tap: Coordinate, zoom: number, signal: AbortSignal) {
  const [lng, lat] = tap;
  const radius = Math.max(0.006, Math.min(0.055, 0.012 * 2 ** (15 - zoom)));
  const dx = radius / Math.cos((lat * Math.PI) / 180);
  const box = [lng - dx, lat - radius, lng + dx, lat + radius];
  const bounds = [box[1], box[0], box[3], box[2]].map((v) => v.toFixed(6)).join(",");
  const highways =
    "motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|track|road";
  const query =
    '[out:json][timeout:15][maxsize:33554432];way["highway"~"^(' +
    highways +
    ')(_link)?$"]["area"!="yes"]["tunnel"!="yes"]["bridge"!="yes"](' +
    bounds +
    ");out body geom 5001;";
  const endpoint = process.env.NEXT_PUBLIC_OVERPASS_URL || "https://overpass-api.de/api/interpreter";
  const response = await fetch(endpoint, {
    method: "POST",
    body: new URLSearchParams({ data: query }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
  });
  if (!response.ok) throw Error("Road network unavailable");
  const data = await response.json();
  if (data.remark || !Array.isArray(data.elements) || data.elements.length > 5000) throw Error("Partial response");
  const ring = roadBlock(data.elements, tap, box);
  return ring ? [ring] : null;
}
