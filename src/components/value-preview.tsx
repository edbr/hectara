import { useState } from "react";
import { ArrowRight, LandPlot } from "lucide-react";
import { benchmark, indicativeValue } from "@/features/boundaries/atlas";
import { translate, type Text } from "@/features/measurement/jobs";
import { tags, type Locale } from "@/i18n/locales";

const examples = ["5107925", "5208707", "3170206", "4203808", "1500305", "5300108"].map((code) => ({
  code,
  ...benchmark(code)!,
}));

export function ValuePreview({ locale, area }: { locale: Locale; area: number }) {
  const tr = (words: Text) => translate(locale, words);
  const [code, setCode] = useState(examples[0].code);
  const [hectares, setHectares] = useState("25");
  const [linked, setLinked] = useState(false);
  const [land, setLand] = useState(false);
  const market = examples.find((row) => row.code === code)!;
  const rate = land ? market.vtn : market.vti;
  const areaM2 = linked ? Math.round(area * 10) / 10 : Number(hectares.replace(",", ".")) * 10000;
  const total = indicativeValue(areaM2, rate);
  const money = new Intl.NumberFormat(tags[locale], { style: "currency", currency: "BRL" });
  const plot = (Math.round(area * 10) / 10).toLocaleString(tags[locale], { maximumFractionDigits: 1 });
  return (
    <section className="shell blockSection enter valuePreview" id="valuation" aria-labelledby="value-title">
      <div>
        <p className="eyebrow">03 / INCRA · SIGEF</p>
        <h2 id="value-title">
          {tr([
            "Estimativa de valor da propriedade",
            "Property value estimate",
            "Estimación del valor de la propiedad",
          ])}
        </h2>
        <p>
          {tr([
            "Quanto pode valer sua terra? Selecione uma parcela do SIGEF no mapa e o Hectara calcula uma estimativa com a área do terreno e o valor regional por hectare.",
            "What could your land be worth? Select a SIGEF parcel on the map and Hectara multiplies its area by the regional price per hectare.",
            "¿Cuánto podría valer tu terreno? Selecciona una parcela SIGEF en el mapa y Hectara multiplica su superficie por el valor regional por hectárea.",
          ])}
        </p>
        <a href="#pricing" className="mt-6 inline-flex items-center gap-2 font-medium text-[var(--lime)]">
          {tr(["Comparar planos", "Compare plans", "Comparar planes"])}
          <ArrowRight size={17} />
        </a>
      </div>
      <div className="valueCard">
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="flex items-center gap-2">
            <LandPlot size={18} />
            {tr(["Simulação", "Example", "Simulación"])}
          </span>
          <span className="font-mono text-xs text-[var(--dim)]">{market.market}</span>
        </div>
        <output aria-live="polite">{total === null || !Number.isFinite(total) ? "—" : money.format(total)}</output>
        <p className="text-sm text-[var(--dim)]">
          {market.name} · {money.format(rate / 100)}/ha
        </p>
        <div className="my-5 grid grid-cols-2 gap-1 rounded-xl bg-black/30 p-1">
          {[false, true].map((bare) => (
            <button
              type="button"
              key={String(bare)}
              aria-pressed={bare === land}
              onClick={() => setLand(bare)}
              className="min-h-11 rounded-lg text-sm font-medium aria-pressed:bg-[var(--lime)] aria-pressed:text-[#12251c]"
            >
              {bare
                ? tr(["Terra nua", "Land only", "Solo tierra"])
                : tr(["Imóvel total", "Whole property", "Inmueble total"])}
            </button>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-[1.5fr_1fr]">
          <label>
            {tr(["Município de exemplo", "Example municipality", "Municipio de ejemplo"])}
            <select value={code} onChange={(e) => setCode(e.target.value)}>
              {examples.map((row) => (
                <option key={row.code} value={row.code}>
                  {row.city} · {row.uf}
                </option>
              ))}
            </select>
          </label>
          <label>
            {tr(["Área (ha)", "Area (ha)", "Superficie (ha)"])}
            <input
              inputMode="decimal"
              value={linked ? String(Math.round(area * 10) / 100000) : hectares}
              onChange={(e) => {
                setLinked(false);
                setHectares(e.target.value);
              }}
              onFocus={(e) => e.target.select()}
            />
          </label>
        </div>
        <button
          type="button"
          aria-pressed={linked}
          className="my-2 min-h-11 text-left text-sm text-[var(--lime)] underline underline-offset-4"
          onClick={() => setLinked(!linked)}
        >
          {linked
            ? tr(["Voltar à área manual", "Use manual area", "Volver al área manual"])
            : tr(["Usar área do mapa", "Use map area", "Usar área del mapa"])}{" "}
          · {plot} m²
        </button>
        <p className="border-t border-white/15 pt-4 text-xs leading-5 text-[var(--dim)]">
          <a
            className="underline"
            href="https://www.gov.br/incra/pt-br/centrais-de-conteudos/publicacoes/atlas-do-mercado-de-terras"
            target="_blank"
            rel="noreferrer"
          >
            INCRA · Atlas 2025
          </a>
          {" · "}
          {tr([
            "Referência regional de dez/2024",
            "Regional benchmark from Dec 2024",
            "Referencia regional de dic/2024",
          ])}
        </p>
      </div>
    </section>
  );
}
