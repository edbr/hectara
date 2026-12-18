import { distance } from "@turf/distance";
import type { Vertex } from "./model";

// Keep the live selection and the example on the landing page in sync.
export const selection = {
  fill:"#caff56", opacity:0.23, stroke:"#d2ff55", handle:"#183d34", rim:"#ffffff",
} as const;

export function outerPerimeter(vertices:Vertex[],pathMeters:number) {
  return vertices.length < 3 ? 0 : pathMeters + distance(
    vertices[0].coordinate,vertices[vertices.length-1].coordinate,{units:"meters"}
  );
}

export function circleStats(meters:number) {
  const radius = 6371008.8;
  const angle = meters/radius;
  return {
    area:4*Math.PI*(radius*Math.sin(angle/2))**2,
    perimeter:2*Math.PI*radius*Math.sin(angle),
  };
}
