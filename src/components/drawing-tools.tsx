import { CircleX, Footprints, Redo2, Scissors, Square, Undo2 } from "lucide-react";
import type { Dispatch } from "react";
import { messages, type Locale } from "@/i18n/locales";
import type { State, Action } from "@/features/measurement/model";
import { Button } from "./ui/button";

type Props = {
  disableWalk:boolean;
  locale:Locale; state:State; dispatch:Dispatch<Action>; ready:boolean;
  cutting:boolean; toggleCut:()=>void; canCut:boolean; apply:()=>void; valid:boolean;
  walking:boolean; toggleWalk:()=>void; accuracy:number|null; clear:()=>void;
};

export function DrawingTools({disableWalk,locale,state,dispatch,ready,cutting,toggleCut,canCut,apply,valid,
  walking,toggleWalk,accuracy,clear}:Props) {
  const t = messages[locale];
  const locked = state.status === "completed" || !!state.beforeDrag || walking || !ready;
  const style = "min-w-0 flex-col gap-1 rounded-2xl py-2 text-[11px] disabled:opacity-35 aria-pressed:bg-primary aria-pressed:text-white";
  return <div className="sticky -top-3 z-10 bg-background py-1 md:-top-5">
    <div className="grid grid-cols-5 rounded-3xl border bg-muted p-1 shadow-sm">
      <Button className={style} disabled={locked || !state.history.length} onClick={()=>dispatch({type:"undo"})}><Undo2 size={19}/>{t.undo}</Button>
      <Button className={style} disabled={locked || !state.future.length} onClick={()=>dispatch({type:"redo"})}><Redo2 size={19}/>{t.redo}</Button>
      <Button className={style+" text-red-700"} disabled={!state.vertices.length || walking || !!state.beforeDrag} onClick={clear}><CircleX size={19}/>{t.clear}</Button>
      <Button className={style} aria-pressed={cutting} disabled={locked || (!cutting && !canCut)} onClick={toggleCut}><Scissors size={19}/>{t.cut}</Button>
      <Button className={style+" text-emerald-800"} aria-pressed={walking} disabled={!walking && (disableWalk || locked || cutting || !!state.holes.length)} onClick={toggleWalk}>
        {walking ? <Square size={19}/> : <Footprints size={19}/>}{walking ? t.stopWalk : t.walk}
      </Button>
    </div>
    {cutting && <div className="flex items-center gap-1 text-xs">
      <p className="flex-1">{t.cutHint}</p>
      <Button className="px-1" onClick={toggleCut}>{t.cancelCut}</Button>
      <Button className="bg-primary px-2 text-white disabled:opacity-40" disabled={!valid || locked} onClick={apply}>{t.applyCut}</Button>
    </div>}
    {walking && <p role="status" className="py-1 text-center text-xs">{t.recording} · {accuracy===null ? t.locating : "GPS ±"+Math.round(accuracy)+" m"}{accuracy!==null && accuracy>20 && " · "+t.weakGps}</p>}
  </div>;
}
