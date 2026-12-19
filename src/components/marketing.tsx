"use client";
import { useState, useEffect } from "react";
import { translate, type Text, type Job } from "@/features/measurement/jobs";
import { prices } from "@/config/plans";
import { tags } from "@/i18n/locales";
import { FieldDemo, examplePoints, fieldMetrics } from "./field-demo";
import "./marketing.css";
import Image from "next/image";
import {
  ArrowRight,
  ArrowDown,
  Fence,
  LandPlot,
  Route,
  Mountain,
  Calculator,
  Truck,
  Plus,
  Check,
  Menu,
  X,
} from "lucide-react";
import { messages, type Locale } from "@/i18n/locales";
import { Preferences } from "./preferences";
import { Account } from "./account";
import { AddressStart } from "./address-start";
import { EstimatePreview } from "./estimate-preview";
import { ValuePreview } from "./value-preview";

const copy = {
  "pt-br": {
    plans: "Ver planos",
    label: "Mapas e medições para o Brasil",
    title: "Meça seu terreno.",
    accent: "Planeje a obra.",
    intro: "Encontre o endereço, trace os limites e descubra quanto material comprar antes de pedir um orçamento.",
    example: "Exemplo de medição",
    area: "Área",
    perimeter: "Perímetro",
    image: "Ilustração aérea de uma propriedade rural com o terreno demarcado",
    heading: "Do primeiro traço à lista de materiais",
    features: [
      [
        "Meça no mapa ou a pé",
        "Marque os cantos do terreno ou percorra o contorno com GPS. Desconte a casa e a piscina para calcular só a área que vai receber material.",
      ],
      [
        "Conheça o terreno",
        "Compare imagens de satélite com mapas de declividade, vegetação e hidrografia. Consulte lotes onde houver cobertura cadastral.",
      ],
      [
        "Compre na medida",
        "Para cobrir 100 m² com 5 cm de brita, você precisa de 5 m³. Ajuste a espessura e a capacidade do caminhão para estimar as viagens.",
      ],
    ],
    note: "As medições são aproximadas. A cobertura varia por região. Para confirmar limites, consulte o levantamento do imóvel.",
  },
  en: {
    plans: "View plans",
    label: "Maps and measurements for Brazil",
    title: "Measure your land.",
    accent: "Plan your project.",
    intro: "Find an address, trace the boundary and estimate how much material to buy before you ask for a quote.",
    example: "Example measurement",
    area: "Area",
    perimeter: "Perimeter",
    image: "Illustrated aerial view of a rural property with a measured outline",
    heading: "From an outline to a materials list",
    features: [
      [
        "Measure on the map or on foot",
        "Mark corners or walk the boundary with GPS. Cut out the house and pool to measure just the ground you need to cover.",
      ],
      [
        "Understand the terrain",
        "Compare satellite imagery with slope, vegetation and waterway maps. Check parcel lines where local records are available.",
      ],
      [
        "Estimate what to order",
        "Covering 100 m² with 5 cm of gravel takes 5 m³. Adjust depth and truck capacity to estimate deliveries.",
      ],
    ],
    note: "Measurements are approximate. Coverage varies by region. Check a property survey to confirm boundaries.",
  },
  es: {
    plans: "Ver planes",
    label: "Mapas y mediciones para Brasil",
    title: "Mide tu terreno.",
    accent: "Planifica tu obra.",
    intro:
      "Busca una dirección, traza los límites y calcula cuánto material comprar antes de pedir un presupuesto.",
    example: "Ejemplo de medición",
    area: "Área",
    perimeter: "Perímetro",
    image: "Ilustración aérea de una propiedad rural con el terreno delimitado",
    heading: "Del trazado a la lista de materiales",
    features: [
      [
        "Mide en el mapa o a pie",
        "Marca las esquinas o recorre el contorno con GPS. Excluye la casa y la piscina para medir solo la zona que vas a cubrir.",
      ],
      [
        "Conoce el terreno",
        "Compara imágenes satelitales con mapas de pendiente, vegetación e hidrografía. Consulta parcelas donde haya datos catastrales.",
      ],
      [
        "Calcula cuánto comprar",
        "Para cubrir 100 m² con 5 cm de grava necesitas 5 m³. Ajusta el espesor y la capacidad del camión para estimar los viajes.",
      ],
    ],
    note: "Las mediciones son aproximadas. La cobertura varía por región. Consulta el levantamiento del inmueble para confirmar los límites.",
  },
};
export function Marketing({ locale }: { locale: Locale }) {
  const t = copy[locale],
    tr = (words: Text) => translate(locale, words);
  const plans = "/" + locale + "/plans/";
  const [points, change] = useState(examplePoints);
  const [mode, switchTo] = useState<"area" | "distance" | "terrain">("area");
  const [menu, setMenu] = useState(false);
  const [chosen, setChosen] = useState(0);
  const [example, setExample] = useState<{ job: Job; area: string; length: string; depth?: string }>();
  const { area, perimeter, lengths } = fieldMetrics(points);
  const actions = [
    [
      LandPlot,
      ["Medir um terreno", "Measure land", "Medir un terreno"],
      [
        "Mova os pontos para medir um quintal ou definir onde construir.",
        "Move the corners to size a yard or building site.",
        "Mueve los puntos para medir un patio o una obra.",
      ],
      "area",
    ],
    [
      Route,
      ["Medir uma distância", "Measure distance", "Medir una distancia"],
      [
        "Planeje acessos, caminhos e tubulações trecho por trecho.",
        "Plan access roads, paths and pipes one segment at a time.",
        "Planifica accesos, caminos y tuberías por tramo.",
      ],
      "distance",
    ],
    [
      Truck,
      ["Planejar uma obra", "Plan a build", "Planificar una obra"],
      [
        "Calcule o volume de aterro e o número de viagens.",
        "Estimate fill volume and truckloads.",
        "Calcula el relleno y la cantidad de viajes.",
      ],
      "fill",
    ],
    [
      Calculator,
      ["Calcular custos", "Estimate costs", "Calcular costos"],
      [
        "Informe o preço da brita e compare espessuras antes de comprar.",
        "Enter a gravel price and compare depths before ordering.",
        "Indica el precio de la grava y compara espesores.",
      ],
      "gravel",
    ],
    [
      Fence,
      ["Cercar um sítio", "Fence a property", "Cercar una finca"],
      [
        "Transforme o perímetro em postes e rolos de arame.",
        "Turn a perimeter into post and wire counts.",
        "Convierte el perímetro en postes y rollos de alambre.",
      ],
      "pasture",
    ],
    [
      Mountain,
      ["Conhecer o terreno", "Explore terrain", "Explorar el terreno"],
      [
        "Veja como as curvas de nível ajudam a entender o relevo.",
        "Explore how contour lines show the shape of the land.",
        "Explora el relieve con curvas de nivel.",
      ],
      "terrain",
    ],
  ] as const;
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("seen");
            observer.unobserve(e.target);
          }
        }),
      { threshold: 0.06 },
    );
    document.querySelectorAll(".market .enter").forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);
  function jump(id: string) {
    document
      .getElementById(id)
      ?.scrollIntoView({
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      });
  }
  function sendToCalculator(job: Job) {
    setExample({
      job,
      area: String(Math.round(area * 10) / 10),
      length: String(
        Math.round((mode === "distance" && job !== "pasture" ? perimeter - lengths[5] : perimeter) * 10) / 10,
      ),
      depth: job === "gravel" ? "10" : undefined,
    });
    jump("estimate");
  }
  const faq = [
    [
      tr(["Funciona em todo o Brasil?", "Does it work throughout Brazil?", "¿Funciona en todo Brasil?"]),
      tr([
        "Sim. A resolução das imagens e a cobertura de lotes e camadas ambientais variam por região.",
        "Yes. Imagery resolution, parcel records and environmental coverage vary by region.",
        "Sí. La resolución de imágenes y la cobertura de parcelas y capas ambientales varían por región.",
      ]),
    ],
    [
      tr([
        "Qual é a precisão das medidas?",
        "How accurate are measurements?",
        "¿Qué precisión tienen las medidas?",
      ]),
      t.note,
    ],
    [
      tr(["Posso medir pelo celular?", "Can I measure on my phone?", "¿Puedo medir con el móvil?"]),
      t.features[0][1],
    ],
    [
      tr([
        "O orçamento inclui frete e mão de obra?",
        "Does the estimate include delivery and labor?",
        "¿Incluye transporte y mano de obra?",
      ]),
      tr([
        "O exemplo multiplica o volume pelo preço informado. Combine frete e mão de obra com seu fornecedor.",
        "The example multiplies volume by your unit price. Ask your supplier about delivery and labor.",
        "El ejemplo multiplica el volumen por tu precio. Consulta transporte y mano de obra con tu proveedor.",
      ]),
    ],
    [
      tr(["Como salvo uma área?", "How do I save an area?", "¿Cómo guardo un área?"]),
      tr([
        "Desenhe no mapa, toque em Salvar área e dê um nome. Acesse Minhas áreas para abrir de novo.",
        "Draw on the map, choose Save area and name it. Open My areas to revisit it.",
        "Dibuja en el mapa, pulsa Guardar área y dale un nombre. Abre Mis áreas para volver a verla.",
      ]),
    ],
  ];
  const links = [
    ["projects", tr(["Recursos", "Features", "Funciones"])],
    ["estimate", tr(["Calculadoras", "Calculators", "Calculadoras"])],
    ["pricing", tr(["Planos", "Pricing", "Planes"])],
    ["faq", tr(["Dúvidas", "FAQ", "Preguntas"])],
  ];
  return (
    <div className="market">
      <header className="landingNav">
        <div className="shell">
          <a className="wordmark" href={"/" + locale + "/"}>
            <Image width={34} height={34} src="/icon.svg" alt="" unoptimized />
            Hectara
          </a>
          <nav className={menu ? "expanded" : ""}>
            {links.map(([id, label]) => (
              <a href={"#" + id} onClick={() => setMenu(false)} key={id}>
                {label}
              </a>
            ))}
          </nav>
          <div className="sign">
            <Account locale={locale} />
          </div>
          <a className="navPlans" href={plans}>
            {t.plans}
            <ArrowRight size={15} />
          </a>
          <button className="hamb" aria-label="Menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>
            {menu ? <X /> : <Menu />}
          </button>
        </div>
      </header>
      <main>
        <div className="heroFrame">
          <div className="hero shell">
            <div className="headline">
              <p className="eyebrow">
                <i />
                {t.label}
              </p>
              <h1>
                {tr(["Meça.", "Measure.", "Mide."])}
                <br />
                {tr(["Calcule.", "Calculate.", "Calcula."])}
                <br />
                <em>{tr(["Planeje.", "Plan.", "Planifica."])}</em>
              </h1>
              <p className="lead">
                {tr([
                  "Descubra o tamanho do terreno, meça distâncias e calcule quanto material comprar para sua obra.",
                  "Measure your land, check distances and work out how much material to buy for your project.",
                  "Mide tu terreno, calcula distancias y descubre cuánto material comprar para tu obra.",
                ])}
              </p>
              <div className="actions">
                <a href={plans} className="cta">
                  {t.plans} <ArrowRight size={17} />
                </a>
                <a href="#projects">
                  {tr(["Como funciona", "How it works", "Cómo funciona"])} <ArrowDown size={15} />
                </a>
              </div>
            </div>
            <div className="instrument">
              <FieldDemo {...{ points, change, locale, mode, switchTo }} alt={t.image} />
              <div className="instrumentFoot">
                <span>{t.example}</span>
                <button onClick={() => sendToCalculator(mode === "distance" ? "fence" : "gravel")}>
                  {tr(["Usar na calculadora", "Use in calculator", "Usar en calculadora"])}{" "}
                  <ArrowRight size={14} />
                </button>
              </div>
            </div>
          </div>
        </div>
        <section className="shell blockSection enter" id="projects">
          <p className="eyebrow">01 / {tr(["Projetos", "Projects", "Proyectos"])}</p>
          <h2>{tr(["O que você quer fazer hoje?", "What are you planning?", "¿Qué quieres hacer hoy?"])}</h2>
          <div className="projectGrid">
            {actions.map(([Icon, label, body, action], i) => (
              <button
                key={action}
                data-current={chosen === i}
                onClick={() => {
                  setChosen(i);
                  if (action === "area" || action === "distance" || action === "terrain") {
                    switchTo(action);
                    jump("demo");
                  } else sendToCalculator(action);
                }}
              >
                <Icon size={24} />
                <ArrowRight className="go" size={18} />
                <b>{tr(label)}</b>
                <span>{tr(body)}</span>
              </button>
            ))}
          </div>
        </section>
        <div id="estimate" className="enter">
          <EstimatePreview locale={locale} plansLabel={t.plans} example={example} />
        </div>
        <ValuePreview locale={locale} area={area} />
        <section className="shell blockSection addressBlock enter">
          <div>
            <p className="eyebrow">04 / GPS · BR</p>
            <h2>{tr(["Encontre seu terreno.", "Find your land.", "Encuentra tu terreno."])}</h2>
            <p>{t.features[1][1]}</p>
          </div>
          <AddressStart locale={locale} />
        </section>
        <section className="shell blockSection enter" id="pricing">
          <p className="eyebrow">05 / {links[2][1]}</p>
          <h2>
            {tr(["Um plano para cada projeto.", "Access for every project.", "Un plan para cada proyecto."])}
          </h2>
          <p>
            {tr([
              "Todas as ferramentas em todos os planos. Escolha a frequência de pagamento.",
              "Every plan includes all tools. Choose your billing period.",
              "Todos los planes incluyen todas las herramientas. Elige la frecuencia de pago.",
            ])}
          </p>
          <div className="priceGrid">
            {(["weekly", "monthly", "annual"] as const).map((cycle, i) => {
              const label = tr(
                (
                  [
                    ["Semanal", "Weekly", "Semanal"],
                    ["Mensal", "Monthly", "Mensual"],
                    ["Anual", "Annual", "Anual"],
                  ] as const
                )[i],
              );
              return (
                <a key={cycle} href={plans + "?plan=" + cycle}>
                  <div>
                    {label}
                    {i === 2 && <span>{tr(["Economize 28%", "Save 28%", "Ahorra 28%"])}</span>}
                  </div>
                  <b>
                    {(prices[cycle] / 100).toLocaleString(tags[locale], { style: "currency", currency: "BRL" })}
                  </b>
                  <p>
                    {tr(
                      (
                        [
                          [
                            "Por semana · Projeto pontual",
                            "Per week · One project",
                            "Por semana · Proyecto puntual",
                          ],
                          ["Por mês · Obra em andamento", "Per month · Ongoing work", "Por mes · Obra en curso"],
                          ["Por ano · Uso frequente", "Per year · Frequent use", "Por año · Uso frecuente"],
                        ] as const
                      )[i],
                    )}
                  </p>
                  <small>
                    <Check size={15} />
                    {tr([
                      "11 calculadoras e áreas salvas",
                      "11 calculators and saved areas",
                      "11 calculadoras y áreas guardadas",
                    ])}
                  </small>
                  <footer>
                    {tr(["Escolher plano", "Choose plan", "Elegir plan"])}
                    <ArrowRight size={16} />
                  </footer>
                </a>
              );
            })}
          </div>
        </section>
        <section className="shell blockSection enter faq" id="faq">
          <h2>{tr(["Dúvidas frequentes", "Common questions", "Preguntas frecuentes"])}</h2>
          <div>
            {faq.map(([q, a]) => (
              <details key={q}>
                <summary>
                  {q}
                  <Plus size={20} />
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>
        <section className="closing enter">
          <h2>{tr(["Seu projeto começa aqui.", "Your project starts here.", "Tu proyecto empieza aquí."])}</h2>
          <a className="cta" href={plans + "?plan=annual"}>
            {tr(["Escolher meu plano", "Choose my plan", "Elegir mi plan"])}
            <ArrowRight size={17} />
          </a>
        </section>
      </main>
      <footer className="shell foot">
        <div>
          <b>Hectara</b>
          <p>{t.note}</p>
          <small>IBGE · MapBiomas · INCRA / SIGEF · OpenStreetMap</small>
        </div>
        <Preferences locale={locale} language={messages[locale].language} error={messages[locale].storage} />
      </footer>
    </div>
  );
}
