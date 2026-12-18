import type { Map as MapLibreMap } from "maplibre-gl";
import type { Action, Measurement } from "./model";

export function bindDrawing(map: MapLibreMap, current: () => Measurement | null, dispatch: (a: Action) => void) {
  const canvas = map.getCanvas();
  const controller = new AbortController();
  const options = { signal: controller.signal };
  let gesture: { pointer: number; x: number; y: number; vertex?: string; moved: boolean } | undefined;
  let lastTap: { x: number; y: number; time: number } | undefined;
  const pointers = new Set<number>();
  function point(e: PointerEvent): [number, number] {
    const rect = canvas.getBoundingClientRect();
    return [e.clientX - rect.left, e.clientY - rect.top];
  }
  function cancel() {
    if (gesture?.vertex) {
      map.dragPan.enable();
      dispatch({ type: "cancel" });
    }
    gesture = undefined;
  }
  canvas.addEventListener("pointerdown", e => {
    pointers.add(e.pointerId);
    if (pointers.size > 1 || !e.isPrimary) return cancel();
    const state = current();
    if (e.button !== 0 || state?.status !== "drawing" || e.ctrlKey || e.shiftKey) return;
    const [x, y] = point(e);
    let radius = e.pointerType === "touch" ? 22 : 14;
    let vertex: string | undefined;
    for (const v of state.vertices) {
      const [lng, lat] = v.coordinate;
      const near = lng + 360 * Math.round((map.getCenter().lng - lng) / 360);
      const projected = map.project([near, lat]);
      const d = Math.hypot(x - projected.x, y - projected.y);
      if (d <= radius) {
        vertex = v.id;
        radius = d;
      }
    }
    gesture = { pointer: e.pointerId, x, y, vertex, moved: false };
    if (vertex) map.dragPan.disable();
    canvas.setPointerCapture(e.pointerId);
  }, options);
  canvas.addEventListener("pointermove", e => {
    if (!gesture || gesture.pointer !== e.pointerId) return;
    const [x, y] = point(e);
    if (Math.hypot(x - gesture.x, y - gesture.y) > (e.pointerType === "touch" ? 6 : 3)) gesture.moved = true;
    if (gesture.vertex && gesture.moved) {
      dispatch({ type: "move", id: gesture.vertex, coordinate: map.unproject([x, y]).wrap().toArray() });
    }
  }, options);
  canvas.addEventListener("pointerup", e => {
    pointers.delete(e.pointerId);
    if (!gesture || gesture.pointer !== e.pointerId) return;
    const { vertex, moved, x, y } = gesture;
    gesture = undefined;
    const end = point(e);
    if (vertex) {
      map.dragPan.enable();
      const state = current();
      const tapped = !moved && Math.hypot(end[0]-x,end[1]-y) <= 6;
      if (tapped && state?.status === "drawing" && state.vertices.length >= 3 && vertex === state.vertices[0].id) {
        dispatch({ type: "close" });
      } else {
        dispatch({ type: "drop" });
      }
      return;
    }
    if (moved || Math.hypot(end[0] - x, end[1] - y) > 6 || current()?.status !== "drawing") return;
    if (lastTap && e.timeStamp - lastTap.time < 350 &&
        Math.hypot(end[0] - lastTap.x, end[1] - lastTap.y) < 14) return;
    lastTap = { x: end[0], y: end[1], time: e.timeStamp };
    dispatch({ type: "add", vertex: { id: crypto.randomUUID(), coordinate: map.unproject(end).wrap().toArray() } });
  }, options);
  canvas.addEventListener("pointercancel", e => {
    pointers.delete(e.pointerId);
    cancel();
  }, options);
  window.addEventListener("blur", () => { pointers.clear(); cancel(); }, options);
  return () => controller.abort();
}
