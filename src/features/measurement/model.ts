import { netArea } from "./gravel";
import { distance } from "@turf/distance";

export type Coordinate = [longitude: number, latitude: number];
export type Vertex = { id: string; coordinate: Coordinate };
export type Measurement = {
  status: "drawing" | "completed";
  vertices: Vertex[];
};
type Shape = { vertices: Vertex[]; holes: Vertex[][] };
export type State = Measurement & Shape & {
  history: Shape[];
  future: Shape[];
  closed?: boolean;
  beforeDrag?: Vertex[];
};
export const initial: State = { status: "drawing", vertices: [], holes: [], history: [], future: [] };
export type Action =
  | { type: "outline"; shape: Shape }
  | { type: "add"; vertex: Vertex }
  | { type: "move"; id: string; coordinate: Coordinate }
  | { type: "cut"; ring: Vertex[] }
  | { type: "restore"; state: State }
  | { type: "drop" | "cancel" | "undo" | "redo" | "clear" | "finish" | "close" | "edit" };

export function validCoordinate(value: unknown): value is Coordinate {
  return Array.isArray(value) && value.length === 2 &&
    value.every(Number.isFinite) && Math.abs(value[0]) <= 180 && Math.abs(value[1]) <= 90;
}

function same([x, y]: Coordinate, [a, b]: Coordinate) {
  return y === b && (x === a || Math.abs(x - a) === 360 || Math.abs(y) === 90);
}

function validVertices(vertices: unknown): vertices is Vertex[] {
  if (!Array.isArray(vertices)) return false;
  const ids = new Set<string>();
  return vertices.every((v, i) => {
    if (typeof v?.id !== "string" || !v.id || ids.has(v.id) || !validCoordinate(v.coordinate)) return false;
    ids.add(v.id);
    return !i || !same(v.coordinate, vertices[i - 1].coordinate);
  });
}

export function restore(value: unknown): State {
  const saved = value as Partial<State> | null;
  if (!validVertices(saved?.vertices)) return initial;
  function readStack(value:unknown):Shape[] {
    if (!Array.isArray(value)) return [];
    return value.slice(-100).flatMap(item => {
      if (validVertices(item)) return [{vertices:item, holes:[] as Vertex[][]}];
      if (!validVertices(item?.vertices) || !Array.isArray(item.holes) || !item.holes.every(validVertices)) return [];
      return [{vertices:item.vertices, holes:item.holes}];
    });
  }
  const holes = Array.isArray(saved.holes) && saved.holes.every(validVertices) ? saved.holes : [];
  const history = readStack(saved.history);
  const future = readStack(saved.future);
  const status = saved.status === "completed" && saved.vertices.length >= 1 ? "completed" : "drawing";
  return { ...(saved.closed && status==="completed" && saved.vertices.length>=3 ? {closed:true} : {}), vertices: saved.vertices, status, history, future, holes };
}

export function reduce(state: State, action: Action): State {
  const { vertices, history, beforeDrag } = state;
  if (action.type === "restore") return action.state;
  if (action.type === "clear") return initial;
  if (action.type === "edit") return { ...state, status: "drawing", closed:undefined };
  if(action.type==="outline"){
    const {vertices:outer,holes}=action.shape;
    if(!validVertices(outer) || !holes.every(validVertices) || !netArea(outer,holes))return state;
    return {...initial,...action.shape,history:[...history.slice(-99),{vertices,holes:state.holes}]};
  }
  if (state.status === "completed") return state;
  const shape = {vertices, holes:state.holes};
  function commit(next:Shape, prior=shape):State {
    return {...initial,...next, history:[...history.slice(-99),prior]};
  }
  if (action.type === "move") {
    const i = vertices.findIndex(v => v.id === action.id);
    if (i < 0 || !validCoordinate(action.coordinate) ||
        vertices.slice(Math.max(0, i - 1), i + 2).some(v => same(v.coordinate, action.coordinate))) return state;
    const next = vertices.slice();
    next[i] = { ...vertices[i], coordinate: action.coordinate };
    return { ...state, vertices: next, beforeDrag: beforeDrag ?? vertices };
  }
  if (beforeDrag) {
    if (action.type === "cancel") return { ...state, vertices: beforeDrag, beforeDrag:undefined };
    if (action.type !== "drop") return state;
    const changed = vertices.some((v, i) => !same(v.coordinate, beforeDrag[i].coordinate));
    if (state.holes.length && !netArea(vertices,state.holes)) return {...state,vertices:beforeDrag,beforeDrag:undefined};
    return changed ? commit(shape,{...shape,vertices:beforeDrag}) : {...state,beforeDrag:undefined};
  }
  switch (action.type) {
    case "add": {
      const next = [...vertices, action.vertex];
      return validVertices(next) && (!state.holes.length || netArea(next,state.holes)) ? commit({...shape,vertices:next}) : state;
    }
    case "cut": {
      const holes = [...state.holes,action.ring];
      return validVertices(action.ring) && netArea(vertices,holes) ? commit({vertices,holes}) : state;
    }
    case "close":
      return vertices.length >= 3 ? {...state,status:"completed",closed:true} : state;
    case "finish":
      return vertices.length >= 1 ? { ...state, status: "completed" } : state;
    case "undo":
      return history.length ? {...initial,...history[history.length-1],history:history.slice(0,-1),future:[...state.future,shape]} : state;
    case "redo":
      return state.future.length ? {...initial,...state.future[state.future.length-1],history:[...history,shape],future:state.future.slice(0,-1)} : state;
    default:
      return state;
  }
}

export function measure(vertices: Vertex[], closed = false) {
  if (!validVertices(vertices)) throw new RangeError("Invalid vertices");
  const segmentsMeters = vertices.slice(1).map((v, i) =>
    distance(vertices[i].coordinate, v.coordinate, { units: "meters" }));
  if (closed && vertices.length>=3) segmentsMeters.push(distance(vertices[vertices.length-1].coordinate,vertices[0].coordinate,{units:"meters"}));
  return { segmentsMeters, totalMeters: segmentsMeters.reduce((sum, meters) => sum + meters, 0) };
}

// Normalizing the sum of two unit vectors gives the great-circle midpoint.
export function midpoint(a: Coordinate, b: Coordinate): Coordinate | null {
  const rad = Math.PI / 180;
  const vector = ([lon, lat]: Coordinate) => [
    Math.cos(lat * rad) * Math.cos(lon * rad),
    Math.cos(lat * rad) * Math.sin(lon * rad),
    Math.sin(lat * rad),
  ];
  const second = vector(b);
  const [x, y, z] = vector(a).map((n, i) => n + second[i]);
  if (Math.hypot(x, y, z) < 1e-12) return null;
  return [Math.atan2(y, x) / rad, Math.atan2(z, Math.hypot(x, y)) / rad];
}
