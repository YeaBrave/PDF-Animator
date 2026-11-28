# PDF Animator

**Aus Dokumenten werden klare visuelle Geschichten.**

[English](../README.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md) · Deutsch · [Français](README.fr.md) · [Español](README.es.md)

![Echter Arbeitsbereich](assets/workbench.png)

[▶ Product montage · MP4](assets/product-demo.mp4)

Ein lokal arbeitendes Werkzeug für PDF- und Bildimporte, präzise Anmerkungen und kamerageführte Videos. Verfügbar als lokale Webanwendung sowie als native App für macOS und Windows.

## Funktionen

- PDF, JPEG, PNG und eigenständige statische SVG gemeinsam importieren und ergänzen. Originale bleiben unverändert.
- 13 Kameravorgaben und seitengebundene Bildausschnitte.
- Hervorhebung, Unterstreichung, Rahmen, Pfeil, Text, bildfüllendes Spotlight und nummerierte Kreise.
- Anmerkungen direkt verschieben; Schriftgröße, Kontur, Linienbreite, Deckkraft und weiche Ränder einstellen.
- Magnetische Zeitleiste: Kanten ändern die vollständige Bewegungsdauer; Ziehen am Clip ordnet Szenen neu. Nachfolgende Clips schließen ohne Lücken an.
- 1080/4K, vier Seitenverhältnisse, 60 fps. H.264 MP4 oder ProRes 4444 MOV mit echtem Alpha.
- Englisch, Chinesisch, Japanisch, Deutsch, Französisch und Spanisch. Neue Installationen starten auf Englisch.

![Echter Arbeitsablauf](assets/workflow.gif)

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
