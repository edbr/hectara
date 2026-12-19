import { createPortal } from "react-dom";
import { CircleX, Footprints, Redo2, Scissors, Square, Undo2 } from "lucide-react";
import type { Dispatch } from "react";
import { messages, type Locale } from "@/i18n/locales";
import type { State, Action } from "@/features/measurement/model";
import { Button } from "./ui/button";

type Props = {
  host:HTMLElement|null; disableWalk:boolean;
  locale:Locale; state:State; dispatch:Dispatch<Action>; ready:boolean;
  cutting:boolean; toggleCut:()=>void; canCut:boolean; apply:()=>void; valid:boolean;
  walking:boolean; toggleWalk:()=>void; accuracy:number|null; clear:()=>void;
};

export function DrawingTools({host,disableWalk,locale,state,dispatch,ready,cutting,toggleCut,canCut,apply,valid,
  walking,toggleWalk,accuracy,clear}:Props) {
  const t = messages[locale];
  const locked = state.status === "completed" || !!state.beforeDrag || walking || !ready;
  const style = "flex-col gap-1 rounded-xl px-1 text-[0px] md:py-2 md:text-[11px] disabled:opacity-40 aria-pressed:bg-primary aria-pressed:text-white";
  return <>
    {host && createPortal(<div className="grid gap-0.5 rounded-2xl border bg-white/95 p-1 shadow-lg backdrop-blur">
      <Button title={t.undo} aria-label={t.undo} className={style} disabled={locked || !state.history.length} onClick={()=>dispatch({type:"undo"})}><Undo2 size={19}/>{t.undo}</Button>
      <Button title={t.redo} aria-label={t.redo} className={style} disabled={locked || !state.future.length} onClick={()=>dispatch({type:"redo"})}><Redo2 size={19}/>{t.redo}</Button>
      <Button title={t.clear} aria-label={t.clear} className={style+" text-red-700"} disabled={!state.vertices.length || walking || !!state.beforeDrag} onClick={clear}><CircleX size={19}/>{t.clear}</Button>
      <Button title={t.cut} aria-label={t.cut} className={style} aria-pressed={cutting} disabled={locked || (!cutting && !canCut)} onClick={toggleCut}><Scissors size={19}/>{t.cut}</Button>
      <Button title={walking ? t.stopWalk : t.walk} aria-label={walking ? t.stopWalk : t.walk} className={style+" text-emerald-800"} aria-pressed={walking} disabled={!walking && (disableWalk || locked || cutting || !!state.holes.length)} onClick={toggleWalk}>
        {walking ? <Square size={19}/> : <Footprints size={19}/>}{walking ? t.stopWalk : t.walk}
      </Button>
    </div>,host)}
    {cutting && <div className="flex items-center gap-1 text-xs">
      <p className="flex-1">{t.cutHint}</p>
      <Button className="px-1" onClick={toggleCut}>{t.cancelCut}</Button>
      <Button className="bg-primary px-2 text-white disabled:opacity-40" disabled={!valid || locked} onClick={apply}>{t.applyCut}</Button>
    </div>}
    {walking && <p role="status" className="py-1 text-center text-xs">{t.recording} · {accuracy===null ? t.locating : "GPS ±"+Math.round(accuracy)+" m"}{accuracy!==null && accuracy>20 && " · "+t.weakGps}</p>}
  </>;
}
