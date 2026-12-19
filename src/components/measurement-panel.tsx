import { Ruler } from "lucide-react";
import { JobPicker } from "./job-picker";
import { JobResult } from "./job-result";
import { names,translate,type Tool } from "@/features/measurement/jobs";
import { messages, type Locale } from "@/i18n/locales";
import type { State } from "@/features/measurement/model";
import type { UnitPreference } from "@/features/measurement/units";
import { Preferences } from "./preferences";
import { Button } from "./ui/button";

type Props = {
  tools: React.ReactNode; busy:boolean;
  tool:Tool; setTool:(value:Tool)=>void; meters:number;
  area: number;
  locale: Locale;
  state: State;
  action: React.ReactNode;
  total: string;
  labels: string[];
  onUnit: (unit: UnitPreference) => void;
  storageError: boolean;
  children: React.ReactNode;
};

export function MeasurementPanel({ tools, busy, tool, setTool, meters, area, locale, state, action, total, labels, onUnit, storageError, children }: Props) {
  const t = messages[locale];
  const distanceMode = tool==="distance";
  const done = state.status === "completed";
  const count = state.vertices.length;
  return (
    <aside aria-labelledby="measurement" className="h-[42dvh] shrink-0 md:h-auto overflow-y-auto overscroll-contain border-t p-3 md:w-80 md:border-l md:border-t-0 md:p-5">
      {tools}
      <div className="flex flex-wrap items-center justify-between gap-1">
        <h1 id="measurement" className="flex items-center gap-1 font-semibold">
          <Ruler className="text-route" size={17} aria-hidden />{distanceMode ? t.measure : translate(locale,names[tool])}
        </h1>
        <div className="flex gap-1">
          <Button disabled={busy} aria-pressed={tool==="gravel"} onClick={()=>setTool(tool==="gravel"?"distance":"gravel")}
            className="border px-2 text-xs aria-pressed:bg-primary aria-pressed:text-white">{t.gravel}</Button>
          <JobPicker locale={locale} tool={tool} select={setTool} busy={busy}/>
        </div>
      </div>
      {children}
      <JobResult tool={tool} locale={locale} vertices={state.vertices} area={area} meters={meters}/>
      {distanceMode && <div role="status" aria-label={t.total} className="my-2 rounded-xl border-l-4 border-route bg-primary px-4 py-3 text-white md:my-4">
        <p className="text-xs text-secondary">{t.total}</p>
        <strong className="block break-words text-2xl tabular-nums text-accent" style={{fontFamily:"var(--font-geist-mono)"}}>
          {count ? total : "—"}
        </strong>
        <p className="text-sm">{done ? t.completed : count >= 3 ? t.closePath : count ? t.nextPoint : t.empty + " · " + t.start}</p>
      </div>}
      {action && <div className="mb-3 grid">{action}</div>}
      {storageError && <p role="alert">{t.sessionError}</p>}
      {distanceMode && <Preferences locale={locale} language={t.language} error={t.storage} onUnit={onUnit}
        units={{ label: t.units, auto: t.auto, rule: t.rule }} />}
      {distanceMode && labels.length > 0 && <ol aria-label={t.segment} className="divide-y text-sm">
        {labels.map((label, i) => (
          <li key={state.vertices[(i+1)%count].id} className="flex flex-wrap justify-between gap-1 py-3">
            <span>{t.segment} {i+1} → {(i+1)%count+1}</span><span className="font-medium tabular-nums">{label}</span>
          </li>
        ))}
      </ol>}
    </aside>
  );
}
