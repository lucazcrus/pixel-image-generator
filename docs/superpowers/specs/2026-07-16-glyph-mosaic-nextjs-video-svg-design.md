# Glyph Mosaic v0.2 — Migração para Next.js + Vídeo→GIF + Export SVG

**Data:** 2026-07-16
**Status:** Aprovado para planejamento

## Contexto

O `glyph-mosaic_20.html` é uma ferramenta single-file (HTML + CSS + JS inline, zero
dependências, zero CDN) que renderiza um "halftone de glifos": carrega uma imagem,
faz downsample para uma grade, e estampa em cada célula um dos 8 glifos do conjunto fixo,
colorizado por uma paleta fixa de 6 hues × 4 tiers. Hoje só aceita **imagem** e exporta
**PNG**.

## Objetivo

1. **Vídeo → GIF:** carregar um vídeo, aplicar o mosaico frame-a-frame, exportar GIF.
2. **Export SVG:** exportar a imagem gerada como SVG vetorial.

Para viabilizar o compartilhamento com o time via link e o uso de bibliotecas npm,
a ferramenta migra de HTML single-file para um **app Next.js deployável na Vercel**.

## Decisões (confirmadas com o usuário)

- **Stack:** Next.js (App Router) + TypeScript, 100% client-side, deploy na Vercel.
- **Motor de render:** portado como **módulo TS puro** (independente de React); React só na UI.
- **Escopo GIF:** trecho curto (trim In/Out) + fps baixo (8/10/12) + **teto de 5s**.
- **Paleta GIF:** **paleta fixa do mosaico** — pré-quantização antes do encode (opção 2a).
- **Encoder GIF:** `gif.js` (npm) rodando em **Web Worker**, com barra de progresso.
- **Escopo SVG:** **vetorial fiel**, sem limite de resolução (exporta sempre).
- **Arquivo/paridade:** paridade total com o v20 + as duas features novas. Bump v0.1 → v0.2.
- **Processamento:** captura de frames não-bloqueante; encode em worker.

## Arquitetura

App Next.js client-side. O coração é um motor de render puro extraído fielmente do
código atual; o React cuida só da UI e do estado.

```
glyph-mosaic/
├── app/
│   ├── layout.tsx
│   ├── page.tsx                   ← monta a UI (client component)
│   └── globals.css                ← o CSS atual, portado 1:1
├── lib/engine/
│   ├── glyphs.ts                  ← GLYPHS + measureGlyphs()
│   ├── palette.ts                 ← PALETTE, DISABLED, ENABLED, snapTier
│   ├── render.ts                  ← renderMosaic(ctx, source, state) — o coração
│   ├── types.ts                   ← MosaicState, RenderResult
│   └── index.ts
├── lib/export/
│   ├── svg.ts                     ← renderMosaicSVG(state, source) → string
│   └── gif/
│       ├── quantize.ts            ← snap de pixels para a paleta fixa
│       ├── capture.ts             ← seek→seeked→render por frame
│       └── encode.ts              ← wrapper de gif.js + worker + progresso
├── components/
│   ├── ControlRail.tsx            ← todos os sliders/presets/segments
│   ├── Stage.tsx                  ← canvas + drag&drop + preview + seletor Imagem|Vídeo
│   ├── VideoPanel.tsx             ← trim in/out, fps, export GIF, progresso
│   └── controls/ (Slider, Segment, Preset, Checkbox)
├── hooks/
│   ├── useMosaicState.ts          ← estado + presets (o objeto S de hoje)
│   └── useRenderLoop.ts           ← rAF schedule → chama o motor
├── public/
├── package.json
└── ... (config Next/TS/Vercel)
```

**Princípio central:** `render.ts` expõe
`renderMosaic(ctx: CanvasRenderingContext2D, source: CanvasImageSource, state: MosaicState): RenderResult`
— função com efeito colateral apenas no canvas passado, sem React nem DOM adicional.
Isso a torna reutilizável para: (a) o preview ao vivo, (b) cada frame do vídeo,
(c) a geração de SVG (que reexecuta a mesma lógica de decisão sem pintar no canvas).

## Feature 1 — Vídeo → GIF

### Fluxo do usuário
1. Seletor **Imagem | Vídeo** no topo do stage. Em "Vídeo", `<input accept="video/*">`
   (+ drag&drop) carrega o arquivo num `<video>` oculto.
2. `VideoPanel`: sliders **trim In/Out** sobre a duração, **fps** (8/10/12), teto de
   duração **5s** (se In→Out exceder, o Out é limitado e avisamos).
3. Ao mover o playhead, o frame atual passa pelo **mesmo motor** — preview ao vivo;
   todos os sliders do mosaico continuam valendo.
4. **Export GIF** → captura frames, encoda, baixa `.gif`.

### Pipeline de captura (assíncrono, não-bloqueante)
```
frames = ceil((out - in) * fps), com clamp de duração ≤ 5s
para cada frame i:
  video.currentTime = in + i/fps      → await 'seeked'
  renderMosaic(offscreenCtx, video, state)
  quantizeToPalette(imageData)         ← snap para a paleta fixa
  gif.addFrame(imageData, { delay: 1000/fps })
```
Fazer *seek → seeked → render* em série mantém a UI responsiva (cada passo cede o
event loop) e evita frames duplicados de vídeos com fps variável.

### Encoding
- `gif.js` (npm) com seu worker próprio. UI mostra progresso via `gif.on('progress')`.
- **Paleta fixa (opção 2a):** como o motor já desenha só com cores de `PALETTE` + fundo
  (≤ 26 cores), pré-quantizamos cada frame para o índice de paleta mais próximo **antes**
  do encode e usamos `quality: 1`. Resultado: cores exatas, sem dithering, sem cintilação
  entre frames, e mais rápido. gif.js atua só como empacotador LZW/GIF89a.

## Feature 2 — Export SVG

`renderMosaicSVG(state, source): string` reexecuta a **mesma passada** do motor (mesmo
sampling, contraste, distance transform, escolha de hue/tier/glifo), emitindo SVG:

- `<defs>`: os 8 paths de glifo definidos **uma vez** como `<path id="g0..g7">`.
- Cada célula tilada = `<rect>` de cor (fill do tier) + `<use href="#gN" transform="...">`
  preto — espelhando `drawMark()`.
- Agrupamento por cor via `<g fill="...">` para reduzir repetição de atributos.
- Fundo = `<rect>` full-canvas branco/preto conforme o modo.

**Vetorial fiel, sem limite de resolução.** Trade-off registrado: em `res=180` são
dezenas de milhares de elementos e o arquivo fica grande; por escolha do usuário, o
botão exporta sempre, sem bloquear nem avisar.

## UI e paridade

- **Paridade total** com o v20: presets, todos os sliders (res, weight, contrast, drops,
  cutout, os 7 de cor, outline + subgrupo), segmentos On black/On white, drag&drop,
  sugestão de preset por análise de alpha, meta (cells/glyphs/density), re-roll,
  **Export PNG** — comportamento idêntico.
- **Adições:** seletor Imagem|Vídeo no stage; **Export SVG** ao lado do Export PNG;
  `VideoPanel` visível só no modo Vídeo.
- CSS portado 1:1 (mesmas variáveis, mesmo visual dark/laranja). Header → v0.2.
- Aviso de placeholder de paleta permanece.

## Testes (Vitest)

- `measureGlyphs()` ordena glifos por cobertura (light→dense).
- `snapTier()` nunca cai num tier desabilitado.
- Determinismo: mesmo `state.seed` + mesma fonte → imageData idêntico (por hash).
- `renderMosaicSVG`: SVG bem-formado; contagem de `<use>` = número de células tiladas.
- `quantizeToPalette`: todo pixel de saída pertence à paleta conhecida.

Smoke manual: `npm run dev`; carregar imagem (paridade PNG); carregar vídeo curto;
exportar GIF e SVG.

## Fora de escopo (v0.2)

- Vídeo inteiro / GIFs longos (limitado a 5s).
- Áudio, edição de vídeo além do trim.
- Quantização automática por frame (descartada em favor da paleta fixa).
- Limite/aviso de resolução no SVG.
- Autenticação, persistência de projetos, backend.
