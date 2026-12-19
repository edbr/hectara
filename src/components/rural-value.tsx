import { useState } from "react";
import { ChartNoAxesCombined } from "lucide-react";
import { tags, type Locale } from "@/i18n/locales";
import { translate, type Text } from "@/features/measurement/jobs";
import { benchmark, findCities, indicativeValue } from "@/features/boundaries/atlas";

export function RuralValue({ locale, code, area }: { locale: Locale; code: string; area?: number }) {
  const tr = (words: Text) => translate(locale, words);
  const info = benchmark(code);
  const [land, setLand] = useState(false);
  if (!info)
    return (
      <p className="my-2 rounded-xl border p-3 text-xs">
        {tr([
          "Sem referência do Atlas para o município desta parcela.",
          "No Atlas benchmark for this parcel’s municipality.",
          "Sin referencia del Atlas para el municipio de esta parcela.",
        ])}
      </p>
    );
  const currency = new Intl.NumberFormat(tags[locale], { style: "currency", currency: "BRL" });
  const rate = land ? info.vtn : info.vti;
  const total = area ? indicativeValue(area, rate) : null;
  return (
    <section data-valuation className="my-2 rounded-2xl border bg-[#eff5ee] p-3 text-xs text-[#193a33]">
      <div className="flex items-center gap-2 font-semibold">
        <ChartNoAxesCombined size={16} />
        {tr(["Referência rural", "Rural benchmark", "Referencia rural"])}
      </div>
      <p className="mt-2 font-semibold">
        {info.city} · {info.uf}
      </p>
      <p className="mb-2">
        {info.market} · {info.name}
      </p>
      <div className="flex rounded-xl border bg-white p-1">
        {[false, true].map((value) => (
          <button
            key={String(value)}
            aria-pressed={land === value}
            className="min-h-10 flex-1 rounded-lg px-1 font-semibold aria-pressed:bg-primary aria-pressed:text-white"
            onClick={() => setLand(value)}
          >
            {value
              ? tr(["Terra nua", "Land only", "Solo tierra"])
              : tr(["Imóvel total", "Whole property", "Inmueble total"])}
          </button>
        ))}
      </div>
      <p className="mt-3 font-medium">
        {land ? "VTN" : "VTI"} · {currency.format(rate / 100)}/ha
      </p>
      {total !== null && area && (
        <div aria-live="polite">
          <div className="mt-2 border-t border-[#ccdbd0] pt-2">
            {tr(["Estimativa para", "Estimate for", "Estimación para"])}{" "}
            {(area / 10000).toLocaleString(tags[locale], { maximumFractionDigits: 4 })} ha
          </div>
          <output className="break-words text-xl font-semibold tabular-nums">{currency.format(total)}</output>
        </div>
      )}
      <a
        href="https://www.gov.br/incra/pt-br/centrais-de-conteudos/publicacoes/atlas-do-mercado-de-terras"
        target="_blank"
        rel="noreferrer"
        className="mt-1 inline-block underline"
      >
        INCRA · Atlas 2025 ↗
      </a>
    </section>
  );
}

export function AtlasSearch({ locale }: { locale: Locale }) {
  const [q, setQ] = useState("");
  const [code, select] = useState("");
  const label = translate(locale, [
    "Município ou código IBGE",
    "Municipality or IBGE code",
    "Municipio o código IBGE",
  ]);
  const matches = code ? [] : findCities(q);
  return (
    <details className="py-3 text-xs">
      <summary className="cursor-pointer text-sm font-semibold">INCRA · Atlas 2025</summary>
      <input
        aria-label={label}
        placeholder={label}
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          select("");
        }}
        className="mt-2 h-11 w-full rounded-lg border border-primary px-2 text-base"
      />
      {matches.map((row) => (
        <button
          key={row.code}
          className="block min-h-10 w-full rounded-md px-2 text-left hover:bg-muted"
          onClick={() => {
            select(row.code);
            setQ(row.label);
          }}
        >
          {row.label}
        </button>
      ))}
      {!code && !matches.length && q.trim().length >= 2 && (
        <p className="p-2">
          {translate(locale, [
            "Nenhum município encontrado.",
            "No municipality found.",
            "Municipio no encontrado.",
          ])}
        </p>
      )}
      {code && <RuralValue key={code} locale={locale} code={code} />}
    </details>
  );
}
