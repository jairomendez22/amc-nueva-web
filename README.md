# Animal Medical Center · nueva web (frontend)

Vista previa de la nueva portada de **Animal Medical Center**, clínica y farmacia veterinaria en Santa Rosa, El Oro (Ecuador).

- **Vista previa:** https://jairomendez22.github.io/amc-nueva-web/
- **Sitio oficial actual:** https://www.vetanimalmedicalcenter.com

Es un sitio **estático**: HTML, CSS y JavaScript sin framework ni paso de compilación. Todas las librerías están dentro del repo, así que funciona sin npm y sin CDN.

---

## Cómo verlo en tu computadora

```bash
git clone https://github.com/jairomendez22/amc-nueva-web.git
cd amc-nueva-web
python3 -m http.server 8000
# abre http://localhost:8000
```

Hace falta un servidor local, aunque sea el de Python. Si abres `index.html` con doble clic (`file://`), el navegador bloquea los módulos de JavaScript y los archivos JSON.

---

## Estructura de carpetas

```
.
├── index.html               Portada completa (todas las secciones)
├── consulta.html            Páginas de cada servicio
├── cirugia.html
├── ecografia.html
├── hospitalizacion.html
├── laboratorio.html
├── oncologia.html
├── farmacia.html            Catálogo de farmacia
│
├── assets/
│   ├── css/
│   │   ├── base/            Estilos globales, fuentes y piezas comunes a todas las secciones
│   │   ├── componentes/     Piezas reutilizables: cabecera, botones, navegación lateral
│   │   ├── secciones/       Un archivo por sección de la portada
│   │   └── efectos/         Animaciones y fondos decorativos (se pueden apagar sin romper el contenido)
│   ├── js/
│   │   ├── base/            Configuración y utilidades compartidas
│   │   ├── componentes/
│   │   ├── secciones/
│   │   ├── efectos/
│   │   └── vendor/          Librerías de terceros con su licencia (no se editan)
│   ├── img/                 Fotos, agrupadas en subcarpetas por sección
│   ├── video/               Cielo en movimiento del hero (AV1, HEVC y H.264)
│   └── fonts/               Fuentes propias (woff2) con su licencia OFL
│
└── data/
    ├── contenido.json       Textos, horarios y teléfonos editables desde el panel de la clínica
    └── productos.json       Catálogo de farmacia (muestra en la vista previa)
```

**Regla general:** `css/` y `js/` usan las mismas cuatro capas. Para cambiar algo de una sección, sus estilos están en `assets/css/secciones/` y su comportamiento en `assets/js/secciones/`, con el mismo nombre.

---

## Qué archivo controla cada parte

| Parte de la página | CSS | JS |
|---|---|---|
| Estilos globales y subpáginas | `base/styles.css` | `base/config.js` (lee `data/contenido.json`) |
| Fuentes (Fraunces, Inter, Inter Tight) | `base/fuentes-hero.css` | — |
| Base de las secciones (títulos, tarjetas) | `base/secciones-comun.css` | `base/secciones-comun.js` |
| Cabecera de vidrio | `componentes/cabecera-vidrio.css` | `componentes/cabecera-vidrio.js` |
| Botones «burbuja» (la palabra sale y vuelve a entrar al pasar el cursor) | `componentes/boton-burbuja.css` | `componentes/boton-burbuja.js` |
| Navegación lateral (puntos dorados) | `componentes/hilo-secciones.css` | `componentes/hilo-secciones.js` |
| Asistente de chat (subpáginas) | `base/styles.css` | `componentes/asistente.js` |
| **1 · Inicio** (hero) | `secciones/hero-nuevo.css` | `secciones/hero-nuevo.js` |
| **2 · Servicios** | `secciones/servicios-nuevo.css` | `secciones/servicios-nuevo.js` |
| **3 · Farmacia** | `secciones/seccion-farmacia.css` | `secciones/seccion-farmacia.js` |
| **4 · Por qué elegirnos** (pulso) | `secciones/pulso.css` | `secciones/pulso.js` |
| **5 · Nosotros** | `secciones/seccion-nosotros.css` | `secciones/seccion-nosotros.js` |
| **6 · Contacto** (agenda) | `secciones/seccion-contacto.css` | `secciones/seccion-contacto.js` |
| Pie de página | `secciones/seccion-pie.css` | `secciones/pie-amc.js` |
| Catálogo de `farmacia.html` | `secciones/farmacia-nueva.css` | `secciones/catalogo.js` y `secciones/farmacia-nueva.js` |
| Entrada con huella | `efectos/intro-huella.css` | `efectos/intro-huella-inicio.js`, `efectos/intro-huella.js` |
| Seda y partículas de fondo (Three.js) | `efectos/fondo-vivo.css` | `efectos/fondo-vivo.js` → `efectos/fondo-vivo-escena.js` |
| Fondo líquido de Servicios (WebGL) | `efectos/servicios-liquido.css` | `efectos/servicios-liquido.js` |
| Curva de las fotos de Servicios al bajar | `efectos/efecto-velocidad-curva.css` | `efectos/efecto-velocidad-curva.js` |
| Fondos por sección (vitrina, ventanal, calles) | `efectos/fondos-secciones.css` | `efectos/fondos-secciones.js` |

Las rutas de la tabla son relativas a `assets/css/` y `assets/js/`.

---

## Convenciones

- **Caché:** cada `<link>` y `<script>` lleva `?v=N`. Si cambias un CSS o JS, sube ese número en el HTML; si no, el navegador puede seguir usando la copia vieja.
- **Movimiento reducido:** todos los efectos respetan `prefers-reduced-motion`. Con esa opción activa, el contenido queda quieto y completo.
- **Sin JavaScript** la página se lee entera. Los efectos solo se suman encima.
- **Efectos pesados** (WebGL, video, Three.js): se pausan fuera de pantalla y no bloquean el contenido. Cada uno vive en `efectos/` y se puede quitar borrando su `<link>` y su `<script>`.
- **Imágenes:** `webp` con `srcset` y tamaños declarados (`width`/`height`) para que la página no salte al cargar.
- **Estilo de código:** ver `.editorconfig` (UTF-8, LF, 2 espacios). Los comentarios están en español.

---

## Limitaciones de la vista previa

GitHub Pages solo sirve archivos estáticos. Dos partes del sitio real necesitan el servidor de la clínica:

- El catálogo de Farmacia incluye ocho artículos de muestra con fotos locales. El inventario real se genera desde la base de la clínica. Por WhatsApp se consultan cantidades, precio y disponibilidad.
- **Asistente de chat:** responde desde `/api/asistente/chat`. Aquí no hay servidor, así que ofrece WhatsApp en su lugar.

---

## De dónde sale este repo

El código se trabaja en la carpeta `web/` del proyecto principal de la clínica. Este repo es una **copia ordenada y generada** con `preparar-github.sh`, que:

1. toma solo los archivos que usan las 8 páginas;
2. los ordena en estas carpetas y corrige todas las rutas;
3. falla si queda alguna ruta rota.

Si editas algo directamente aquí, pásalo también a `web/`. Si no, la próxima actualización lo reemplaza.

---

## Créditos y licencias

| Librería | Versión | Licencia | Archivo |
|---|---|---|---|
| GSAP (ScrollTrigger, SplitText, Flip, DrawSVG) | 3.15.0 | Licencia estándar de GSAP (gratuita) | `assets/js/vendor/gsap-3.15/` |
| Three.js (solo lo que usa el fondo) | r186 | MIT · `THREE-LICENSE.txt` | `assets/js/vendor/three-fondo.min.js` |
| Fondo líquido (adaptado de Canvas UI) | — | MIT + Commons Clause · `CANVAS-UI-LICENSE.txt` | `assets/js/efectos/servicios-liquido.js` |
| Fraunces, Inter, Inter Tight | — | SIL OFL 1.1 · `*-OFL.txt` | `assets/fonts/hero/` |

Fotos y textos: © Animal Medical Center. No se pueden reutilizar sin permiso.
