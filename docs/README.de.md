# PDF Animator

**Aus Dokumenten werden klare visuelle Geschichten.**

[English](../README.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md) · Deutsch · [Français](README.fr.md) · [Español](README.es.md)

Ein lokal arbeitendes Werkzeug für PDF- und Bildimporte, präzise Anmerkungen und kamerageführte Videos. Verfügbar als lokale Webanwendung sowie als native App für macOS und Windows.

## Herunterladen und starten

Wählen Sie Ihr Gerät. **Die Desktop-Apps enthalten alle Laufzeitkomponenten – Node.js, Python, Browser oder FFmpeg müssen nicht separat installiert werden.**

| Gerät | Direkter Download | Start |
|---|---|---|
| **Windows 10/11 · 64 Bit** | **[Windows-Installer (.exe)](https://github.com/YeaBrave/PDF-Animator/releases/latest/download/PDF-Animator-Windows-x64-Setup.exe)** | Installer ausführen und PDF Animator im Startmenü öffnen. |
| **Mac · Apple silicon (M1 / M2 / M3 / M4 / M5…)** | **[Apple-silicon-Version (.dmg)](https://github.com/YeaBrave/PDF-Animator/releases/latest/download/PDF-Animator-macOS-Apple-Silicon.dmg)** | Disk-Image öffnen, App nach Programme ziehen und starten. |
| **Mac · Intel** | **[Intel-Version (.dmg)](https://github.com/YeaBrave/PDF-Animator/releases/latest/download/PDF-Animator-macOS-Intel.dmg)** | Disk-Image öffnen, App nach Programme ziehen und starten. |
| **Web · lokal ausführen** | **[Webversion einrichten](INSTALL.md#web)** | Einmalige Einrichtung; optional durch einen Coding-Agenten. |

Den Mac-Typ finden Sie unter **Apple-Menü → Über diesen Mac**: „Chip: Apple M…“ bedeutet Apple silicon, „Prozessor: Intel…“ bedeutet Intel. [Installationsanleitung](INSTALL.md) · [Alle Downloads](https://github.com/YeaBrave/PDF-Animator/releases/latest)

Hilfreich? [Unterstützen Sie das Projekt mit einem Star ⭐](https://github.com/YeaBrave/PDF-Animator/stargazers).

[![Animierte Produktvorschau](assets/product-overview.gif)](assets/product-demo.mp4)

[Produktfilm ansehen · 64 Sekunden](assets/product-demo.mp4)

### In Bewegung

| Kamerabewegung | Gezielte Anmerkungen | Dokumentanordnung |
|---|---|---|
| ![Kamerabewegung](assets/demo-camera.gif) | ![Gezielte Anmerkungen](assets/demo-highlight.gif) | ![Dokumentanordnung](assets/demo-layout.gif) |

### Der Arbeitsbereich

**English**

![English](assets/workbench.png)

**简体中文**

![简体中文](assets/workbench-zh.png)

Die Sprache lässt sich oben in der App ändern. Der Dokumentinhalt bleibt in seiner Originalsprache.

## Funktionen

- PDF, JPEG, PNG und eigenständige statische SVG gemeinsam importieren und ergänzen. Originale bleiben unverändert.
- 13 Kameravorgaben und seitengebundene Bildausschnitte.
- Hervorhebung, Unterstreichung, Rahmen, Pfeil, Text, bildfüllendes Spotlight und nummerierte Kreise.
- Anmerkungen direkt verschieben; Schriftgröße, Kontur, Linienbreite, Deckkraft und weiche Ränder einstellen.
- Magnetische Zeitleiste: Kanten ändern die vollständige Bewegungsdauer; Ziehen am Clip ordnet Szenen neu. Nachfolgende Clips schließen ohne Lücken an.
- 1080/4K, vier Seitenverhältnisse, 60 fps. H.264 MP4 oder ProRes 4444 MOV mit echtem Alpha.
- Englisch, Chinesisch, Japanisch, Deutsch, Französisch und Spanisch. Neue Installationen starten auf Englisch.

### Transparente Ausgabe zum Kombinieren

| Papierstapel | Dokumentwand |
|---|---|
| ![Papierstapel](assets/alpha-stack.gif) | ![Dokumentwand](assets/alpha-wall.gif) |
| **Journal-Layout** | **Hochformat** |
| ![Journal-Layout](assets/alpha-journal.gif) | ![Hochformat](assets/alpha-portrait.gif) |

Diese GIFs zeigen den tatsächlich exportierten Alphakanal auf verschiedenen Hintergründen – kein Greenscreen und kein eingebranntes Schachbrett. Die GIFs dienen der Vorschau; transparente Videos werden als **ProRes 4444 MOV** exportiert.

## Webversion starten

Voraussetzungen: Node.js 22.22.3 aus der 22.x-Reihe, Chrome/Edge, FFmpeg und ffprobe. Im Quellordner:

~~~sh
npm ci
npm run prepare:assets
npm run build:runtime
npm run build
npm start
~~~

Danach http://127.0.0.1:5201/ öffnen. Der Dienst bleibt lokal und sollte nicht öffentlich erreichbar gemacht werden.

Ein Coding-Agent kann die Installation übernehmen: Er soll README.md, docs/BUILD.md und THIRD_PARTY_NOTICES.md lesen, Voraussetzungen prüfen und die obigen Befehle ausführen. Vorhandene Benutzerdaten dürfen nicht gelöscht werden; am Ende soll der Agent die tatsächlich erreichbare URL melden.

## Das erste Video

1. Dokumente und Bilder importieren, benötigte Seiten auswählen.
2. Seitenkarten für die Einblendungsreihenfolge ziehen.
3. Seite oder Werkzeug anklicken; mit dem Mausrad zoomen, mit der mittleren Taste verschieben.
4. Den tatsächlichen Inhalt markieren. Auswahl in Liste, Vorschau und Zeitleiste bleibt synchron.
5. Clip-Kanten für die Dauer, Clip-Mitte für die Reihenfolge ziehen. Dokumentinhalt wird nicht abgeschnitten.
6. Vorschau prüfen, Qualität, Seitenverhältnis und Zielpfad wählen, exportieren.

Delete/Backspace entfernt die gewählte Anmerkung. Cmd/Ctrl+Z macht rückgängig, Cmd/Ctrl+Shift+Z oder Ctrl+Y stellt wieder her. Textfelder behalten ihre normalen Tastenkürzel. Ein neuer Webimport beginnt einen neuen Verlauf.

## Native Apps und Dokumentation

macOS 13+ für Apple silicon und Intel; Windows 10/11 x64. Die nativen Apps sind keine WebView-Hüllen. Die GPU-Nutzung hängt von Gerät, Treiber und Codec ab; CUDA Toolkit muss nicht installiert werden. ProRes wird auf der CPU komprimiert.

[Anleitung](USER_GUIDE.md) · [Build](BUILD.md) · [Mitwirken](../CONTRIBUTING.md) · [Danksagung](ACKNOWLEDGMENTS.md)

Der eigene Projektcode steht unter [MIT](../LICENSE). Abhängigkeiten behalten ihre Lizenzen; Remotion verwendet insbesondere eine eigene Free/Company-Lizenz. Siehe [Drittanbieterhinweise](../THIRD_PARTY_NOTICES.md).

Maintainer: [YeaBrave](https://github.com/YeaBrave).
