# LULINHA (RUN3D) — Aventura no Sertão

Jogo 3D estilo *endless runner* desenvolvido com **Vite** e **Babylon.js**, otimizado para celulares (Android/iOS, retrato) com suporte a **PWA (instalável e offline)**.

## Estrutura principal

- `index.html`, `vite.config.js` — Entrada web e plugin PWA (`dist/sw.js` pré-cache automático).
- `src/` — Engine Babylon.js, câmera de acompanhamento, pistas do Sertão, obstáculos, controles táteis, áudio/voz, visualizador 360° e controlador do Lulinha.
- `public/models/lulinha.glb` — Modelo 3D oficial A-pose otimizado (`~13.9k` triângulos, texturas `1024x1024` / `512x512`, rig e 6 animações: `Idle`, `Run`, `Jump`, `Slide`, `Fall`, `Celebrate`).
- `public/icons/`, `public/manifest.webmanifest`, `public/sw.js` — Recursos de PWA.
- `assets_pipeline/` — Scripts Python/Blender (`rig_apose_lulinha.py`, `render_pwa_icons.py`, etc.) e referências usadas para gerar e animar o personagem.

## Como rodar em outro PC

```bash
npm install
npm run dev
```

Para gerar a build de produção (com pré-cache offline atualizado):

```bash
npm run build
npm run preview
```
