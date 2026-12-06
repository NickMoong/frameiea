<div align="center">

<img src="../../public/favicon.svg" alt="Frameiea" width="72" height="72" />

# Frameiea

### Convierte tu historia en un storyboard o webtoon — directamente en tu navegador.
**Sin saber dibujar · Sin instalación · Sin registro · 100% gratis y guardado en tu dispositivo**

<br />

[![Abrir Frameiea](https://img.shields.io/badge/LAUNCH_APP-Gratis_%C2%B7_Sin_Registro-2563eb?style=for-the-badge)](https://frameiea.com/)

[![GitHub Stars](https://img.shields.io/github/stars/NickMoong/frameiea?style=flat-square&color=f59e0b)](https://github.com/NickMoong/frameiea/stargazers)
[![Release](https://img.shields.io/github/v/release/NickMoong/frameiea?style=flat-square&color=8b5cf6)](https://github.com/NickMoong/frameiea/releases)
[![CI](https://github.com/NickMoong/frameiea/actions/workflows/ci.yml/badge.svg)](https://github.com/NickMoong/frameiea/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-10b981?style=flat-square)](../../LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-Welcome-3b82f6?style=flat-square)](../../CONTRIBUTING.md)

[English](../../README.md) · [한국어](README.ko.md) · [日本語](README.ja.md) · [简体中文](README.zh-CN.md) · **Español**

[Cómo Funciona](#-cómo-funciona) · [3 Vistas](#-3-vistas) · [5 Formatos](#-5-formatos) · [Atajos](#-atajos-de-teclado) · [Desarrolladores](#-para-desarrolladores)

<br />

<a href="https://frameiea.com/">
  <img src="../screenshots/demo.gif" alt="Demo de Frameiea — Canvas, Board, Scroll, Formatos y Exportación" width="100%" />
</a>

<sub><i>Haz clic para abrir al instante. Tus guiones e imágenes permanecen privados en tu dispositivo.</i></sub>

</div>

---

> **"La historia primero, el dibujo es opcional."** — [Lee nuestra filosofía](../../PHILOSOPHY.md)

Escribe primero tus escenas y diálogos, añade imágenes de referencia o sellos de encuadre, prueba el ritmo como un video y exporta archivos listos para webtoons, Shorts, cine o herramientas de video con IA. Funciona sin conexión (interfaz en **EN · KO · JA · ZH · ES**).

---

## ⚡ Cómo Funciona

| Paso | Qué haces | Qué obtienes |
| :---: | :--- | :--- |
| **1. Escribe** | Pega un guion o añade planos uno por uno | Divide automáticamente diálogos, narración y efectos en viñetas y bocadillos |
| **2. Encuadra** | Pega imágenes (`Ctrl+V`), usa sellos de composición o bocetos rápidos | Vistas sincronizadas **Canvas**, **Board** y **Webtoon Scroll** + reproductor animatic |
| **3. Exporta** | Elige tu formato y exporta con un clic | **PNGs cortados para Webtoon**, **PDF**, **subtítulos `.srt`**, **listas de planos (CSV/MD)** o **prompts de IA** (Midjourney, Kling, Runway, Veo, ComfyUI) |

---

## 🖼 3 Vistas

Cambia de vista en cualquier momento — todos los cambios se sincronizan al instante:

| Canvas *(Flujo de historia)* | Scroll *(Vista Webtoon)* |
| :---: | :---: |
| <img src="../screenshots/canvas.png" alt="Canvas Mode" width="100%" /> | <img src="../screenshots/scroll.png" alt="Scroll Mode" width="100%" /> |
| Organiza escenas libremente y conecta el flujo narrativo. | Previsualiza anchos móviles (`390 / 560 / 720px`) con alertas de corte. |

- **Modo Board** *(demo superior)*: Arrastra y suelta tarjetas para reordenar planos y editar diálogos rápido.
- **Focus Stage (`E` o `Enter`)**: Haz doble clic en cualquier plano para añadir sellos, bocadillos o bocetos sin distracciones.

---

## 🧩 5 Formatos

Escribe tu historia una sola vez y cambia de formato cuando quieras. Las verificaciones integradas detectan errores comunes automáticamente:

| Formato | Relación | Verificaciones integradas |
| :--- | :---: | :--- |
| **Webtoon** | `3:4` | Avisa si textos o planos cruzan líneas de corte vertical |
| **Cine / Video** | `16:9` | Revisa variedad de planos y equilibrio de ritmo |
| **Shorts / Reels** | `9:16` | Revisa gancho de 3 s, duración `<= 60s` y zonas seguras de botones |
| **Carrusel SNS** | `1:1` | Revisa densidad de texto y flujo de diapositivas |
| **Animación** | `4:3` | Encuadre clásico de storyboard y vista previa de tiempos |

*¿Creas con IA?* Define una **Guía de Estilo** y **Notas de Personajes** una sola vez para mantener coherencia en todos los planos al exportar a herramientas de IA.

---

## ⌨️ Atajos de Teclado

<details>
<summary><b>Haz clic para ver los atajos</b> (pulsa <code>?</code> en cualquier momento dentro de la app)</summary>

<br />

| Tecla | Acción | Tecla | Acción |
| :--- | :--- | :--- | :--- |
| `Ctrl/Cmd + K` | Paleta de comandos | `Ctrl/Cmd + Z` | Deshacer (40 pasos) |
| `1 / 2 / 3` | Canvas / Board / Scroll | `Ctrl/Cmd + Shift + Z` | Rehacer |
| `[ / ]` | Mostrar/ocultar esquema o inspector | `Ctrl/Cmd + V` | Pegar imagen del portapapeles |
| `E` / `Enter` | Abrir Focus Stage | `J / K` | Plano siguiente / anterior |
| `V / H / Space` | Seleccionar / Mover / Mantener para mover | `C / F / B / T` | Nuevo plano / Encuadre / Boceto / Bocadillo |
| `Delete` / `Backspace` | Eliminar elemento seleccionado | `?` | Ver atajos |

</details>

---

## 🛠 Para Desarrolladores

<details>
<summary><b>Instalación local, stack tecnológico, scripts y esquema abierto</b></summary>

<br />

```bash
git clone https://github.com/NickMoong/frameiea.git
cd frameiea
npm install
npm run dev
```

![React](https://img.shields.io/badge/React_18-20232A?style=flat-square&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=flat-square&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![Zustand](https://img.shields.io/badge/Zustand-443E38?style=flat-square)
![Zod](https://img.shields.io/badge/Zod-3E67B1?style=flat-square&logo=zod&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-6E9F18?style=flat-square&logo=vitest&logoColor=white)
![Playwright](https://img.shields.io/badge/Playwright-2EAD33?style=flat-square&logo=playwright&logoColor=white)

| Capa | Librerías | Rol |
| :--- | :--- | :--- |
| **UI & Studio Shell** | `react`, `tailwindcss`, `lucide-react` | Diseño de 3 paneles, Focus Stage, i18n EN/KO |
| **Canvas & DnD** | `@xyflow/react`, `@dnd-kit/sortable` | Grafo espacial y reordenamiento de tarjetas |
| **Bocetos** | `perfect-freehand` | Trazos SVG de grosor variable, sellos y flechas |
| **Estado y Almacenamiento** | `zustand`, `idb-keyval` | Persistencia local IndexedDB y Undo/Redo de 40 pasos |
| **Core y Verificación** | `zod`, `jszip`, `vitest`, `@playwright/test` | Validación AUF v2, exportaciones ZIP/SRT/CSV y tests E2E |

```bash
npm run typecheck   # Verificación estricta de TypeScript
npm test            # Tests unitarios con Vitest
npm run build       # Build estático de producción (dist/)
npm run test:e2e    # Tests E2E con Playwright
```

- **Estándar abierto:** Importa y exporta proyectos sin pérdida en **AUF v2 (`.auf.json`)** ([especificación](../AUF_V2_SPEC.md), compatible con [Aether AI](https://nickmoong.com)).
- **Despliegue:** El build estático (`dist/`) se despliega automáticamente vía `.github/workflows/deploy.yml`.

</details>

---

## 📚 Documentación y Licencia

Publicado bajo la [Licencia MIT](../../LICENSE). ¡Se agradecen reportes de errores, ideas y pull requests!

[Philosophy](../../PHILOSOPHY.md) · [AUF v2 Spec](../AUF_V2_SPEC.md) · [Custom Domain](../CUSTOM_DOMAIN.md) · [Contributing](../../CONTRIBUTING.md) · [Changelog](../../CHANGELOG.md) · [Security](../../SECURITY.md) · [Code of Conduct](../../CODE_OF_CONDUCT.md)
