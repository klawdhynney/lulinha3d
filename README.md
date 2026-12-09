# LULINHA 3D — Aventura no Sertão

Jogo 3D estilo *endless runner* desenvolvido com **Vite** e **Babylon.js**, otimizado para celulares (Android/iOS, retrato) com suporte a **PWA (instalável e offline)**.

🔗 **Jogar online (GitHub Pages):** https://klawdhynney.github.io/lulinha3d/

## Estrutura principal

- `index.html`, `vite.config.js` — Entrada web e plugin PWA (`dist/sw.js` pré-cache automático).
- `src/` — Engine Babylon.js, câmera de acompanhamento, terreno 3D do Sertão nordestino, animais articulados com reações por espécie (vacas, jegues, bodes e carcarás), obstáculos regionais, efeitos sonoros locais, visualizador 360° e controlador do Lulinha.
- `public/models/lulinha.glb` — Modelo 3D oficial otimizado (`~24k` triângulos, texturas `1024x1024` / `512x512`, rig com 21 ossos e 5 animações: `Idle`, `Run`, `Jump`, `Slide`, `Fall`).
- `public/icons/`, `public/manifest.webmanifest`, `public/sw.js` — Recursos de PWA.
- `assets_pipeline/` — Scripts Python/Blender (`rig_lulinha_3d.py`, `render_pwa_icons.py`, etc.) e `LULINHA_3D.glb` usados para gerar e animar o personagem.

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

