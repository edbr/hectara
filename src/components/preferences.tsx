"use client";

import { useEffect, useState } from "react";
import { Button } from "./ui/button";
import { country } from "@/config/countries";
import { locales, names, tags, type Locale } from "@/i18n/locales";
import type { UnitPreference } from "@/features/measurement/units";

const unitKey = "hectara.unit";
type Props = {
  locale: Locale;
  language: string;
  error: string;
  onUnit?: (value: UnitPreference) => void;
  units?: { label: string; auto: string; rule: string };
};

export function Preferences({ locale, language, error, units, onUnit }: Props) {
  const [unit, setUnit] = useState<UnitPreference>(country.defaultUnit);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    function restore() {
      try {
        const value = localStorage.getItem(unitKey);
        const restored = value === "km" || value === "m" ? value : country.defaultUnit;
        setUnit(restored);
        onUnit?.(restored);
        localStorage.setItem("hectara.locale", locale);
      } catch {
        setFailed(true);
      }
    }
    const frame = requestAnimationFrame(restore);
    return () => cancelAnimationFrame(frame);
  }, [locale, onUnit]);

  function select(value: UnitPreference) {
    setUnit(value);
    onUnit?.(value);
    try {
      localStorage.setItem(unitKey, value);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }

  return (
    <div className="grid gap-3">
      {units && (
        <fieldset>
          <legend className="mb-2 text-sm font-medium">{units.label}</legend>
          <div className="flex rounded-xl bg-muted p-1">
            {([country.defaultUnit, ...country.distanceUnits] as const).map((value) => (
              <Button key={value} aria-pressed={value === unit} onClick={() => select(value)}
                className="flex-auto px-2 aria-pressed:bg-primary aria-pressed:text-white">
                {value === "auto" ? units.auto : value}
              </Button>
            ))}
          </div>
          {unit === "auto" && <p className="mt-2 text-xs leading-5 text-muted-foreground">{units.rule}</p>}
        </fieldset>
      )}
      {!units && <nav aria-label={language} className="flex flex-wrap justify-center">
        {locales.map((key) => (
          <a key={key} lang={tags[key]} hrefLang={tags[key]} aria-current={key === locale ? "page" : undefined}
            href={`/${key}/`}
            className="px-3 py-3 underline aria-current:font-bold aria-current:no-underline">
            {names[key]}
          </a>
        ))}
      </nav>}
      {failed && <p role="status">{error}</p>}
    </div>
  );
}
