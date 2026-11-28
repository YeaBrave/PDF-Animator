# PDF Animator

**Convierte las ideas clave de tus documentos en imágenes claras.**

[English](../README.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · Español

Un espacio de trabajo local para importar PDF e imágenes, marcar lo importante y crear vídeos con movimientos de cámara. Incluye versión web local y aplicaciones nativas para macOS y Windows.

## Descargar y empezar

Elige tu dispositivo. **Las aplicaciones de escritorio incluyen sus componentes; no necesitas instalar Node.js, Python, navegador ni FFmpeg por separado.**

| Dispositivo | Descarga directa | Cómo abrir |
|---|---|---|
| **Windows 10/11 · 64 bits** | **[Instalador de Windows (.exe)](https://github.com/YeaBrave/PDF-Animator/releases/latest/download/PDF-Animator-Windows-x64-Setup.exe)** | Ejecuta el instalador y abre PDF Animator desde el menú Inicio. |
| **Mac · Apple silicon (M1 / M2 / M3 / M4 / M5…)** | **[Versión Apple silicon (.dmg)](https://github.com/YeaBrave/PDF-Animator/releases/latest/download/PDF-Animator-macOS-Apple-Silicon.dmg)** | Abre la imagen de disco, arrastra la app a Aplicaciones y ábrela. |
| **Mac · Intel** | **[Versión Intel (.dmg)](https://github.com/YeaBrave/PDF-Animator/releases/latest/download/PDF-Animator-macOS-Intel.dmg)** | Abre la imagen de disco, arrastra la app a Aplicaciones y ábrela. |
| **Web · ejecución local** | **[Configurar la versión web](INSTALL.md#web)** | Configuración inicial; también puedes pedirla a un agente de programación. |

Comprueba el tipo de Mac en **menú Apple → Acerca de este Mac**: «Chip: Apple M…» es Apple silicon; «Procesador: Intel…» es Intel. [Guía de instalación](INSTALL.md) · [Todas las descargas](https://github.com/YeaBrave/PDF-Animator/releases/latest)

Si te resulta útil, [apoya el proyecto con una Star ⭐](https://github.com/YeaBrave/PDF-Animator/stargazers).

[![Vista animada del producto](assets/product-overview.gif)](assets/product-demo.mp4)

[Ver el vídeo completo · 64 segundos](assets/product-demo.mp4)

### Mira las animaciones

| Movimiento de cámara | Anotaciones de enfoque | Composición de documentos |
|---|---|---|
| ![Movimiento de cámara](assets/demo-camera.gif) | ![Anotaciones de enfoque](assets/demo-highlight.gif) | ![Composición de documentos](assets/demo-layout.gif) |

### El espacio de trabajo

**English**

![English](assets/workbench.png)

**简体中文**

![简体中文](assets/workbench-zh.png)

Cambia el idioma en la parte superior. El documento conserva su idioma original.

## Funciones

- Importa y añade PDF, JPEG, PNG y SVG estáticos autónomos. No modifica los archivos originales.
- 13 preajustes de cámara y planos vinculados a la posición real en cada página.
- Resaltado, subrayado, recuadro, flecha, texto, foco de lienzo completo y círculos numerados.
- Mueve las marcas directamente; ajusta tamaño y contorno del texto, grosor, opacidad y suavizado.
- Línea de tiempo magnética: arrastra los bordes para cambiar la duración del movimiento completo y el centro para reordenar. Los planos siguientes permanecen unidos.
- 1080/4K, cuatro proporciones, 60 fps. H.264 MP4 o ProRes 4444 MOV con alfa real.
- Inglés, chino, japonés, alemán, francés y español. Las instalaciones nuevas comienzan en inglés.

### Salida transparente para componer

| Pila de páginas | Muro de documentos |
|---|---|
| ![Pila de páginas](assets/alpha-stack.gif) | ![Muro de documentos](assets/alpha-wall.gif) |
| **Diseño de revista** | **Composición vertical** |
| ![Diseño de revista](assets/alpha-journal.gif) | ![Composición vertical](assets/alpha-portrait.gif) |

Estos GIF usan el canal alfa realmente exportado sobre fondos diferentes: no es croma verde ni un tablero incrustado. Los GIF son vistas previas; la exportación transparente es **ProRes 4444 MOV**.

## Iniciar la versión web

Necesitas Node.js 22.22.3 de la rama 22.x, Chrome/Edge, FFmpeg y ffprobe. Desde la carpeta del código:

~~~sh
npm ci
npm run prepare:assets
npm run build:runtime
npm run build
npm start
~~~

Abre http://127.0.0.1:5201/. Mantén el servicio en la interfaz local y no lo expongas a Internet.

Puedes pedir a un agente de programación que lea README.md, docs/BUILD.md y THIRD_PARTY_NOTICES.md, compruebe los requisitos y ejecute los comandos. Debe conservar los datos existentes e informar de la URL que realmente se haya iniciado.

## Tu primer vídeo

1. Importa documentos e imágenes y elige las páginas.
2. Arrastra las tarjetas para ordenar su entrada.
3. Haz clic en una página o herramienta; usa la rueda para ampliar y el botón central para desplazar la vista.
4. Marca el contenido real. La selección se sincroniza entre lista, lienzo y línea de tiempo.
5. Arrastra los bordes para cambiar la duración y el cuerpo para reordenar. El contenido no se recorta.
6. Previsualiza, elige calidad, proporción y destino, y exporta.

Delete/Backspace elimina la marca seleccionada. Cmd/Ctrl+Z deshace; Cmd/Ctrl+Shift+Z o Ctrl+Y rehace. Los campos de texto mantienen sus atajos normales. Una importación web nueva inicia un historial nuevo.

## Aplicaciones nativas y documentación

macOS 13+ para Apple silicon e Intel; Windows 10/11 x64. Las versiones nativas no usan una envoltura WebView. La aceleración depende del hardware, controlador y códec. No hace falta CUDA Toolkit; la compresión ProRes utiliza CPU.

[Guía](USER_GUIDE.md) · [Compilación](BUILD.md) · [Contribuir](../CONTRIBUTING.md) · [Agradecimientos](ACKNOWLEDGMENTS.md)

El código propio del proyecto usa [MIT](../LICENSE). Las dependencias conservan sus licencias; Remotion utiliza su licencia Free/Company. Lee los [avisos de terceros](../THIRD_PARTY_NOTICES.md).

Mantenimiento: [YeaBrave](https://github.com/YeaBrave).
