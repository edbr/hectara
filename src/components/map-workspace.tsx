"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState, useReducer, useMemo } from "react";
import type { Map as MapLibreMap, GeoJSONSource } from "maplibre-gl";
import { Layers, LocateFixed, Minus, Plus } from "lucide-react";
import { slopeTile } from "@/features/boundaries/national";
import { maskedTile } from "@/features/boundaries/detail";
import { ParcelStats } from "./terrain-tools";
import { RuralValue } from "./rural-value";
import { AreaDashboard } from "./area-dashboard";
import { areaShape, validRings } from "@/features/measurement/saved";
import { extent } from "@/features/boundaries/vectors";
import { BoundaryLayers } from "./boundary-layers";
import { buildingSource, installFootprints, hybridLayerIds, roadLayerIds, showRoads } from "@/features/roads";
import { satellite, streetStyle } from "@/config/basemaps";
import { clampBrazil, inBrazil, maskOutsideBrazil } from "@/config/brazil";
import { brazilZoom, country } from "@/config/countries";
import { distance } from "@turf/distance";
import { EditButtons, SmartTools } from "./smart-tools";
import { DrawingTools } from "./drawing-tools";
import { circleStats, outerPerimeter } from "@/features/measurement/selection";
import { netArea } from "@/features/measurement/gravel";
import { isArea, jobs, visibleMeasures, type Tool } from "@/features/measurement/jobs";
import { circleGeometry, geometry, installLayers, sourceId } from "@/features/measurement/layers";
import { bindDrawing } from "@/features/measurement/interactions";
import { initial, measure, reduce, restore, validCoordinate, type Measurement, type Coordinate, type Action } from "@/features/measurement/model";
import { formatDistance, type UnitPreference } from "@/features/measurement/units";
import { MeasurementPanel } from "./measurement-panel";
import { tags, messages, type Locale } from "@/i18n/locales";
import { PlaceSearch } from "./place-search";
import { coordinates, type Place } from "@/features/search/places";
import { MapHelp } from "./map-help";
import { Button } from "./ui/button";

const propertyZoom = 19;
const maxZoom = 23;

export function MapWorkspace({ locale }: { locale: Locale }) {
  const t = messages[locale];
  const container = useRef<HTMLDivElement>(null);
  const [valuation,setValuation]=useState<{shape:ReturnType<typeof areaShape>;code:string}>();
  const [pickSigef,setPickSigef] = useState(false);
  const [editToolbar,setEditToolbar] = useState<HTMLDivElement|null>(null);
  const [toolbar,setToolbar] = useState<HTMLDivElement|null>(null);
  const map = useRef<MapLibreMap | null>(null);
  const pin = useRef<import("maplibre-gl").Marker | null>(null);
  const [initialName,setInitialName] = useState("");
  const overview = useRef<number>(15);
  const [zoom, setZoom] = useState<number>(country.zoom);
  const [roads, setRoads] = useState(false);
  const [hybridUnavailable, setHybridUnavailable] = useState(false);
  const [roadLayers, setRoadLayers] = useState<string[]>([]);
  const directHybrid = useRef(false);
  const roadPreference = useRef(false);
  const [imagery, setImagery] = useState(false);
  const [phase, setPhase] = useState<"loading" | "missing" | "failure" | "ready">("loading");
  const [location, setLocation] = useState<"outsideBrazil" | "denied" | "unavailable" | "locating" | null>(null);
  const [attempt, setAttempt] = useState(0);
  const changeStyle = useRef<(useSatellite: boolean) => void>(() => {});

  const [tool,setTool] = useState<Tool>("distance");
  const [path,changePath] = useReducer(reduce,initial);
  const [markers,changeMarkers] = useReducer(reduce,initial);
  const [circle,changeCircle] = useReducer(reduce,initial);
  const separate = tool==="circle" || tool==="marker";
  const state = tool==="marker" ? markers : tool==="circle" ? circle : path;
  const dispatch = tool==="marker" ? changeMarkers : tool==="circle" ? changeCircle : changePath;
  const polygon = isArea(tool);
  const smart=tool==="roads" || tool==="similar";
  const [unit, setUnit] = useState<UnitPreference>(country.defaultUnit);
  const [storageError, setStorageError] = useState(false);
  const [restored, setRestored] = useState(false);
  const active = useRef<Measurement | null>(null);
  const result = useMemo(() => measure(state.vertices, !polygon && !!state.closed), [state.vertices, state.closed, polygon]);
  const labels = useMemo(() => result.segmentsMeters.map(m => formatDistance(m, tags[locale], unit)), [result, locale, unit]);

  const [draft, draw] = useReducer(reduce,initial);
  const [cutting,setCutting] = useState(false);
  const [walking,setWalking] = useState(false);
  const [accuracy,setAccuracy] = useState<number|null>(null);
  const edit = useRef<(action:Action)=>void>(dispatch);
  const area = useMemo(() => separate ? 0 : netArea(state.vertices,state.holes), [separate,state.vertices,state.holes]);
  const preview = cutting ? netArea(state.vertices,[...state.holes,draft.vertices]) : 0;
  const stats = tool==="circle" ? circleStats(result.totalMeters) :
    polygon && area ? {area:preview || area,perimeter:outerPerimeter(state.vertices,result.totalMeters)} : null;
  const data = useMemo(() => {
    if (tool==="circle") return circleGeometry(state.vertices,result.totalMeters);
    if (tool==="marker") {
      const pins = geometry(state.vertices,[]);
      pins.features = pins.features.filter(feature=>feature.geometry.type==="Point");
      return pins;
    }
    const holes = preview ? [...state.holes,draft.vertices] : state.holes;
    const sides=polygon && !smart && state.vertices.length<80 && area>0 ? measure(state.vertices,true).segmentsMeters.map(m=>formatDistance(m,tags[locale],unit)) : [];
    const collection = geometry(state.vertices,polygon ? sides : labels,polygon && area>0,holes,polygon,!!state.closed && !polygon);
    if(smart || state.vertices.length>100 && polygon) collection.features=collection.features.filter(f=>f.geometry.type!=="Point");
    if (cutting) collection.features.push(...geometry(draft.vertices,[],false,[],true).features);
    return collection;
  },[state.vertices,state.holes,state.closed,labels,polygon,tool,result.totalMeters,area,preview,cutting,draft.vertices,locale,unit,smart]);

  const selection = useMemo(() => {
    if(cutting || walking || state.beforeDrag) return {parcel:null,path:[]};
    const shape=data.features.find(f=>f.geometry.type==="Polygon")?.geometry;
    const points=tool==="marker" ? [] : state.vertices.map(v=>v.coordinate);
    if(state.closed && points.length>=3) points.push(points[0]);
    const parcel:GeoJSON.Polygon|null=shape?.type==="Polygon" ? shape :
      state.closed && points.length>=4 ? {type:"Polygon",coordinates:[points]} : null;
    return {parcel,path:parcel?.coordinates[0] ?? points};
  },[data,state.vertices,state.closed,tool,cutting,walking,state.beforeDrag]);

  function toggleCut() {
    draw({type:"clear"});
    if (!polygon) setTool("gravel");
    setCutting(!cutting);
  }

  useEffect(() => {
    if (!walking) return;
    let stopped = false;
    let last:Coordinate|undefined;
    const stop = () => { stopped = true; setWalking(false); };
    function hide() { if (document.hidden) stop(); }
    document.addEventListener("visibilitychange",hide);
    const gps = navigator.geolocation;
    let watch:number|undefined;
    try {
      watch = gps.watchPosition(({coords}) => {
        if (stopped) return;
        const point:Coordinate = [coords.longitude,coords.latitude];
        setAccuracy(coords.accuracy);
        if (!validCoordinate(point) || !Number.isFinite(coords.accuracy) || coords.accuracy>20) return;
        if (!inBrazil(point)) { setLocation("outsideBrazil"); stop(); return; }
        if (last && distance(last,point,{units:"meters"}) < Math.max(3,coords.accuracy/2)) return;
        last = point;
        changePath({type:"add",vertex:{id:crypto.randomUUID(),coordinate:point}});
        const instance = map.current;
        if (instance) instance.jumpTo({center:point,zoom:Math.max(instance.getZoom(),17)});
      },error => {
        if (stopped) return;
        setLocation(error.code===1 ? "denied":"unavailable");
        stop();
      },{enableHighAccuracy:true,maximumAge:0,timeout:30000});
    } catch {
      queueMicrotask(() => { if (!stopped) { setLocation("unavailable"); stop(); } });
    }
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange",hide);
      if (watch!==undefined) gps.clearWatch(watch);
    };
  },[walking]);
  const latest = useRef(data);

  useEffect(() => {
    function load() {
      try {
        const saved = restore(JSON.parse(sessionStorage.getItem("hectara.measurement") ?? "null"));
        changePath({type:"restore", state:saved});
        changeCircle({type:"restore",state:restore(JSON.parse(sessionStorage.getItem("hectara.circle") ?? "null"))});
        changeMarkers({type:"restore",state:restore(JSON.parse(sessionStorage.getItem("hectara.marker") ?? "null"))});
        const mode = sessionStorage.getItem("hectara.tool") as Tool;
        if ([...jobs,...visibleMeasures].includes(mode)) setTool(mode);
        else if (mode==="roads" || mode==="similar") setTool("area");
        else if (saved.holes.length) setTool("gravel");
      } catch {
        setStorageError(true);
      }
      setRestored(true);
    }
    const frame = requestAnimationFrame(load);
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    active.current = !pickSigef && restored && phase === "ready" && !walking && (!smart || cutting) ? (cutting ? draft : state) : null;
    edit.current = action=>{
      if (action.type==="close") {
        if (separate) return;
        if (cutting) {
          if (preview) {
            dispatch({type:"cut",ring:draft.vertices});
            draw({type:"clear"});
            setCutting(false);
          }
        } else if (!polygon || area) dispatch(action);
        return;
      }
      if (tool==="circle" && action.type==="add" && state.vertices.length>=2) return;
      if ((action.type==="add" && !inBrazil(action.vertex.coordinate)) ||
          (action.type==="move" && !inBrazil(action.coordinate))) return;
      (cutting ? draw : dispatch)(action);
    };
  }, [state,restored,phase,walking,cutting,draft,tool,dispatch,separate,preview,polygon,area,smart,pickSigef]);

  useEffect(() => {
    if (!restored || state.beforeDrag) return;
    try {
      const key = separate ? "hectara."+tool : "hectara.measurement";
      sessionStorage.setItem("hectara.tool",tool);
      if (state.vertices.length || state.future.length) sessionStorage.setItem(key, JSON.stringify(state));
      else sessionStorage.removeItem(key);
    } catch {
      queueMicrotask(() => setStorageError(true));
    }
  }, [state, restored, phase, separate, tool]);

  useEffect(() => {
    latest.current = data;
    const instance = map.current;
    if (instance?.style) instance.getSource<GeoJSONSource>(sourceId)?.setData(data);
  }, [data]);

  useEffect(() => {
    let disposed = false;
    let observer: ResizeObserver | undefined;
    let timeout: number;
    let unbind: (() => void) | undefined;
    const street = streetStyle(window.location.hostname);
    function fail() {
      if (!disposed) setPhase("failure");
    }
    async function initialize() {
      if (!street) return setPhase("missing");
      const [gl, { Protocol }] = await Promise.all([import("maplibre-gl"), import("pmtiles")]);
      if (disposed || !container.current) return;
      gl.addProtocol("landmask",maskedTile);
      gl.addProtocol("slope",slopeTile);
      gl.addProtocol("pmtiles", new Protocol().tile);
      const nationalZoom = brazilZoom(container.current.clientWidth,container.current.clientHeight);
      let view = {};
      let destination:Place|null = null;
      try {
        const incoming = JSON.parse(sessionStorage.getItem("hectara.destination") ?? "null");
        sessionStorage.removeItem("hectara.destination");
        if (validCoordinate(incoming?.center) && inBrazil(incoming.center) && typeof incoming.name==="string" && Number.isFinite(incoming.zoom)) {
          destination = incoming;
        }
        const saved = JSON.parse(sessionStorage.getItem("hectara.view") ?? "null");
        if (validCoordinate(saved?.center) && inBrazil(saved.center) && Number.isFinite(saved.zoom)) {
          view = { center: saved.center, zoom: saved.zoom };
        }
      } catch { /* The default country view is always available. */ }
      const fallback = coordinates(window.location.hash.slice(1));
      if (fallback && fallback!=="invalid") {
        destination = fallback;
        window.history.replaceState(null,"",window.location.pathname);
      }
      let instanceMinZoom = nationalZoom;
      const instance = new gl.Map({
        container: container.current,
        center: [...country.center],
        zoom: nationalZoom,
        ...(destination ? {} : view),
        minZoom: nationalZoom,
        renderWorldCopies:false,
        transformConstrain(center,level) {
          const [lng,lat] = clampBrazil(center.toArray());
          return {center:new gl.LngLat(lng,lat),zoom:Math.min(maxZoom,Math.max(instanceMinZoom,level))};
        },
        maxZoom,
        doubleClickZoom: false,
        dragRotate: false,
        touchPitch: false,
        attributionControl: { compact: false },
        locale: {
          "Map.Title": t.map,
          "AttributionControl.ToggleAttribution": t.attribution,
          "Marker.Title": t.locate,
        },
      });
      map.current = instance;
      const element = document.createElement("div");
      element.className = "search-pin";
      element.setAttribute("aria-hidden", "true");
      pin.current = new gl.Marker({ element, anchor: "bottom" });
      instance.addControl(new gl.ScaleControl({ maxWidth: 80 }), "bottom-left");
      observer = new ResizeObserver(() => {
        const element = instance.getContainer();
        instanceMinZoom = brazilZoom(element.clientWidth,element.clientHeight);
        instance.setMinZoom(instanceMinZoom);
        instance.resize();
      });
      observer.observe(container.current);
      instance.touchZoomRotate.disableRotation();
      unbind = bindDrawing(instance, () => active.current, action => edit.current(action));
      setZoom(instance.getZoom());
      instance.on("zoomend", () => setZoom(instance.getZoom()));
      instance.on("moveend", () => {
        try {
          sessionStorage.setItem("hectara.view", JSON.stringify({
            center: instance.getCenter().wrap().toArray(), zoom: instance.getZoom(),
          }));
        } catch { /* Storage may be unavailable. */ }
      });
      if (destination) {
        setInitialName(destination.name);
        overview.current = nationalZoom;
        pin.current.setLngLat(destination.center).addTo(instance);
        if (destination.bounds) {
          instance.fitBounds(destination.bounds,{padding:60,maxZoom:destination.zoom,animate:false});
        } else {
          instance.jumpTo({center:destination.center,zoom:destination.zoom});
        }
      }
      let satelliteActive = false;
      let streetBuildings:ReturnType<typeof buildingSource>;
      try {
        roadPreference.current = localStorage.getItem("hectara.roads") === "true";
      } catch { /* Keep the in-memory preference. */ }
      instance.on("style.load", () => {
        const style = instance.getStyle();
        const layers = style.layers;
        if (!satelliteActive) streetBuildings = buildingSource(style);
        const outlines = installFootprints(instance, streetBuildings, satelliteActive);
        if (satelliteActive) {
          for (const layer of layers) {
            if (layer.type !== "raster") continue;
            instance.setPaintProperty(layer.id,"raster-resampling","linear");
            if (layer.paint?.["raster-contrast"] == null)
              instance.setPaintProperty(layer.id,"raster-contrast",["interpolate",["linear"],["zoom"],16,0,20,0.11]);
          }
        }
        const supported = satelliteActive && roadLayerIds(layers).length > 0;
        if (satelliteActive) setHybridUnavailable(!supported);
        const ids = supported ? [...hybridLayerIds(layers), ...outlines] : [];
        setRoadLayers(ids);
        const visible = directHybrid.current || roadPreference.current;
        setRoads(visible);
        showRoads(instance, ids, visible);
        installLayers(instance, latest.current);
        maskOutsideBrazil(instance);
      });
      instance.on("error", event => {
        // Optional overlay failures must not disable drawing on the base map.
        if ("sourceId" in event && String(event.sourceId).startsWith("boundary-")) return;
        fail();
      });
      instance.on("idle", () => {
        clearTimeout(timeout);
        setPhase((previous) => previous === "loading" ? "ready" : previous);
      });
      changeStyle.current = (useSatellite) => {
        const style = useSatellite ? satellite : street;
        if (!style) return;
        if (!useSatellite) directHybrid.current = false;
        satelliteActive = useSatellite;
        setImagery(useSatellite);
        setPhase("loading");
        clearTimeout(timeout);
        timeout = window.setTimeout(fail, 20000);
        try {
          instance.setStyle(style, { diff: false });
        } catch { fail(); }
      };
      changeStyle.current(false);
    }
    initialize().catch(fail);
    return () => {
      disposed = true;
      clearTimeout(timeout);
      unbind?.();
      observer?.disconnect();
      pin.current?.remove();
      pin.current = null;
      map.current?.remove();
      map.current = null;
    };
  }, [t, attempt]);

  function selectPlace(place: Place | null) {
    pin.current?.remove();
    const instance = map.current;
    if (!place || !instance) return;
    pin.current?.setLngLat(place.center).addTo(instance);
    if (instance.getZoom() < propertyZoom) overview.current = instance.getZoom();
    if (place.bounds) {
      instance.fitBounds(place.bounds, { padding: 60, maxZoom: place.zoom, duration: 650, linear: true });
    } else {
      instance.easeTo({ center: place.center, zoom: place.zoom, duration: 650 });
    }
  }

  function enableHybrid() {
    directHybrid.current = true;
    changeStyle.current(true);
  }

  function toggleRoads() {
    if (!map.current || !imagery || phase !== "ready") return;
    const visible = !roads;
    showRoads(map.current, roadLayers, visible);
    setRoads(visible);
    directHybrid.current = false;
    roadPreference.current = visible;
    try {
      localStorage.setItem("hectara.roads", String(visible));
    } catch { /* The switch still works when browser storage is blocked. */ }
  }

  function togglePropertyView() {
    const instance = map.current;
    if (!instance) return;
    const current = instance.getZoom();
    if (current < propertyZoom) {
      overview.current = current;
      instance.zoomTo(propertyZoom, { duration: 450 });
    } else {
      instance.zoomTo(overview.current, { duration: 450 });
    }
  }

  function locate() {
    const instance = map.current;
    if (!instance || !navigator.geolocation) return setLocation("unavailable");
    setLocation("locating");
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (instance !== map.current) return;
      if (!inBrazil([coords.longitude,coords.latitude])) return setLocation("outsideBrazil");
      instance.easeTo({ center: [coords.longitude, coords.latitude], zoom: Math.max(instance.getZoom(), propertyZoom) });
      setLocation(null);
    }, (error) => {
      if (instance === map.current) setLocation(error.code === 1 ? "denied" : "unavailable");
    }, { enableHighAccuracy: true, timeout: 15000 });
  }

  const showSummary = phase==="ready" && !!stats && stats.area>0;
  const done = state.status==="completed";
  const busy = walking || cutting || pickSigef;
  const canFinish = polygon ? area>0 : state.vertices.length >= (tool==="marker" ? 1 : 2);
  const action = (
    <Button
      className={showSummary
        ? "pointer-events-auto shrink-0 rounded-xl bg-accent px-2 text-xs font-semibold text-primary hover:bg-white disabled:opacity-50 sm:px-4 sm:text-sm"
        : "bg-primary text-white hover:bg-foreground disabled:opacity-50"}
      disabled={busy || (!done && !canFinish) || !!state.beforeDrag}
      onClick={()=>{
        if(done && smart)setTool("area");
        dispatch({type:done ? "edit" : "finish"});
      }}
    >{done ? t.edit : t.finish}</Button>
  );

  return (
    <>
    <section aria-label={t.map} className="relative min-h-0 flex-1 overflow-hidden bg-muted">
      <div data-drawing={state.status === "drawing" && phase === "ready"} ref={container} className="h-full w-full" />
      {phase !== "missing" && (
        <div className="absolute inset-x-3 top-3 z-10 flex items-stretch gap-1.5 sm:right-16 sm:gap-2">
          <PlaceSearch key={initialName} initialName={initialName} locale={locale} map={map} onSelect={selectPlace} />
          <Button className="shrink-0 rounded-xl bg-primary px-2 text-xs text-white shadow hover:bg-foreground lg:px-4 lg:text-sm"
            disabled={phase !== "ready"} onClick={togglePropertyView}>
            {zoom >= propertyZoom ? t.overview : t.property}
          </Button>
          <Button className="shrink-0 rounded-xl bg-white px-2 text-xs shadow disabled:text-muted-foreground lg:px-4 lg:text-sm"
            disabled={!satellite || phase === "loading"}
            aria-describedby={!satellite ? "satellite-note" : undefined}
            onClick={() => changeStyle.current(!imagery)}>
            {imagery ? t.streets : t.satellite}
          </Button>
        </div>
      )}
      {phase !== "missing" && (
        <div className="absolute right-3 top-[176px] flex max-h-[calc(100%-186px)] flex-col overflow-y-auto rounded-lg bg-white shadow sm:top-[124px] sm:max-h-[calc(100%-138px)]">
          <Button aria-label={t.zoomIn} disabled={zoom >= maxZoom} className="disabled:opacity-40" onClick={() => map.current?.zoomIn()}><Plus size={20} /></Button>
          <Button aria-label={t.zoomOut} onClick={() => map.current?.zoomOut()}><Minus size={20} /></Button>
          <Button aria-label={t.locate} disabled={location === "locating"} onClick={locate}><LocateFixed size={20} /></Button>
        </div>
      )}
      {!imagery && satellite && !hybridUnavailable && (
        <Button disabled={phase !== "ready"} onClick={enableHybrid}
          className="absolute right-3 top-[120px] gap-1.5 rounded-xl bg-white px-3 text-xs shadow sm:top-[68px]">
          <Layers size={16} aria-hidden />{t.hybrid}
        </Button>
      )}
      {imagery && hybridUnavailable && phase === "ready" && (
        <p className="absolute right-3 top-[120px] max-w-44 rounded-lg bg-white px-3 py-2 text-xs shadow sm:top-[68px]">{t.noHybrid}</p>
      )}
      {imagery && roadLayers.length > 0 && (
        <Button aria-label={t.roads} aria-pressed={roads} disabled={phase !== "ready"} onClick={toggleRoads}
          className="absolute right-3 top-[120px] sm:top-[68px] flex-col gap-1 bg-white px-2 text-xs shadow aria-pressed:bg-primary aria-pressed:text-white md:flex-row md:gap-2 md:px-3">
          <span aria-hidden className="flex h-4 w-7 items-center rounded-full bg-muted-foreground p-0.5"
            style={roads ? {backgroundColor:"hsl(var(--accent))"} : undefined}>
            <span className={roads ? "ml-auto size-3 rounded-full bg-primary" : "size-3 rounded-full bg-white"} />
          </span>
          {roads && <span aria-hidden>{t.hybrid} · </span>}{t.roads}
        </Button>
      )}
      <div role="group" aria-label={locale==="pt-br"?"Ferramentas do mapa":locale==="en"?"Map tools":"Herramientas del mapa"}
        className="pointer-events-none absolute left-3 top-[68px] bottom-2 z-10">
        <div ref={setToolbar} className="pointer-events-auto flex max-h-full flex-col gap-1.5 overflow-y-auto overscroll-contain rounded-2xl shadow-lg [scrollbar-width:none] [&>*]:shrink-0">
          <div ref={setEditToolbar} role="group"
            aria-label={locale==="pt-br"?"Seleção e edição":locale==="en"?"Selection and editing":"Selección y edición"}
            className="order-first grid gap-0.5 rounded-2xl border bg-white/95 p-1 backdrop-blur [&>button]:w-14 md:[&>button]:w-[68px]"/>
        </div>
        {!pickSigef && (smart ? state.status==="drawing" : polygon && area>0) && !cutting && !walking && phase==="ready" ?
          <SmartTools host={editToolbar} key={tool} map={map} locale={locale} mode={smart ? tool : "area"} imagery={imagery} state={state} dispatch={dispatch} area={area}/> :
          <EditButtons host={editToolbar} locale={locale} active={polygon && !pickSigef ? "select" : null}
            onChange={phase==="ready" && !walking && !cutting ? ()=>{
              setPickSigef(false);
              if(!polygon || smart)setTool("area");
              if(path.status==="completed")changePath({type:"edit"});
            } : undefined}/>}
      </div>
      {showSummary &&
        <div data-selection-summary className="pointer-events-none absolute bottom-8 left-[72px] right-3 z-10 mx-auto flex w-fit max-w-[calc(100%-84px)] items-center gap-2 rounded-2xl bg-[#12382fed] px-2.5 py-2 text-xs text-secondary shadow-lg backdrop-blur-sm sm:bottom-14 sm:left-0 sm:right-0 sm:max-w-[calc(100%-180px)] sm:gap-6 sm:px-5 sm:py-3">
          <dl className="flex min-w-0 gap-3 [overflow-wrap:anywhere] sm:gap-8">
          <div>
            <dt>{t.area}</dt>
            <dd className="text-sm font-semibold tabular-nums text-accent sm:text-xl">
              {stats.area>=10000 ? (stats.area/10000).toLocaleString(tags[locale],{maximumFractionDigits:2})+" ha" :
                stats.area.toLocaleString(tags[locale],{maximumFractionDigits:2})+" m²"}
            </dd>
          </div>
          <div>
            <dt>{t.perimeter}</dt>
            <dd className="text-sm font-semibold tabular-nums text-white sm:text-xl">{formatDistance(stats.perimeter,tags[locale])}</dd>
          </div>
          </dl>
          {action}
        </div>}
      {pickSigef && <Button className="absolute left-[88px] top-[68px] z-10 max-w-[62%] bg-primary px-3 text-xs text-white shadow hover:bg-foreground" onClick={()=>setPickSigef(false)}>
        {locale==="pt-br"?"Toque dentro do contorno azul · Cancelar":locale==="en"?"Tap inside a blue outline · Cancel":"Toca dentro del contorno azul · Cancelar"}
      </Button>}
      <MapHelp title={t.help} close={t.close} guide={t.guide} />
      <div className="absolute left-1/2 top-[68px] w-fit max-w-[58%] -translate-x-1/2 text-center text-xs">
        {!satellite && <p id="satellite-note" className="mt-1 rounded bg-white/95 px-2 py-1">{t.noSatellite}</p>}
        {location && <p role="alert" className="mt-1 rounded bg-white p-2">{t[location]}</p>}
      </div>
      {phase !== "ready" && (
        <div aria-live="polite" className="absolute left-1/2 top-[55%] -translate-x-1/2 -translate-y-1/2 rounded-lg bg-white p-3 text-center text-sm shadow">
          {t[phase]}
          {phase === "failure" && <Button className="block w-full underline" onClick={() => {
            setPhase("loading");
            if (map.current) changeStyle.current(imagery);
            else setAttempt((value) => value + 1);
          }}>{t.retry}</Button>}
        </div>
      )}
    </section>
    <MeasurementPanel busy={busy} action={showSummary ? null : action} tools={
      <DrawingTools host={pickSigef ? null : toolbar} disableWalk={separate || smart} locale={locale} ready={phase==="ready"} state={cutting ? draft : state}
        dispatch={cutting ? draw : dispatch} cutting={cutting} canCut={area>0} toggleCut={toggleCut}
        valid={preview>0} apply={() => { dispatch({type:"cut",ring:draft.vertices}); toggleCut(); }}
        clear={() => (cutting ? draw : dispatch)({type:"clear"})}
        walking={walking} accuracy={accuracy} toggleWalk={() => {
          setLocation(null); setAccuracy(null); setWalking(!walking);
        }} />
    } tool={tool} setTool={value=>{
      if(value==="similar" && !imagery && satellite && phase==="ready")changeStyle.current(true);
      if((value==="roads" || value==="similar") && path.status==="completed")changePath({type:"edit"});
      setTool(value);
    }} meters={result.totalMeters} area={preview || area} locale={locale} state={state} labels={labels}
      total={formatDistance(result.totalMeters, tags[locale], unit)} onUnit={setUnit} storageError={storageError}
    >
      {valuation && polygon && !cutting && !walking && valuation.shape.vertices===state.vertices && valuation.shape.holes===state.holes &&
        <RuralValue key={valuation.code} locale={locale} code={valuation.code} area={area}/>}
      {selection.path.length >= 2 && <ParcelStats selection={selection} locale={locale} />}
      <AreaDashboard locale={locale} parcel={selection.parcel} busy={pickSigef || walking || cutting || phase!=="ready"} onOpen={record=>{
        changePath({type:"restore",state:{...initial,...areaShape(record.rings)}});
        setTool("area");
        const [w,s,e,n]=extent(record.rings[0]);
        map.current?.fitBounds([[w,s],[e,n]],{padding:65,maxZoom:21});
      }}/>
      <BoundaryLayers host={editToolbar} picking={pickSigef} setPicking={setPickSigef} blocked={walking || cutting}
        onParcel={(parcel,code)=>{
          const rings=parcel.coordinates.map(r=>r.slice(0,-1).map(([x,y])=>[x,y])
            .filter(([x,y],i,a)=>!i || x!==a[i-1][0] || y!==a[i-1][1]));
          if(!validRings(rings))return false;
          const shape=areaShape(rings);
          if(!netArea(shape.vertices,shape.holes))return false;
          setValuation({shape,code});
          changePath({type:"outline",shape});
          if(!polygon || smart)setTool("area");
          setPickSigef(false);
          const [w,s,e,n]=extent(rings[0]);
          map.current?.fitBounds([[w,s],[e,n]],{padding:70,maxZoom:21,duration:600});
          return true;
        }} selection={selection} map={map} ready={phase === "ready"} zoom={zoom} locale={locale} />
    </MeasurementPanel>
    </>
  );
}
