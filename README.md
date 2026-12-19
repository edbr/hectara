# Hectara

Brazil-first, mobile-first web application for measuring geographic distances and land areas. Working name only. Build an original interface inspired by the functionality of land measurement utilities, not a copy of their branding or assets.

## Landing page and plans

The home page and localized pages share the same marketing and address search flow. The aerial image and measurements are illustrative. The plan picker on each localized /plans/ page compares the same tools on weekly, monthly and annual billing. Prices in `src/config/plans.ts` are BRL cents. The Worker uses this allowlist to create recurring card subscriptions in Stripe Checkout. Weekly costs R$ 39,90, monthly R$ 69,90 and annual R$ 599,90. Stripe creates the prices during checkout.

## Stripe setup

1. Set `STRIPE_SECRET_KEY` as a Cloudflare Worker runtime secret. Use a Stripe sandbox secret for testing and a live secret for production. Never put it in a public build variable.
2. Configure the [Stripe customer portal](https://dashboard.stripe.com/settings/billing/portal) in each environment. Enable payment method updates and subscription cancellation at period end. Leave product switching disabled because plans are created inline.
3. Register `https://hectara.edbelluti.com/api/stripe/webhook` for `checkout.session.completed` in [Stripe Workbench](https://dashboard.stripe.com/webhooks). Store the endpoint signing secret as `STRIPE_WEBHOOK_SECRET`. Each environment needs its own endpoint. The Stripe key must allow Checkout Sessions read/write, Subscriptions and Invoices read, and Customer Portal session creation.
4. Verify the sending domain in [Resend](https://resend.com/domains), set `EMAIL_FROM` and `APP_ORIGIN` in wrangler.jsonc, and store a sending key as `RESEND_API_KEY`. Disable email link tracking so the link fragment stays private. Use HTTPS and a canonical origin without a trailing slash.
5. Apply the D1 schema with `npx wrangler d1 migrations apply DB --remote` on first setup. Use `--local` for the preview. The Hectara database already has migration 0001.
6. Test in Stripe sandbox before switching credentials. See [the launch review](docs/stripe-launch.md).

## Optional owner access

Set the Worker secret `OWNER_EMAIL` to one email address. Its owner must still confirm a single-use sign-in link. The Worker checks the verified session against this setting on each request. Removing the secret restores normal subscription checks. This exception does not create, modify or cancel a Stripe subscription. Keep the address out of the browser build.

## Passwordless access

Customers select a plan, pay on Stripe, then confirm a one-time link sent to the checkout email. The signed webhook and checkout return both retrieve the current Stripe session. D1 stores the purchase once and associates it with a hash of the normalized email, origin and Stripe mode. The browser receives no session from the payment redirect. Returning customers can request another link from the localized sign-in page. Login links expire in 15 minutes. Confirming consumes the link and creates a 30-day HttpOnly session. Logout revokes that session.

On map entry and every five minutes while open, the Worker checks the subscription and latest invoice with Stripe. Hectara-hosted tiles may reuse a positive decision for 30 seconds within the paid period. External services have independent access controls. Drawings remain in the browser tab. A refund alone does not cancel a subscription.

## Local setup

Run commands from the repository root with Node.js 22.13+ on the 22.x line and npm. Use npm 11 if regenerating the lockfile, as npm 10 crashed during dependency resolution.

```sh
npm ci
npm run dev
```

Open http://localhost:3000/. The URL selects the language. The localized app pages save language and distance preferences in localStorage (hectara.locale and hectara.unit). The Next.js development server previews public pages only. For local checkout and map access put the three secrets above in ignored `.dev.vars` for Wrangler. Use sandbox credentials.

For local owner access, set `OWNER_EMAIL` and `LOCAL_OWNER_LOGIN=1` in the ignored local Wrangler environment file. Keep the Worker bound to loopback and use local D1. Never enable this flag on a shared preview. After building, run `npx wrangler@4.175.0 dev --local --port 3001` and open http://localhost:3001/pt-br/sign-in/. Choose “Entrar como proprietário · Local” to start an isolated eight-hour map session without email or payment. Remove the flag and restart Wrangler to disable it.

Stop the development server before running the Worker preview on the same port.

```sh
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:browser
npm start
```

The dev and build scripts use webpack because Turbopack could not bind its CSS worker port in the setup environment.

The build exports to `out/`. Browser tests serve that directory on port 4173. Rebuild after changes before running browser tests or previewing with `npm start`.

### Maps

**Walk.** Start with an empty drawing or continue an existing path. Keep the tab visible and the screen awake. Walk requests high-accuracy GPS, skips fixes with reported uncertainty above 20 m and skips movements below 3 m or half the current uncertainty, whichever is larger. Stop or hide the tab to end recording. Recorded points use the same tab storage as manual points. GPS drift can distort small lots.

**Cut out.** Mark at least three outer corners and choose Cut out. This opens Gravel mode. Draw a separate interior ring, then Apply to subtract it from the area and volume. Repeat for additional exclusions. Rings must stay inside the outline and cannot touch or overlap. During a cut, Undo, Redo and Clear affect only the draft. Cancel discards it. Outside a cut, Clear removes the entire drawing and its history.

**Tools / Ferramentas / Herramientas.** Choose Area to see net area and outer perimeter. Distance and the job calculators share the same drawing. Circle uses two draggable handles for center and edge. Marker lists the latitude and longitude of each pin. Circle and Marker each keep their own drawing and undo history. The active mode, drawings and job inputs stay in the current browser tab. Edit Favorites in Tools to change shortcuts for future visits in this browser.

**Estimate a job.** Gravel, sand and fill dirt convert net area and depth to volume, tonnes using bulk density, and whole loads using truck volume. These estimates omit truck weight limits and automatic compaction. Mulch and topsoil use bag capacity in litres. Sealcoat uses coverage per coat. Hydroseeding uses seed rate and area per tank. Brush clearing uses hectares per hour. Mowing uses BRL per square metre. Lights and fences follow the open path and include both endpoints at the selected maximum spacing. Fence rolls are rounded up and exclude gates, bracing and corner allowances. All rates are illustrative and editable.

**Estimate gravel.** Choose Brita / Gravel / Grava and mark at least three corners in order, or reuse an existing path. The orange fill shows the automatically closed area. Adjust depth in centimetres and the extra percentage. Volume in m³ equals horizontal area in m² × depth in cm ÷ 100 × (1 + extra ÷ 100). The starting values of 5 cm and 0% are editable examples. No slope, density or compaction corrections are applied automatically. Switch off Gravel to return to the open distance path.

**Find a lot.** Search for an address, choose Ver lote to zoom in, then enable Lotes. In Rio, the green outlines are [CadParcel land polygons](https://pgeo3.rio.rj.gov.br/arcgis/rest/services/CadParcel/IMOVEIS_TERRITORIAIS/MapServer/0) from zoom 14. Purple dots show [GeoPAL lot numbers](https://pgeo3.rio.rj.gov.br/arcgis/rest/services/CadParcel/GeoPAL/MapServer/0) from zoom 16. From zoom 17, center the map on a dot to see the closest returned number within 30 m, its block and plan where available. Overlapping records are possible. The closest dot may belong to another property. Both services receive visible bounds when enabled. Use the Botafogo example to see both layers. Coverage is partial. Buildings, address pins and dots cannot establish lot boundaries.

**Other coverage.** Camadas controls each source separately. IBGE 2024 state and municipal areas provide regional context. Rural layers include live [INCRA SIGEF](https://geoportal.incra.gov.br/datasets/geonode%3Asigef_geo/metadata_detail) certified or registered records from zoom 12 and self-declared CAR outlines from zoom 10. São Paulo uses [GeoSampa tax lots](https://prefeitura.sp.gov.br/web/licenciamento/w/noticias/309090) from zoom 14. These sources do not establish ownership. [SINTER](https://www.gov.br/pt-br/servicos/consultar-imoveis-no-sinter) and [SIG-RI](https://www.registrodeimoveis.org.br/sigri) are additional lookup options. No nationwide urban polygon feed is configured.

### Terrain and environment

Open Camadas → Terreno e ambiente. Brasil is the default. Compare layers enables multiple topics with independent opacity. Draw an area to clip thematic overlays, including cutouts. Relief, contours and 3D remain visible for context. Providers receive requests for the visible region. A drawn polygon or closed measurement triggers analysis automatically after an 850 ms pause, even with Camadas collapsed. Open Camadas to see the report. Edits cancel stale requests. Use Analisar medição for open lines. Analysis sends sample locations or tile requests and a drainage search box to the relevant providers. With CadParcel or SIGEF enabled, center one complete parcel and choose Selecionar lote central. Number markers, ambiguous matches and tile fragments are excluded.

| Brasil layer | Source and coverage | Start zoom |
|---|---|---|
| Flooding | [IBGE BC250 2025](https://www.ibge.gov.br/geociencias/cartas-e-mapas/bases-cartograficas-continuas/2224-np-brasil/15759-brasil.html) mapped flood-prone areas, partial coverage. Use the Maranhão example. Blank areas cannot establish safety. | 4 |
| Waterways | IBGE BC250 2025 drainage network, 1:250,000 | 7 |
| Protected | IBGE conservation units, C04_UnidadeConservacao. Confirm current limits with the registry. | 4 |
| Vegetation | IBGE vegetation types, 2017. MapBiomas native vegetation classes from zoom 11 | 6 |
| Land use | IBGE revised land use and cover grid, 2020. MapBiomas all classes from zoom 11 | 6 |
| Slope and relief | [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/). Slope is estimated from neighboring elevation samples with latitude-adjusted spacing. Relief uses hillshading. | All |

[MapBiomas Brasil, Collection 4, 2025](https://brasil.mapbiomas.org/iniciativas-e-produtos/cobertura-e-uso-da-terra/cobertura-10m/cobertura/) covers Brazil at 10 m. The client requests temporary Earth Engine URLs from the public MapBiomas viewer. This viewer interface can change. Verify the legend, year, and class IDs when updating it. An unavailable overlay falls back to the labeled IBGE overview. The vegetation estimate samples two complementary masks on a 20 × 20 grid, skipping holes and ambiguous samples. It requires at least 900 m² of estimated area and 90% valid coverage. Estimates never use the overview.

At zoom 13, drainage, protected areas and national flood polygons use viewport vector queries. A center inside the IBGE municipal outline for Rio de Janeiro (3304557) selects local hydrography, protection, slope and flood products. Rio · IPP forces municipal sources. In Rio, municipal flood polygons, vegetation and land use use the service’s own class colors at zoom 13+. Missing classifications fall back to server-rendered tiles. Vector rendering preserves edges while the original survey scale still limits precision. Raster opacity decreases beyond the reference zoom unless disabled. Parcel masks are drawn at display resolution up to tile zoom 22 using cached parent imagery.

Elevation profiles sample 13 evenly spaced path or perimeter positions. The extrema also include interior samples from a 3 × 3 grid. Rio uses the [2019 municipal LiDAR terrain model](https://pgeo3.rio.rj.gov.br/arcgis/rest/services/Cartografia/Modelo_Digital_de_Terreno__Lidar_2019__escala_1_10_000_/MapServer) at 5 m where available. Other profiles, contours and 3D use Mapzen. Mean absolute grade describes the sampled path. The drainage distance uses mapped lines within 1 km. Missing or oversized queries may leave individual results unavailable.

IBGE images and legends come from [IBGE GeoServer](https://geoservicos.ibge.gov.br/geoserver/web/). Zooming in magnifies the data available at its native resolution. In Rio mode municipal data starts at zoom 9. The [ISMFI grid](https://pgeo3.rio.rj.gov.br/arcgis/rest/services/Estudos/ISMFI_Indice_de_Suscetibilidade_do_Meio_Fisico_a_Inundacoes/MapServer) describes 200 m cells. Neither flood layer resolves risk for an individual property.

### Boundary archives

The IBGE archives ship in public/tiles. CAR and São Paulo are optional local files in local-tiles, excluded from git. Rebuild with uv, tippecanoe, pmtiles and Python 3. Use the [IBGE national ZIP files](https://geoftp.ibge.gov.br/organizacao_do_territorio/malhas_territoriais/malhas_municipais/municipio_2024/Brasil/) and [July 2026 CAR GeoParquet mirror](https://data.source.coop/tristangruppwri/cadastral/brazil-car-area-imovel/brazil_car_area_imovel.parquet). Confirm snapshot dates before updating credits. CAR conversion excludes canceled records and strips attributes.

```sh
bash scripts/build-tiles.sh states BR_UF_2024.zip
bash scripts/build-tiles.sh municipalities BR_Municipios_2024.zip
bash scripts/build-tiles.sh car brazil_car_area_imovel.parquet
python3 scripts/geosampa.py /tmp/geosampa
bash scripts/build-tiles.sh saopaulo /tmp/geosampa
npm run build
```

If GeoSampa changes during paging, prefer a fresh directory. For local inspection of a mixed export only, HECTARA_PARTIAL_SNAPSHOT=1 on the tile build allows changed counts and removes duplicate IDs. It still requires every page. Missing records remain possible.

Local builds hardlink large archives into out/tiles. **Use CI=1 npm run build for public exports** and check redistribution terms before publishing any data. For [R2 hosting](https://developers.cloudflare.com/r2/buckets/cors/), serve versioned objects over HTTPS with byte ranges enabled. Use scripts/r2-cors.json as a template with the real app origin. Check that a Range request returns 206 and Content-Range. Set NEXT_PUBLIC_CAR_PMTILES_URL and NEXT_PUBLIC_SAOPAULO_PMTILES_URL to the public files before building, or NEXT_PUBLIC_TILES_BASE_URL to a directory containing all four named archives. Never put storage credentials in public variables.


Select Hybrid (Híbrido) from the street map to open imagery with roads and available place labels. Return with Street map. The direct shortcut leaves your saved satellite preference unchanged. On compatible satellite styles, toggle Roads (Vias in Portuguese) to show road lines, paths and street names at the zoom levels provided by the style. The setting is saved in localStorage as `hectara.roads`. Raster-only satellite styles lack separate road layers and hide this control.

Map navigation is restricted to the Brazilian land outline derived from IBGE BR_UF_2024.zip. The map masks other countries and constrains panning, coordinate search, saved centers, GPS and new drawing points. The simplified coastline can differ from imagery near borders and islands. Regenerate the outline with `uv run --with shapely --with pyshp python scripts/brazil-outline.py BR_UF_2024.zip`.

Search accepts partial Brazilian addresses, CEPs, named places and decimal coordinates in latitude, longitude order (for example `-22.95, -43.19` or `-22,95; -43,19`). Coordinate pairs are parsed locally. For name search the app uses `NEXT_PUBLIC_MAPTILER_KEY` or the public key in a MapTiler style URL. After a short typing pause, queries of at least three characters go to MapTiler, with the current map center for nearby ranking from zoom 10 onward. Requests count toward provider usage. Search pins indicate approximate locations and are independent of the measured path. Coverage varies for farms and unnumbered addresses. Address results are independent of the municipal parcel overlay.


On localhost or loopback, the default street map uses standard OpenStreetMap raster tiles for interactive development. Follow the [tile policy](https://operations.osmfoundation.org/policies/tiles/). Keep credits, browser caching and referrers enabled. Do not prefetch or download tiles for offline use.

For other hosts, copy `.env.example` to `.env.local`. Set `NEXT_PUBLIC_MAP_STYLE_URL` to an authorized HTTPS MapLibre style JSON URL. Optionally set `NEXT_PUBLIC_SATELLITE_STYLE_URL` for licensed imagery. Both styles must supply source attribution and allow browser requests from your origin. Use only public, origin-restricted tokens. Restart development or rebuild the export after changes. Browser tests mock the default tiles and MapTiler styles. Use one of these configurations for the tests.

Drag or use arrow keys to pan, pinch or use +/− to zoom. Center a property and select Property view for zoom 19. Overview zooms back out around the current center. My location requests high accuracy and zooms to at least 19. Zoom up to 23 magnifies available imagery without adding source resolution or official parcel boundaries. My location and Walk request location only when selected. Both require HTTPS or localhost. Tile providers receive requests for the visible region. The current view, vertices and undo history stay in sessionStorage for this tab, including across language changes. Clear removes the path and history. The view remains until the session ends.

Click or tap to add points. Drag a numbered point to adjust both adjacent distances. Undo and Redo step through up to 100 edits, including applied cutouts. A new edit discards redo history. Finish locks the path until Edit. On small screens scroll the results panel for the full segment list. Distances are approximate horizontal great-circle distances, independent of terrain or roads. Results and controls are keyboard accessible. Placing and moving points requires a mouse or touch input. Satellite coverage, licensing and cost in rural Brazil remain unverified.

## Instructions for the coding agent

Implement the milestones below in order. The first release is **distance measurement only**: click or tap the map, add points, connect them with a line, and display segment and cumulative distances. Do not implement area measurement or material calculators until explicitly requested.

Inspect the existing repository before making changes. Preserve existing conventions where compatible. After each milestone, run relevant checks, summarize changes, report blockers and stop for review. Do not provision paid services or deploy to production without approval.

## Stack

- Next.js App Router, TypeScript (strict), React
- Tailwind CSS, shadcn/ui, Lucide, Geist Sans and Geist Mono
- MapLibre GL JS for map rendering
- Turf.js for geographic calculations
- next-intl for localization, with static-compatible locale routing
- React hooks or useReducer for state; localStorage for preferences
- Vitest for unit tests; Playwright for browser tests
- npm and a committed lockfile
- Cloudflare Pages, static export (`out/`)

A secure cookie identifies the D1 session. The Cloudflare Worker verifies it before serving protected static assets.

## Milestone 1 — Initialize the project

1. Initialize Next.js with App Router, TypeScript, Tailwind and ESLint if the repository is empty.
2. Install shadcn/ui and the dependencies required by the stack. Use mutually compatible stable versions.
3. Configure `next.config.ts` with `output: 'export'` and `images: { unoptimized: true }`.
4. Add scripts for lint, typecheck, unit tests, browser tests and production build. Use ESLint CLI rather than relying on `next lint`.
5. Create `.env.example`, `.gitignore` and document local setup. Never commit credentials.
6. Confirm `npm run build` generates `out/` and that the static output can be served locally.

## Milestone 2 — Localization and country configuration

Brazil is the only supported country at launch. Portuguese is the default language. English and Spanish are available from day one. Language and country are independent: English users measuring land in Brazil still use Brazilian units.

Use locale routes `/pt-br/`, `/en/`, `/es/` and corresponding `/app/` routes. Generate all locale paths at build time using `generateStaticParams`; use explicit locale configuration compatible with static export. Do not use middleware, request-time locale detection or runtime redirects. Provide a static root page linking to the localized application, with Portuguese as the primary entry. Persist preferences in localStorage after hydration. The URL determines the active language; changing language should preserve the current measurement in the session (e.g. sessionStorage during navigation).

Translate every user-facing string, including errors, tooltips, accessibility labels and measurement status. Use `Intl.NumberFormat` with `pt-BR`, `en` and `es` respectively. Do not translate unit symbols.

| English | Português | Español |
|---|---|---|
| Measure distance | Medir distância | Medir distancia |
| Add point | Adicionar ponto | Añadir punto |
| Total distance | Distância total | Distancia total |
| Segment | Trecho | Segmento |
| Undo | Desfazer | Deshacer |
| Clear | Limpar | Borrar |
| Finish | Concluir | Finalizar |
| Edit | Editar | Editar |
| Satellite | Satélite | Satélite |
| My location | Minha localização | Mi ubicación |
| Units | Unidades | Unidades |

Create a typed country registry independent of translations and geometry. Brazil configuration: ISO code BR, currency BRL (future), initial map center `[-53, -14]` (longitude, latitude), zoom 4 (adjust for viewport if needed), distance units m and km, default automatic display (m below 1 km, km otherwise), with explicit unit override. Keep all internal distances in meters and future areas in square meters. Never round before conversion or summation.

Reserve the following area units in the configuration for the future area milestone; do not expose them in distance mode:

| Unit | Square meters per unit |
|---|---:|
| m² | 1 |
| ha | 10000 |
| km² | 1000000 |
| Alqueire paulista | 24200 |
| Alqueire mineiro | 48400 |
| Alqueire baiano | 96800 |
| Alqueire do norte | 27225 |

Regional alqueire definitions vary; verify these proposed factors and labels against authoritative Brazilian references before releasing area conversion. Always show the explicit factor; never infer an alqueire variant from a state or language. Design the registry to accommodate additional South American countries without changing the measurement engine.

## Milestone 3 — Application shell

Build a clean, map-first interface using shadcn/ui and Tailwind. Use neutral surfaces, a high-contrast measurement accent, minimal chrome and tabular numeric typography.

Desktop: compact header, map filling remaining viewport, right measurement panel approximately 320px wide. Mobile: compact header, map with floating controls and a compact bottom results panel. Respect safe areas and dynamic viewport height; avoid horizontal overflow. Touch targets at least 44px. Map attribution must remain visible.

Header: working brand, language selector, Brazil indicator. Do not show a nonfunctional country selector. Map controls: zoom, locate me, basemap selector if configured. Measurement controls: start/edit, undo, clear, finish, units. Show contextual instructions and meaningful empty states; do not display mock measurements or dead controls.

Test at 390px, 768px and 1440px widths. Provide keyboard-accessible controls and an accessible results summary. Document any remaining accessibility limitations of map-based point placement.

## Milestone 4 — Map integration

1. Implement a client-only MapLibre component; use a client wrapper with dynamic import and SSR disabled if needed. Import MapLibre CSS.
2. Initialize the map once per mounted map component. Clean up map resources and event listeners on unmount. Avoid reinitializing on point or unit changes.
3. Support pan, zoom, pinch zoom, scale, attribution and optional geolocation (request permission only on explicit action).
4. Create a configurable basemap module with a permitted development street map and optional licensed satellite imagery. Configure URLs through `NEXT_PUBLIC_MAP_STYLE_URL` and `NEXT_PUBLIC_SATELLITE_STYLE_URL` (or equivalent documented settings). Public frontend variables are not secrets.
5. Use only providers whose terms permit the intended use; preserve attribution. Do not scrape Google Maps or use unofficial tile endpoints. Do not assume public OSM tile servers are suitable for commercial production.
6. Handle loading, missing configuration, provider failures and denied location permission. Disable unavailable satellite imagery with a clear explanation. Preserve drawing geometry when changing styles; restore sources and layers after style reload.

Production satellite imagery is an unresolved dependency. Evaluate rural Brazil coverage, resolution, terms, public-token restrictions and cost before launch. Do not invent credentials or claim satellite imagery works if it is not configured.

## Milestone 5 — Distance measurement (first product release)

### Interaction

- Start in distance drawing mode with an empty map and instruction to tap or click to add a point.
- First click creates a numbered vertex; subsequent clicks append vertices and connect them in order.
- Display each segment distance on the map when legible, and always in the results panel. Display cumulative distance prominently.
- Allow pan and pinch zoom without adding points. Distinguish taps from drags and suppress accidental points during vertex dragging. Disable double-click zoom while drawing or otherwise ensure double-click does not add unintended points.
- Drag existing vertices to edit them. Clicking an existing vertex must not append a duplicate point. Recalculate during editing.
- Undo reverses the most recent geometry edit (including vertex movement); Clear resets geometry; Finish stops adding points while retaining results; Edit resumes drawing/editing. Disable actions when not applicable.
- Unit and language changes must not modify coordinates or measurements.
- No automatic polygon closure. No terrain-following or road-routing distance in this release.

### Geometry and calculation

Store coordinates as WGS84 GeoJSON longitude-latitude pairs. Validate finite coordinates and geographic bounds. Ignore consecutive duplicate vertices. Use Turf distance with explicit units and convert to meters, or use its meter output directly. Compute total distance as the sum of unrounded segment distances. Empty and single-point measurements have zero total distance and no segments. These are approximate horizontal geographic distances, not surveyed or terrain-following distances.

Use a GeoJSON source and MapLibre layers for vertices, line and labels. Update sources rather than recreating the map or layers for every edit. Only emit a LineString when at least two points exist. Use stable vertex identifiers for editing. Place segment labels at geographic midpoints; avoid excessive label clutter.

Coordinates are the source of truth; derived measurements must not be stored as independent mutable state.

```ts
type Coordinate = [longitude: number, latitude: number];
type Vertex = { id: string; coordinate: Coordinate };
type MeasurementState = {
  status: 'drawing' | 'completed';
  vertices: Vertex[];
};
type DistanceResult = {
  totalMeters: number;
  segmentsMeters: number[];
};
```

Keep calculations pure and independent of React, MapLibre, language and country. Keep undo history separate from derived results. Store preferences locally; no permanent saved projects in this release.

### Acceptance criteria

- One point: zero distance; two points: one segment; three points: two segments.
- Total equals the sum of unrounded segment distances.
- Dragging a vertex updates adjacent segments and total.
- Undo restores previous geometry; clear removes all geometry; finish prevents new points until edit resumes.
- Pan, pinch and vertex selection do not add points.
- Language and unit changes preserve geometry and numeric results.
- Map style changes preserve measurement geometry.
- Mouse and touch workflows work; no page scrolling conflicts with map interaction.
- No misleading results when geometry is empty or invalid.
- Localized disclaimer: approximate measurements, not official cadastral surveys.

## Suggested source structure

```text
src/
  app/
    layout.tsx
    page.tsx
    [locale]/
      layout.tsx
      page.tsx
      app/page.tsx
  components/
    ui/
    layout/
    map/
    measurement/
  config/
    countries.ts
    basemaps.ts
  features/measurement/
    types.ts
    calculations.ts
    geometry.ts
    units.ts
    reducer.ts
  hooks/
  i18n/
  messages/
    pt-br.json
    en.json
    es.json
  lib/
    storage.ts
 tests/
```

Adapt the structure to the repository; avoid premature abstractions. Keep the localized landing pages statically rendered with localized metadata and alternate language links. The interactive map should load only where needed.

## Milestone 6 — Test and prepare Cloudflare deployment

Unit tests: empty geometry, single point, known geographic distance (e.g. one degree longitude at equator is approximately 111.2 km with Turf's spherical model), multi-segment sums, duplicate handling, unit conversions, reducer actions and undo. Use numerical tolerances for geographic calculations.

Browser tests: point placement, dragging, undo, clear, finish/edit, unit changes, all three locales, responsive layouts and map failure handling. Use a deterministic local test style or mocked tile requests so tests do not depend on paid imagery. Also manually verify real map navigation and touch behavior on a phone.

Run lint, typecheck, unit tests, browser tests and production build. Test the exported static site, not only the Next.js development server. Verify direct navigation and refresh on each localized route.

## Cloudflare Workers configuration
- Connect Git repository after approval.
- Build command: `npm run build`.
- If the three required keys are configured in Cloudflare Builds, use `npm run deploy` as the production deploy command. It forwards only `RESEND_API_KEY`, `STRIPE_WEBHOOK_SECRET` and `STRIPE_SECRET_KEY` as encrypted Worker bindings. Store these keys as build secrets. This command replaces the corresponding runtime values on each deploy.
- If you manage runtime secrets directly in Worker settings, use `npx wrangler deploy` and keep only public variables in the build.
- Node version: supported LTS compatible with pinned Next.js version.
- Configure public map provider variables at build time.
- Enable preview deployments; verify HTTPS and direct route loading.
- Do not add a blanket SPA fallback that masks missing localized pages.
- Document deployment steps and external dependencies; do not claim deployment succeeded unless verified.

## Future milestones (not in current scope)

1. Area and perimeter: close polygon with at least three distinct non-collinear vertices, validate self-intersections, use Turf area and closed-ring perimeter, expose hectares and verified regional alqueires.
2. Local saved projects and GeoJSON/KML import/export.
3. Material calculators: fencing, wire, posts, seed and gravel.
4. WhatsApp sharing and printable estimates.
5. Additional South American country configurations.
6. Optional Cloudflare-backed accounts and synchronized projects.

## Definition of done

A signed-in user can open the Brazil-focused web app in any of the three languages, navigate the map, place and edit points, see connected segments and accurate approximate cumulative distance in meters or kilometers, undo, clear and finish.

Report implemented features, test results, remaining blockers, configuration requirements and any deviations from this README. Do not expand scope without approval.

### Selecting and brushing areas

Automatic selection is hidden in this release (`showAutoSelection` in `src/features/measurement/jobs.ts`). Saved outlines reopen in Área. Pincel and Borracha remain available.

When enabled, choose **Entre vias** and tap inside a road loop. The browser sends a bounded box around the tap to an OpenStreetMap Overpass interpreter. Use a dedicated interpreter via `NEXT_PUBLIC_OVERPASS_URL` for production traffic and follow the [Overpass usage guidance](https://dev.overpass-api.de/overpass-doc/en/preface/commons.html). The default public endpoint is best effort. Results follow mapped road centerlines and tracks. Bridges, tunnels, incomplete responses and open search edges are excluded. If no closed loop is found, zoom out a little and retry.

**Por semelhança** uses a local sample of the active satellite raster without overlay labels. Tap within the field and adjust color tolerance. A region reaching the edge of the sample needs a wider view or a lower tolerance. Shadows, crops and seasonal imagery can affect the outline. Neither tool determines cadastral boundaries.

Use **Pincel** to extend the selected field or **Borracha** to trim an edge or cut out a hole. Each stroke is one undo step. The brush diameter is in screen pixels. Zoom in for finer corrections. Use **Selecionar** to return to normal navigation. The tools preserve one connected outer polygon with optional holes.
