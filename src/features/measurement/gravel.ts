import type { Coordinate, Vertex } from "./model";

function side([x,y]: Coordinate, [a,b]: Coordinate, [c,d]: Coordinate) {
  return Math.sign((a-x)*(d-y) - (b-y)*(c-x));
}

function intersects(a: Coordinate,b: Coordinate,c: Coordinate,d: Coordinate) {
  for (const i of [0,1]) {
    if (Math.max(a[i],b[i]) < Math.min(c[i],d[i]) ||
        Math.max(c[i],d[i]) < Math.min(a[i],b[i])) return false;
  }
  return side(a,b,c)*side(a,b,d) <= 0 && side(c,d,a)*side(c,d,b) <= 0;
}

// Spherical polygon area in m². Subtract the first latitude term for small lots.
export function selectedArea(vertices: Vertex[]) {
  const ring: Coordinate[] = [];
  for (const {coordinate:[lng,lat]} of vertices) {
    const prev = ring.at(-1)?.[0] ?? lng;
    ring.push([lng + 360*Math.round((prev-lng)/360),lat]);
  }
  if (ring.length && ring[0][0] === ring.at(-1)![0] && ring[0][1] === ring.at(-1)![1]) ring.pop();
  const n = ring.length;
  if (n < 3) return 0;
  const rad = Math.PI/180;
  const base = Math.sin(ring[0][1]*rad);
  let sum = 0;
  for (let i=0; i<n; i++) {
    const a = ring[i], b = ring[(i+1)%n];
    for (let j=i+2; j<n; j++) {
      if (i === 0 && j === n-1) continue;
      if (intersects(a,b,ring[j],ring[(j+1)%n])) return 0;
    }
    sum += (b[0]-a[0])*rad*((Math.sin(a[1]*rad)-base)+(Math.sin(b[1]*rad)-base));
  }
  return Math.abs(sum)*6371008.8**2/2;
}

export function gravelVolume(area: number, depthCm: number, extraPercent: number) {
  const volume = area * (depthCm/100) * (1 + extraPercent/100);
  return area > 0 && depthCm > 0 && extraPercent >= 0 && Number.isFinite(volume) ? volume : null;
}

function inside([x,y]:Coordinate, ring:Vertex[]) {
  let result = false;
  for (let i=0; i<ring.length; i++) {
    const [a,b] = ring[i].coordinate;
    const [c,d] = ring[(i+1)%ring.length].coordinate;
    if ((b>y)!==(d>y) && x < a+(c-a)*(y-b)/(d-b)) result = !result;
  }
  return result;
}

function crosses(left:Vertex[], right:Vertex[]) {
  return left.some((v,i) => right.some((w,j) => intersects(
    v.coordinate,left[(i+1)%left.length].coordinate,w.coordinate,right[(j+1)%right.length].coordinate
  )));
}

export function netArea(outer:Vertex[], holes:Vertex[][]) {
  let area = selectedArea(outer);
  if (!area) return 0;
  for (let i=0; i<holes.length; i++) {
    const hole = holes[i];
    const removed = selectedArea(hole);
    if (!removed || !inside(hole[0].coordinate,outer) || crosses(hole,outer)) return 0;
    for (const other of holes.slice(0,i)) {
      if (inside(hole[0].coordinate,other) || inside(other[0].coordinate,hole) || crosses(hole,other)) return 0;
    }
    area -= removed;
  }
  return Math.max(0,area);
}
