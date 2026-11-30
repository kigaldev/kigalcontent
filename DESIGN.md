# DESIGN.md — KigalContent

> Especificación visual abierta (estándar Google Labs `DESIGN.md`, Apache-2.0) para **KigalContent**: estudio profesional todo-en-uno de contenido, vídeo 9:16, carruseles 4:5, KigalChat Auto-DM, campañas B2B y analítica de bucle cerrado RMT-A.

---

## Overview

**KigalContent** combina dos superficies visuales acopladas bajo una misma exigencia de precisión editorial y rechazo absoluto al *AI-slop*:

1. **La Interfaz de Producto (`frontend/`) — *Obsidian Liquid Glass Studio*:** Un entorno operativo tipo **Pro NLE** (*Non-Linear Editor*, inspirado en DaVinci Resolve, Linear y herramientas de broadcast en sala oscura) diseñado para sesiones largas de edición de guiones en dos columnas, simulación móvil 9:16 en tiempo real, orquestación Kanban FSM y lectura densa de telemetría sin fatiga ocular.
2. **El Sistema Visual de Marca Social (`@kikegallego_`) — *Criterio e Implementación*:** Las piezas exportadas (carruseles 4:5, portadas de Reels 9:16, miniaturas 16:9 y anuncios B2B) para **Kike Gallego** (`kikegallego.com` · dirección tecnológica para PYMEs de 10–100 empleados en España, y `kigaldev.com` · automatización práctica con IA y herramientas con precio publicado).

### Lectura de Diseño y Diales (`design-taste`)
> *"Reading this as: Pro NLE Content & Media Studio + Editorial B2B Social System for Spanish SMB decision-makers & operators, with a precision dark-room glass language in-app and Swiss high-contrast editorial clarity on social exports."*

- **`DESIGN_VARIANCE`: `3 / 10` en App Studio · `5 / 10` en Piezas Sociales** (rejilla disciplinada y bordes simétricos en interfaz; asimetría focal controlada y aire generoso en portadas/carruseles).
- **`MOTION_INTENSITY`: `4 / 10`** (micro-interacciones físicas `< 280ms` con `ease-out`, GPU-only; cero efectos decorativos gratuitos).
- **`VISUAL_DENSITY`: `7 / 10` en App Studio · `2 / 10` en Piezas Sociales** (alta densidad informativa tipo cabina técnica en la app; **una sola idea por diapositiva** y mucho aire en Instagram/LinkedIn).

---

## Colors

Justificación física de modo oscuro en la aplicación: un editor de vídeo, miniaturas y teleprompter trabaja evaluando contraste real de fotogramas; un lienzo obsidiana profundo (`#050811`, nunca negro puro `#000000`) hace que la vista previa 9:16 y las señales semánticas destaquen sin deslumbrar. Las mezclas dinámicas se calculan siempre con `color-mix(in oklab, ...)` para evitar desviaciones cromáticas en neutros.

```yaml
studio_ui_obsidian_liquid_glass:
  canvas:
    kc_canvas: "#050811"                  # Lienzo base sala oscura (evita #000 puro)
    slate_950: "#020306"
    slate_900: "#07090E"
    slate_850: "#0B0E16"
    slate_800: "#121622"
  glass_surfaces:
    kc_panel: "rgba(13, 19, 34, 0.62)"    # Panel principal esmerilado
    kc_surface: "rgba(18, 26, 46, 0.56)"  # Superficie secundaria / tarjetas
    glass_topbar: "rgba(7, 11, 22, 0.72)"
    glass_drawer: "rgba(8, 13, 25, 0.86)"
    dialog_modal: "rgba(10, 15, 28, 0.92)"
  borders_and_specular:
    kc_border: "rgba(255, 255, 255, 0.09)"
    kc_border_strong: "rgba(255, 255, 255, 0.16)"
    specular_top_inset: "rgba(255, 255, 255, 0.12)"
  typography:
    kc_text: "#F1F5F9"                    # Contraste > 15:1 sobre #050811
    kc_text_muted: "#94A3B8"              # Contraste >= 5.2:1 sobre paneles oscuros
  accents_and_semantics:
    kc_accent: "#38BDF8"                  # Sky/Cyan primario de foco e interacción
    kc_accent_glow: "rgba(56, 189, 248, 0.22)"
    heatmap_0_idle: "rgba(12, 17, 29, 0.45)"
    heatmap_2_mid: "rgba(6, 182, 212, 0.16)"
    heatmap_4_peak: "rgba(16, 185, 129, 0.34)" # Ventana óptima de publicación
    status_warning: "#F59E0B"             # Alertas HITL Tier 2/3 y límites de duración
    status_danger: "#F43F5E"              # Zona prohibida 9:16 o fallo de validación

social_brand_kikegallego:
  lane_criterio_dark:                     # Pilares P1 y P4 (kikegallego.com · "El Mapa")
    background: "#0B0D10"                 # Alternativa difusión Z-Image: "#070B14"
    ink_primary: "#EDEFF1"
    ink_secondary: "#B7BDC5"
    signal_cyan: "#28D9FF"                # Prompt difusión: "#22D3EE" (1 sola señal por slide)
    measured_result: "#4EF4A3"            # Reservado exclusivamente a cifras verificadas
    document_paper: "#F4F4F1"             # Diapositivas tipo tabla o cláusula contractual
  lane_implementacion_light:              # Pilares P2 y P3 (kigaldev.com · sistemas y herramientas)
    background_paper: "#F5F6FA"
    ink_primary: "#141627"
    action_indigo: "#4F46E5"              # CTAs, pasos accionables e indicadores
    action_soft: "#EEF0FF"                # Bloques destacados de resumen
    console_dark: "#0E1020"               # Capturas reales de terminal, prompts o código
```

---

## Typography

Separamos rigurosamente las fuentes de **interfaz de producto** (optimizadas para densidad UI y código en tiempo real) de las fuentes de **marca editorial social** (coherentes con `kikegallego.com` y `kigaldev.com`).

| Contexto | Rol | Familia | Pesos | Reglas de Escala y Uso |
|----------|-----|---------|-------|------------------------|
| **App Studio UI** | Sans UI (`--font-sans`) | **Plus Jakarta Sans** | 400, 500, 600, 700, 800 | Cuerpo `14px–15px` (`line-height: 1.55`), títulos de panel `18px–24px` (`line-height: 1.18`, `text-wrap: balance`). |
| **App Studio UI** | Mono (`--font-mono`) | **JetBrains Mono** | 400, 500, 600, 700 | Timestamps `00:00`, contadores de palabras/segundo, tokens UTM, IDs de assets, estados FSM y JSON/logs. |
| **Social `@kikegallego_`** | Display / Titulares | **Space Grotesk** | 600, 700 | Portadas 4:5 y 9:16. Tracking firme (`-0.02em` a `-0.035em`, nunca menor de `-0.04em`). Máximo 8 palabras en Slide 1; 3–5 palabras en miniatura. |
| **Social `@kikegallego_`** | Cuerpo Editorial | **IBM Plex Sans** | 400, 500, 600 | Máximo 2 líneas de apoyo por diapositiva. Ancho máximo `65ch`. |
| **Social `@kikegallego_`** | Datos y Comandos | **IBM Plex Mono** | 500, 600 | Precios reales (`90.000 €/año`, `20 €/mes`), métricas con fuente y comandos de Claude/terminal. |

---

## Layout

### 1. Arquitectura Espacial del Estudio Web (`frontend/`)
- **Base de espaciado:** Escala estricta de `4px / 8px`.
- **Estructura Pro NLE sin scroll caótico:**
  - `StudioTopBar` fijo superior (`≤ 64px` alto, una sola fila en escritorio) con selector de proyecto, estado de motor IA (`Ollama Local` / `Claude` / `Z-Image GPU`) y acceso rápido a teleprompter.
  - `StudioNavigationDrawer` lateral colapsable con separación clara por fases del ciclo de vida (`Radar & Kanban` → `Script Studio AV` → `Thumbnail & Cover Studio` → `Publicación & HITL` → `KigalChat DM` → `Ads B2B` → `RMT-A Analytics`).
  - **Script Studio en 2/3 + 1/3:** Panel izquierdo/central para el guion técnico de 2 columnas (`Audio` | `Visual + OST`) y visores multicanal; columna derecha fija para el `MobileSafeZoneSimulator` 9:16 interactivo.
- **Breakpoints operativos:** Mobile compacto (`390px`), Tablet vertical (`768px`–`820px`), Laptop estudio (`1024px`–`1280px`), Cabina panorámica NLE (`1440px+`). Áreas táctiles e interactivas siempre **`≥ 44x44 px`**.

### 2. Lienzos y Zonas Seguras de Piezas Sociales
- **Carrusel Editorial Instagram / LinkedIn PDF (`4:5` · `1080 × 1350 px`):** Márgenes laterales simétricos mínimos de `80 px`; al menos un `35%` de aire limpio; monograma **KG** anclado en esquina respetando área de aislamiento.
- **Reels / TikTok / YouTube Shorts (`9:16` · `1080 × 1920 px`):**
  - **Zona prohibida superior (`12%` · `230 px`):** Reservada a cabecera y pestañas de la plataforma.
  - **Zona prohibida inferior (`20%` · `384 px`):** Cubierta por usuario, descripción, audio y barra de interacción.
  - **Encuadre central `4:5` (`1080 × 1350` centrado):** Todo titular de portada debe vivir dentro de esta ventana para no cortarse en el grid del perfil.
- **Miniatura YouTube Horizontal (`16:9` · `1920 × 1080 px`):** Sujeto focal en tercio derecho o izquierdo y zona de penumbra limpia (*dark scrim*) en el tercio opuesto para 3–5 palabras de alto impacto legibles a `150 px` de ancho.

---

## Elevation & Depth

La profundidad en **Obsidian Liquid Glass** comunica jerarquía funcional real (nunca cristal decorativo lavado):

1. **Nivel 0 · `kc-ambient-bg`:** Lienzo `#050811` con tres nebulosas radiales fijas de ultra-baja opacidad (`5%–9%` en cian, índigo suave y verde azulado) que dan lectura física al desenfoque de los paneles superiores.
2. **Nivel 1 · `.glass-column` / `.glass-card`:** `blur(12px–14px)`, borde `rgba(255,255,255,0.08)`, elevación en `:hover` de `-1px` en eje Y con halo focal `--kc-accent-glow`.
3. **Nivel 2 · `.glass-panel` / `.nle-panel`:** `blur(18px) saturate(140%)`, gradiente diagonal sutil (`rgba(255,255,255,0.06)` → `rgba(12,18,34,0.62)`), **reborde especular superior interno** (`inset 0 1px 0 rgba(255,255,255,0.12)`) y sombra profunda `0 20px 44px -18px rgba(0,0,0,0.72)`.
4. **Nivel 3 · `glass-topbar` y `glass-drawer`:** Navegación persistente con `blur(22px–28px) saturate(160%–180%)`.
5. **Nivel 4 · `dialog:modal` nativo:** Capa superior gestionada por el *Top Layer* nativo del navegador (`::backdrop` con `rgba(4,6,12,0.82)` + `blur(8px)`), eliminando guerras de `z-index: 9999`.

---

## Shapes

- **Sistema único de radios:**
  - Contenedores principales (`.glass-panel`, `dialog:modal`): `1rem` (`16px` máximo).
  - Tarjetas internas, inputs y botones de acción: `0.625rem`–`0.75rem` (`10px–12px`).
  - Etiquetas de estado, contadores y filtros (`.glass-pill`): `9999px` (cápsula limpia con borde `1px`).
  - `teleprompter-dialog` a pantalla completa: `0px` (inmersión total sin bordes distractores).
- **Geometría en piezas sociales:** Esquinas rectas o radio técnico mínimo (`4px–8px`) estilo editorial suizo en tablas/bloques de carrusel; **prohibidas** las tarjetas hiper-redondeadas (`28px+`) con sombras difusas genéricas.
- **Integridad del monograma `KG`:** Se inserta exclusivamente desde los SVG oficiales (`kigaldev-monogram.svg` / `kigaldev-monogram-console.svg`); jamás se redibuja, inclina, estira ni anima.

---

## Components

1. **Primitivas Base (`AstryxPrimitives.tsx`):** Envoltorios tipados sobre `@astryxdesign/core` (`AstryxButton`, `AstryxBadge`, `AstryxSwitch`, `AstryxBanner`, `AstryxCard`) armonizados mediante `@layer astryx-base, astryx-theme` en `globals.css`.
2. **Modales y Acordeones Web Nativos:**
   - Todos los modales (`TeleprompterModal`, `MetricoolPostComposerModal`, `CreatorProfileModal`, `BackendStatusModal`, `ScriptExporterModal`) usan `<dialog>` HTML nativo con `overscroll-behavior: contain` y cierre accesible por `Esc`.
   - Los bloques desplegables usan `<details>` + `<summary>` con transición suave en `details::details-content` protegida tras `@media (prefers-reduced-motion: no-preference)`.
3. **Visores Nativos por Plataforma (`script-studio/*PlatformVisor.tsx`):** Previsualizan en vivo el corte exacto de caracteres antes de «ver más» en Instagram (`<125c`), LinkedIn (`<140c`, validando cero links externos en cuerpo), TikTok, YouTube y X.
4. **Estudio de Portadas (`ThumbnailCoverStudio.tsx`) y Motores de Imagen:** Cuatro arquetipos de contraste probado (`Alto Impacto`, `Autoridad Tech`, `Editorial Clean`, `Contraste A vs B`) alimentados por fondos generados con **Z-Image-Turbo** (GPU local Vulkan, sin texto incrustado) o composiciones de **Gemini Nano Banana 2.1** / **GPT Images**, con guía superpuesta de zona segura de Instagram Feed.
5. **Estados de Interacción Completos:** Todo control interactivo define sus 8 estados (`default`, `hover`, `focus-visible` con anillo cian nítido, `active` con `scale(0.97)`, `disabled`, `loading`, `error` vinculado por `aria-describedby`, y `success`).

---

## Do's & Don'ts

### Do's (Obligatorio)
- **Sí** usar exclusivamente `transform` y `opacity` en transiciones UI (`< 280ms`, curva `cubic-bezier(0.23, 1, 0.32, 1)`) y respetar siempre `prefers-reduced-motion`.
- **Sí** exigir en prompts de **Z-Image-Turbo (`z_image`)** escenas físicas en lenguaje natural con `35%–45%` de espacio negativo oscuro (`#070B14`) e iluminación de recorte cian (`#22D3EE`) / ámbar (`#F59E0B`), renderizando el titular en español mediante capa vectorial limpia.
- **Sí** mantener **una sola idea por diapositiva** en carruseles `4:5` (`1080x1350`): Slide 1 `< 8 palabras` → Desarrollo limpio → Penúltima diapositiva guardable (checklist/tabla) → Última diapositiva con un único CTA de palabra clave.
- **Sí** verificar el contraste WCAG AA (`≥ 4.5:1` en cuerpo y placeholders, `≥ 3:1` en titulares grandes) y superar el test de lectura de miniatura a `150 px` de ancho.
- **Sí** usar fotografías y vídeos reales grabados con el móvil cuando aparezca Kike, o metáforas físicas/editoriales sobrias cuando no haya retrato.

### Don'ts (Prohibido — *Zero AI-Slop*)
- **No** usar jamás degradados púrpura/lavanda/magenta de «IA genérica», texto con gradiente arcoíris, bordes laterales gruesos de tarjeta (*side-stripe borders*) ni tarjetas anidadas dentro de tarjetas (*nested cards*).
- **No** pedir nunca a modelos de difusión locales (`z_image`) que escriban párrafos o frases largas en español dentro de la imagen (genera glifos rotos y delata factura automática).
- **No** generar caras humanas sintéticas, robots humanoides, hologramas flotantes ni capturas falsas de facturación.
- **No** colocar subtítulos quemados, titulares ni caras en el `12%` superior ni en el `20%` inferior de un lienzo `9:16`.
- **No** usar rayas largas (`—`), viñetas de emojis (`🚀🔥💡`), promesas financieras sin respaldo ni la fórmula *«No es X, es Y»* en ningún texto de interfaz, diapositiva o pie de publicación.
