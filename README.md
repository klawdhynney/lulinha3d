# PEDRINHO 3D — Aventura no Sertão

Jogo 3D estilo *endless runner* desenvolvido com **Vite** e **Babylon.js**, otimizado para celulares (Android/iOS, retrato) com suporte a **PWA (instalável e offline)**.

🔗 **Jogar online (GitHub Pages):** https://klawdhynney.github.io/lulinha3d/

## Estrutura principal

- `index.html`, `vite.config.js` — Entrada web, metadados PWA e plugin `pwaPrecachePlugin()` (`dist/sw.js` com versão e pré-cache automáticos).
- `src/` — Engine Babylon.js com 4 fases e 80 níveis (`src/progression/StageConfig.js`), climas dinâmicos do Sertão (Manhã, Dia, Tarde, Noite e Chuva), animais e obstáculos 3D (vacas, jegues, bodes, jumento branco, carcarás, tatús, serpentes, aranhas armadeiras e enxame de abelhas), power-ups nordestinos (Leite Forte, Montaria Amiga, Frutas, Acarajé, Chapéu Escudo, Ímã, Caju Turbo 2×, Azeite de Dendê 3×, Pulo Duplo e cachorro amigo Boca-Preta), sistema de Nível/XP + Mochila de benefícios, câmera com *trauma shake*/*FOV boost* e trilha procedural + SFX via Web Audio API.
- `public/models/` — 41 modelos `.glb` otimizados com **Meshopt** e texturas **WebP** (`~6.66 MB` no total), decodificados localmente via `public/meshopt_decoder.js`.
- `public/icons/`, `public/manifest.webmanifest`, `public/sw.js` — Ícones e manifesto PWA.
- `tests/qa-verify.mjs` — Suíte automatizada de verificação QA (`npm test`).
- `assets_pipeline/` — Scripts utilitários usados na geração e rig de personagens/assets.

## Como rodar em outro PC

```bash
npm install
npm run dev
```

Para validar QA e gerar a build de produção (com pré-cache offline atualizado):

```bash
npm test
npm run build
npm run preview
```

