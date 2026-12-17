"use client";

import { useRef } from "react";
import { CircleHelp, X } from "lucide-react";
import { Button } from "./ui/button";

export function MapHelp({ title, guide, close }: { title: string; guide: string; close: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <Button aria-label={title} aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}
        className="absolute right-3 top-[68px] sm:top-3 rounded-full border bg-white shadow-sm">
        <CircleHelp size={20} aria-hidden />
      </Button>
      <dialog ref={dialog} aria-labelledby="guide-title"
        className="w-[min(90vw,24rem)] rounded-2xl p-6 text-foreground shadow-xl backdrop:bg-black/30">
        <div className="flex items-center justify-between">
          <h2 id="guide-title" className="text-lg font-semibold">{title}</h2>
          <Button aria-label={close} onClick={() => dialog.current?.close()}><X size={20} /></Button>
        </div>
        <p className="mt-3 text-muted-foreground">{guide}</p>
      </dialog>
    </>
  );
}
