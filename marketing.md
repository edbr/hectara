# Hectara — Marketing page plan

**Meça. Calcule. Planeje.**

**Hectara transforma medidas em decisões.**

Help people answer three questions before they commit money to a project. How much space do I have? How much material will I need? How much should I budget?

Use Brazilian Portuguese for the customer-facing copy. The English notes below describe the proposed experience. This document is a page plan, not a release announcement.

## Product scope

- **Available today.** Area, perimeter and distance measurements, cutouts, terrain and environmental layers, and 11 service calculators. Mowing supports a price per square meter and an estimate per visit.
- **Proposed.** An interactive public budget example, editable unit prices for more materials, and project cost totals. Until those capabilities ship, label the example clearly and describe the app as estimating quantities. Use the alternate hero below.
- **Conversion goal.** Help visitors choose the right access period. Keep the public demonstrations on sample data and send purchase CTAs to the existing plans page. The full map stays behind authenticated access.

## Page order

1. Navigation
2. Hero
3. What do you want to accomplish?
4. Interactive area measurement
5. Interactive project budget
6. Distance and infrastructure
7. Terrain analysis
8. Real-world project examples
9. Pricing
10. FAQ
11. Final CTA
12. Footer

## 1. Navigation

**Hectara** · Recursos · Como funciona · Planos · Entrar · **Ver planos**

Keep navigation visible while scrolling. Link Recursos to the problem cards and Como funciona to the measurement demo. Entrar opens sign-in. Planos and Ver planos open the dedicated plans page.

## 2. Hero

### Saiba quanto espaço você tem. Descubra quanto vai precisar gastar.

Meça terrenos, calcule distâncias e estime materiais para planejar seu próximo projeto com mais confiança.

**Começar agora** · Conhecer recursos

Use a Brazilian property in satellite view with a lime-green outline, draggable corners and a compact area and perimeter summary. Carry the same property through the demonstrations. Show a cost only when its inputs are visible.

**Alternate headline for the current release**

### Quanto espaço você tem? Quanto material vai precisar?

Começar agora opens plans. Conhecer recursos scrolls to the problem cards.

## 3. What do you want to accomplish?

### O que você quer fazer hoje?

| Card | Supporting copy | Demo |
| --- | --- | --- |
| Medir um terreno | Descubra a área em m² ou hectares. | Editable property outline |
| Calcular uma distância | Meça caminhos, acessos e divisas. | Route with segment lengths |
| Planejar uma obra | Estime a quantidade de materiais necessários. | Gravel volume and truckloads |
| Calcular custos | Planeje seu orçamento antes de comprar. | Editable budget example |
| Cercar uma propriedade | Calcule metros de cerca, postes e arame. | Fence length and spacing |
| Conhecer o terreno | Identifique desníveis, vegetação e cursos d’água. | Terrain layer comparison |

Each card selects a demonstration directly below the cards. Start with Medir um terreno. Make the selected state obvious and keep the other examples easy to reach on mobile. Preserve edits when switching examples.

## 4. Measuring space

### Qual é o tamanho real do seu terreno?

Desenhe os limites no mapa e descubra a área e o perímetro em segundos.

- Dimensione uma área de construção.
- Meça uma propriedade rural.
- Calcule o tamanho de um jardim.
- Desconte áreas que não fazem parte do projeto.

Start with a 20 m × 25 m example. Show **500 m²** and **90 m de perímetro**. Let visitors drag corners, exclude a section and reset the outline. Offer **Usar esta área no orçamento** to carry the net area into the calculator.

### Comece em três passos

1. **Encontre.** Busque um endereço ou localização.
2. **Meça.** Desenhe os limites da área diretamente no mapa.
3. **Analise.** Explore o terreno e calcule os materiais necessários.

## 5. Financial planning

### Quanto vai custar o seu projeto?

Transforme medidas em estimativas de materiais e custos.

**Quero colocar brita no meu terreno.**

| Exemplo de orçamento | Valor |
| --- | ---: |
| Área | 500 m² |
| Espessura | 10 cm |
| Volume necessário | 50 m³ |
| Preço por m³ | R$ 180,00 |
| **Custo estimado da brita** | **R$ 9.000,00** |

**Valores ilustrativos.** Informe o preço do seu fornecedor. O exemplo considera apenas a brita, sem perdas, frete ou mão de obra.

Let visitors edit area, thickness and unit price. Recalculate volume as area in square meters multiplied by thickness in centimeters divided by 100. Multiply volume by the price per cubic meter. Accept Brazilian decimal commas and format amounts in BRL.

Keep the cost visible as inputs change. For example, reducing thickness from 10 cm to 8 cm changes the volume to **40 m³** and the material estimate to **R$ 7.200,00**. Let visitors reset the example.

**Product follow-up.** Extend the existing calculators with editable prices by purchase unit, then add separate lines for delivery, labor and other project expenses. Distinguish material subtotals from the project total. Never imply that example prices are live supplier quotes.

## 6. Distance and infrastructure

### Quantos metros você vai precisar?

Meça cada trecho do percurso e descubra o comprimento total antes de comprar os materiais.

- Instalação de cercas.
- Abertura de estradas.
- Tubulações e irrigação.
- Iluminação externa.
- Caminhos e acessos.

Show a route with individual segment lengths and a running total. Let visitors move a point and see how a fence estimate changes.

**Example.** A straight, open 60 m fence with posts every 3 m and four strands needs 21 posts including both ends and 240 m of wire before allowances. Show the spacing and strand count beside the result. Present pipes and access roads as distance examples.

## 7. Understanding the land

### Conheça o terreno antes de investir.

Explore as características naturais que podem influenciar seu projeto.

Use the same example property with selectable views for **Satélite**, **Relevo**, **Vegetação**, **Hidrografia** and **Declividade**. Keep its outline fixed as layers change.

- Elevação, desnível e curvas de nível.
- Inclinação do terreno.
- Cobertura vegetal.
- Proximidade de rios e córregos.
- Áreas de proteção ambiental.
- Suscetibilidade a inundações, onde houver dados.

Show the source, date and scale alongside each example. Explain differences in coverage. A blank flood layer cannot establish that a property is safe.

**Dados para planejamento.** A cobertura e a precisão variam conforme a região e a fonte. Confirme limites e condições do terreno com profissionais qualificados antes de tomar decisões de compra ou construção.

Credit the relevant providers for each view, including IBGE, MapBiomas, INCRA/SIGEF, SICAR, municipal datasets and OpenStreetMap where used.

## 8. Real-world projects

### Seu próximo projeto começa aqui.

Use photographic cards showing Brazilian projects. Each card opens the related example with suitable inputs.

| Projeto | O que você pode planejar |
| --- | --- |
| Construir uma casa | Área disponível e dimensões |
| Fazer uma entrada de brita | Volume, peso e custo estimado do material |
| Cercar um sítio | Perímetro, postes e arame |
| Preparar um terreno | Volume de aterro e viagens |
| Implantar um jardim | Terra vegetal e cobertura |
| Comprar uma propriedade | Dimensões e características naturais |

Address homeowners, rural producers, contractors and real estate professionals through the projects they recognize.

## 9. Pricing and conversion

### Planeje melhor. Gaste com mais confiança.

Escolha o período de acesso ideal para seu projeto. Todos os planos incluem as mesmas ferramentas.

| Plano | Preço | Para quem |
| --- | ---: | --- |
| Semanal | R$ 39,90 por semana | Para resolver um projeto pontual. |
| Mensal | R$ 69,90 por mês | Para acompanhar uma obra ou serviço. |
| Anual | R$ 599,90 por ano | Para quem trabalha com terrenos frequentemente. |

**Anual · Melhor custo-benefício**  
Equivale a R$ 49,99 por mês, com cobrança anual. Economize cerca de 28% em comparação com 12 mensalidades.

**Escolher meu plano**

Use the existing localized plan picker and Stripe flow. Show the recurring charge and billing interval clearly before checkout. Keep **Continuar com o plano** on the selection step. Read prices from `src/config/plans.ts` when implementing the page.

## 10. FAQ

### Dúvidas frequentes

**Funciona em todo o Brasil?**  
Você pode medir áreas e distâncias em todo o Brasil. A disponibilidade de imagens, limites de lotes e dados ambientais varia por região.

**Qual é a precisão das medições?**  
A precisão depende da resolução das imagens, dos pontos marcados e, ao caminhar, do sinal de GPS. Use as medidas como referência para o planejamento.

**Posso usar pelo celular?**  
Sim. Abra o Hectara no navegador do celular para medir no mapa ou usar o GPS com sua autorização.

**Como são calculadas as estimativas?**  
O Hectara combina a área ou distância medida com os dados que você informa, como espessura, espaçamento e capacidade do caminhão.

**O exemplo de orçamento inclui frete e mão de obra?**  
O exemplo de brita calcula apenas o custo do material. Consulte os fornecedores da sua região para completar o orçamento.

**Os limites dos terrenos são oficiais?**  
O Hectara exibe limites de bases públicas onde há cobertura. Para confirmar divisas ou titularidade, consulte a documentação do imóvel e um profissional habilitado.

**Como gerencio minha assinatura?**  
Entre com o e-mail usado na compra e acesse o gerenciamento da assinatura.

Confirm cancellation terms and the exact customer portal flow before publishing more specific billing guidance.

## 11. Final CTA

### Meça. Calcule. Planeje.

Descubra quanto espaço você tem e o que vai precisar para tirar seu projeto do papel.

**Escolher meu plano**

## 12. Footer

**Hectara transforma medidas em decisões.**

Include links to plans, sign-in, data sources, privacy, terms, support and language selection. Verify each destination before launch.

## Visual and implementation notes

- Use forest green `#183D34`, primary green `#31534B`, lime `#CAFF56`, sage `#DCE9CE`, water blue `#7FA2AB` and off-white `#F7F9F5`.
- Give the measurements and estimates visual priority. Keep units next to their values, controls easy to tap and focus states visible.
- Use accessible, lightweight samples so visitors can try the examples without login or public access to subscriber endpoints.
- Localize the approved copy into English and Spanish. Test mobile layouts, keyboard navigation, number formatting, cost calculations and the handoff to checkout.
