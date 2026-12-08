import Foundation

/// English keys are shared by the controls, menus and native accessibility labels.
enum NativeLanguage: String, CaseIterable, Codable, Sendable, Identifiable {
    case en, zh, ja, de, fr, es
    var id: String { rawValue }
    var name: String {
        switch self {
        case .en: return "English"
        case .zh: return "简体中文"
        case .ja: return "日本語"
        case .de: return "Deutsch"
        case .fr: return "Français"
        case .es: return "Español"
        }
    }
    static var saved: Self {
        let defaults = UserDefaults.standard
        if let forced = ProcessInfo.processInfo.environment["PDF_ANIMATOR_LANGUAGE"], let language = Self(rawValue: forced) { return language }
        if let saved = defaults.string(forKey: "native-language"), let language = Self(rawValue: saved) { return language }
        if let old = defaults.object(forKey: "native-english") as? Bool { return old ? .en : .zh }
        return .en
    }
    func text(_ zh: String, _ en: String) -> String {
        if self == .zh { return zh }
        return english(en)
    }
    func english(_ source: String) -> String {
        if self == .en { return source }
        let index = [.ja, .de, .fr, .es].firstIndex(of: self)
        if let index, let value = Self.messages[source] { return value[index] }
        // Variable labels retain their data while the surrounding label is translated.
        let patterns: [(String, String)] = [
            (#"^View page (\d+)$"#, "View page %@"),
            (#"^Page (\d+)$"#, "Page %@"),
            (#"^Stack order (\d+)$"#, "Stack order %@"),
            (#"^(\d+) focus shots$"#, "%@ focus shots"),
            (#"^Frame (\d+)$"#, "Frame %@"),
            (#"^Cannot read page (\d+)$"#, "Cannot read page %@")
        ]
        if let index {
            for prefix in ["Cannot read source: ", "Encoding failed: "] where source.hasPrefix(prefix) {
                if let value=Self.messages[prefix.trimmingCharacters(in:.whitespaces)] {
                    return value[index] + " " + source.dropFirst(prefix.count)
                }
            }
            for (pattern,key) in patterns {
                let regex = try! NSRegularExpression(pattern: pattern)
                let range = NSRange(source.startIndex..., in: source)
                if let match = regex.firstMatch(in: source, range: range), let valueRange = Range(match.range(at: 1), in: source), let message = Self.messages[key] {
                    return message[index].replacingOccurrences(of: "%@", with: String(source[valueRange]))
                }
            }
        }
        return source
    }
    func error(_ value: Error) -> String {
        let source = value.localizedDescription
        let parts = source.components(separatedBy: " / ")
        if parts.count > 1 { return text(parts[0], parts.dropFirst().joined(separator: " / ")) }
        return english(source)
    }
    static var supportedEnglishKeys: Set<String> { Set(messages.keys) }
    private static let messages: [String:[String]] = {
        let rows = """
About Literature Motion Workspace¦文献動效ワークスペースについて¦Über Literature Motion Workspace¦À propos de Literature Motion Workspace¦Acerca de Literature Motion Workspace
Alpha channel (MOV · ProRes 4444)¦アルファチャンネル（MOV · ProRes 4444）¦Alphakanal (MOV · ProRes 4444)¦Canal alpha (MOV · ProRes 4444)¦Canal alfa (MOV · ProRes 4444)
Arrow¦矢印¦Pfeil¦Flèche¦Flecha
Aspect ratio¦画面比率¦Seitenverhältnis¦Format d’image¦Relación de aspecto
Box¦枠線¦Rahmen¦Cadre¦Marco
Camera preset¦カメラプリセット¦Kameravorlage¦Préréglage caméra¦Preajuste de cámara
Cancel export¦書き出しを中止¦Export abbrechen¦Annuler l’export¦Cancelar exportación
Choose a PDF or images in the sidebar.¦サイドバーからPDFや画像を選択してください。¦PDF oder Bilder in der Seitenleiste auswählen.¦Choisissez un PDF ou des images dans la barre latérale.¦Elige un PDF o imágenes en la barra lateral.
Click to inspect; drag the thumbnail to change stack order¦クリックで原稿を表示、サムネイルをドラッグして順序を変更¦Klicken zum Prüfen; Miniatur zum Umsortieren ziehen¦Cliquer pour inspecter ; faire glisser la vignette pour réordonner¦Haz clic para inspeccionar; arrastra la miniatura para reordenar
Collapsed¦折りたたみ¦Eingeklappt¦Réduit¦Contraído
Color¦色¦Farbe¦Couleur¦Color
Complete or cancel the export before quitting.¦終了する前に書き出しを完了または中止してください。¦Export vor dem Beenden abschließen oder abbrechen.¦Terminez ou annulez l’export avant de quitter.¦Completa o cancela la exportación antes de salir.
Controls¦パラメータ¦Parameter¦Paramètres¦Parámetros
Copy¦コピー¦Kopieren¦Copier¦Copiar
Cut¦切り取り¦Ausschneiden¦Couper¦Cortar
Dark¦ダーク¦Dunkel¦Sombre¦Oscuro
Delete annotation¦注釈を削除¦Anmerkung löschen¦Supprimer l’annotation¦Eliminar anotación
Delete mark¦注釈を削除¦Markierung löschen¦Supprimer la marque¦Eliminar marca
Delete selected annotation¦選択した注釈を削除¦Ausgewählte Anmerkung löschen¦Supprimer l’annotation sélectionnée¦Eliminar anotación seleccionada
Dismiss error¦エラーを閉じる¦Fehlermeldung schließen¦Fermer l’erreur¦Cerrar error
Document composition canvas¦文献コンポジション¦Dokument-Kompositionsfläche¦Composition du document¦Lienzo de composición del documento
Document stack¦文献スタック¦Dokumentstapel¦Pile de documents¦Pila de documentos
Drag a mark to move · Scroll to zoom · Scrub to preview¦注釈をドラッグして移動 · スクロールで拡大 · 再生ヘッドでプレビュー¦Markierung ziehen · Scrollen zum Zoomen · Abspielen zum Prüfen¦Déplacer une marque · Défiler pour zoomer · Parcourir pour prévisualiser¦Arrastra una marca · Desplaza para ampliar · Recorre para previsualizar
Drag edges to change duration · Drag clips to reorder · Auto-snap¦端をドラッグして長さを変更 · クリップをドラッグして並べ替え · 自動吸着¦Ränder für Dauer ziehen · Clips umordnen · Automatisch einrasten¦Tirer les bords pour la durée · Déplacer les plans · Accrochage auto¦Arrastra bordes para duración · Reordena clips · Ajuste automático
Edit¦編集¦Bearbeiten¦Édition¦Editar
Entrance¦入場¦Einblenden¦Entrée¦Entrada
Exit¦退場¦Ausblenden¦Sortie¦Salida
Expanded¦展開済み¦Ausgeklappt¦Développé¦Expandido
Export background¦書き出し背景¦Exporthintergrund¦Fond de l’export¦Fondo de exportación
Export cancelled. Your project was kept and can be exported again.¦書き出しを中止しました。プロジェクトは保持されています。¦Export abgebrochen. Das Projekt bleibt erhalten.¦Export annulé. Le projet est conservé.¦Exportación cancelada. El proyecto se conserva.
Export is still running¦書き出し中です¦Export läuft noch¦Export en cours¦La exportación sigue en curso
Export progress¦書き出しの進行状況¦Exportfortschritt¦Progression de l’export¦Progreso de exportación
Export video¦動画を書き出す¦Video exportieren¦Exporter la vidéo¦Exportar vídeo
Feather¦ぼかし¦Weiche Kante¦Contour progressif¦Suavizado
File¦ファイル¦Datei¦Fichier¦Archivo
First frame¦最初のフレーム¦Erstes Bild¦Première image¦Primer fotograma
Font size¦文字サイズ¦Schriftgröße¦Taille du texte¦Tamaño de texto
Highlight¦ハイライト¦Hervorhebung¦Surlignage¦Resaltado
Hold¦保持¦Halten¦Maintien¦Pausa
Import¦読み込む¦Importieren¦Importer¦Importar
Import PDF/jpeg/png/svg/¦PDF/JPEG/PNG/SVG を読み込む¦PDF/JPEG/PNG/SVG importieren¦Importer PDF/JPEG/PNG/SVG¦Importar PDF/JPEG/PNG/SVG
Import a document to choose and arrange pages.¦文献を読み込んでページを選択・配置します。¦Dokument importieren, Seiten wählen und anordnen.¦Importez un document pour choisir et organiser ses pages.¦Importa un documento para elegir y ordenar páginas.
Import a source to choose camera motion and edit annotations.¦素材を読み込んでカメラと注釈を編集します。¦Quelle importieren, um Kamera und Anmerkungen zu bearbeiten.¦Importez une source pour choisir la caméra et modifier les annotations.¦Importa un recurso para elegir cámara y editar anotaciones.
Keep¦保持¦Behalten¦Conserver¦Conservar
Language¦言語¦Sprache¦Langue¦Idioma
Left edge¦左端¦Linker Rand¦Bord gauche¦Borde izquierdo
Light¦ライト¦Hell¦Clair¦Claro
Literature Motion Workspace¦文献動效ワークスペース¦Literature Motion Workspace¦Atelier d’animation documentaire¦Taller de animación documental
MOV · ProRes 4444 · Alpha¦MOV · ProRes 4444 · アルファ¦MOV · ProRes 4444 · Alpha¦MOV · ProRes 4444 · Alpha¦MOV · ProRes 4444 · Alfa
Magnetic clip track¦マグネティックタイムライン¦Magnetische Clipspur¦Piste magnétique¦Pista magnética
Move¦移動¦Bewegung¦Mouvement¦Movimiento
Move after¦後へ¦Nach hinten¦Déplacer après¦Mover después
Move before¦前へ¦Nach vorne¦Déplacer avant¦Mover antes
No annotations on this page¦このページに注釈はありません¦Keine Anmerkungen auf dieser Seite¦Aucune annotation sur cette page¦No hay anotaciones en esta página
No media imported¦素材がありません¦Keine Medien importiert¦Aucun média importé¦No hay medios importados
Number¦連番¦Nummer¦Numéro¦Número
Opacity¦不透明度¦Deckkraft¦Opacité¦Opacidad
Other pages and shots will remain unchanged.¦他のページとショットは変更されません。¦Andere Seiten und Einstellungen bleiben unverändert.¦Les autres pages et plans restent inchangés.¦Las demás páginas y tomas no cambiarán.
Outline¦縁取り¦Kontur¦Contour¦Contorno
Output¦出力¦Ausgabe¦Sortie¦Salida
Page annotations¦ページの注釈¦Seitenanmerkungen¦Annotations de la page¦Anotaciones de página
Page order¦ページ順¦Seitenfolge¦Ordre des pages¦Orden de páginas
Paste¦貼り付け¦Einfügen¦Coller¦Pegar
Pause¦一時停止¦Pause¦Pause¦Pausa
Play¦再生¦Abspielen¦Lire¦Reproducir
Playhead position¦再生ヘッドの位置¦Abspielposition¦Position de lecture¦Posición de reproducción
Preparing preview¦プレビューを準備中¦Vorschau wird vorbereitet¦Préparation de l’aperçu¦Preparando vista previa
Preview¦プレビュー¦Vorschau¦Aperçu¦Vista previa
Quit Literature Motion Workspace¦ワークスペースを終了¦Literature Motion Workspace beenden¦Quitter l’atelier¦Salir del taller
Ratio¦画面比率¦Format¦Format¦Formato
Reading document…¦文献を読み込み中…¦Dokument wird gelesen…¦Lecture du document…¦Leyendo documento…
Redo¦やり直す¦Wiederholen¦Rétablir¦Rehacer
Remove¦削除¦Entfernen¦Retirer¦Quitar
Remove this page and its annotations?¦このページと注釈を削除しますか？¦Diese Seite mit Anmerkungen entfernen?¦Retirer cette page et ses annotations ?¦¿Quitar esta página y sus anotaciones?
Rendering video¦動画を書き出し中¦Video wird gerendert¦Rendu de la vidéo¦Renderizando vídeo
Resize controls¦パラメータ欄の幅を変更¦Parameterbreite ändern¦Redimensionner les paramètres¦Cambiar ancho de parámetros
Resize page order¦ページ欄の幅を変更¦Seitenleistenbreite ändern¦Redimensionner les pages¦Cambiar ancho de páginas
Resize timeline¦タイムラインの高さを変更¦Zeitleistenhöhe ändern¦Redimensionner la chronologie¦Cambiar alto de la línea de tiempo
Right edge¦右端¦Rechter Rand¦Bord droit¦Borde derecho
Select All¦すべて選択¦Alles auswählen¦Tout sélectionner¦Seleccionar todo
Sequence¦シーケンス¦Sequenz¦Séquence¦Secuencia
Shot timeline¦ショットタイムライン¦Zeitleiste¦Chronologie¦Línea de tiempo
Show rendered file in Finder¦書き出したファイルをFinderで表示¦Gerenderte Datei im Finder zeigen¦Afficher le fichier rendu dans le Finder¦Mostrar archivo renderizado en Finder
Spotlight¦スポットライト¦Spotlicht¦Projecteur¦Foco
Stack order¦スタック順¦Stapelreihenfolge¦Ordre de la pile¦Orden de pila
Stroke width¦縁取り幅¦Konturbreite¦Épaisseur du contour¦Grosor del contorno
Text¦テキスト¦Text¦Texte¦Texto
Text content¦テキスト内容¦Textinhalt¦Contenu du texte¦Contenido del texto
The native draft could not be read. Its file was kept.¦下書きを読み込めませんでした。元のファイルは保持されています。¦Entwurf konnte nicht gelesen werden. Die Datei bleibt erhalten.¦Le brouillon n’a pas pu être lu. Le fichier est conservé.¦No se pudo leer el borrador. El archivo se conserva.
The old draft could not be backed up. It will not be overwritten.¦下書きをバックアップできませんでした。元のファイルは上書きしません。¦Entwurf konnte nicht gesichert werden. Er wird nicht überschrieben.¦Le brouillon n’a pas pu être sauvegardé. Il ne sera pas écrasé.¦No se pudo respaldar el borrador. No se sobrescribirá.
Thumbnail zoom¦サムネイルの拡大率¦Miniaturzoom¦Zoom des vignettes¦Zoom de miniaturas
Thumbnails¦サムネイル¦Miniaturen¦Vignettes¦Miniaturas
Toggle dark and light appearance¦ダーク／ライトを切り替え¦Helles/dunkles Design umschalten¦Changer de thème clair/sombre¦Cambiar tema claro/oscuro
Underline¦下線¦Unterstreichung¦Soulignement¦Subrayado
Undo¦取り消す¦Rückgängig¦Annuler¦Deshacer
Video quality¦動画品質¦Videoqualität¦Qualité vidéo¦Calidad de vídeo
Video saved to the selected location¦選択した場所に動画を保存しました¦Video am gewählten Ort gespeichert¦Vidéo enregistrée à l’emplacement choisi¦Vídeo guardado en la ubicación elegida
Weight¦線幅¦Linienbreite¦Épaisseur¦Grosor
You can use up to 30 focus shots.¦フォーカスショットは最大30個です。¦Bis zu 30 Fokuseinstellungen möglich.¦Vous pouvez utiliser jusqu’à 30 plans ciblés.¦Puedes usar hasta 30 tomas de enfoque.
frames¦フレーム¦Bilder¦images¦fotogramas
View page %@¦%@ページを表示¦Seite %@ anzeigen¦Voir la page %@¦Ver página %@
Page %@¦%@ページ¦Seite %@¦Page %@¦Página %@
Stack order %@¦スタック順 %@¦Stapelreihenfolge %@¦Ordre de pile %@¦Orden de pila %@
%@ focus shots¦%@フォーカスショット¦%@ Fokuseinstellungen¦%@ plans ciblés¦%@ tomas de enfoque
Frame %@¦%@フレーム¦Bild %@¦Image %@¦Fotograma %@
Open source¦オープンソース¦Quellcode¦Code source¦Código abierto
Tools¦注釈ツール¦Werkzeuge¦Outils¦Herramientas
Stack Reveal¦紙スタックの展開¦Stapel enthüllen¦Révélation de la pile¦Revelar pila
Left Stack · Top Clauses¦左スタック · 上段¦Linker Stapel · Oben¦Pile gauche · Haut¦Pila izquierda · Arriba
Right Stack · Rotating Reveal¦右スタック · 回転展開¦Rechter Stapel · Drehung¦Pile droite · Rotation¦Pila derecha · Giro
Left Stack · Lower Focus¦左スタック · 下段¦Linker Stapel · Unten¦Pile gauche · Bas¦Pila izquierda · Abajo
Document Wall · Diagonal Relay¦文献ウォール · 斜めリレー¦Dokumentwand · Diagonal¦Mur documentaire · Diagonale¦Muro documental · Diagonal
Manual · Horizontal Scan¦説明書 · 水平走査¦Handbuch · Horizontal¦Manuel · Balayage horizontal¦Manual · Recorrido horizontal
Narrow Article · Figure Entry¦論文の細列 · 図表へ¦Schmaler Artikel · Abbildung¦Article étroit · Figure¦Artículo estrecho · Figura
Patent Scatter · Uncover¦特許の散開 · 開示¦Patentstreuung · Aufdecken¦Brevets dispersés · Révéler¦Patentes dispersas · Revelar
Manual Collage · Paragraph Push-in¦説明書コラージュ · 段落へ¦Handbuchcollage · Absatz¦Collage de manuel · Paragraphe¦Collage de manual · Párrafo
Medical Records · Four-edge Spread¦記録資料 · 四辺配置¦Akten · Vier Seiten¦Dossiers · Quatre bords¦Expedientes · Cuatro bordes
Horizontal Spread · Figure Close-up¦横資料 · 図表拡大¦Querformat · Detail¦Étalement horizontal · Détail¦Extensión horizontal · Detalle
Journal Array · Central Image¦雑誌配列 · 中央図¦Zeitschriften · Bildmitte¦Grille de revue · Image centrale¦Cuadrícula de revista · Imagen central
Method Stack · Rotating Exit¦手法スタック · 回転退場¦Methodenstapel · Drehender Abgang¦Pile méthodique · Sortie rotative¦Pila de métodos · Salida giratoria
Focused annotation preview¦注釈の拡大プレビュー¦Fokussierte Anmerkungsvorschau¦Aperçu ciblé de l’annotation¦Vista de anotación enfocada
Underline source page¦原稿に下線¦Quellseite unterstreichen¦Souligner la page source¦Subrayar página original
Annotate full page¦原稿に注釈¦Originalseite annotieren¦Annoter la page source¦Anotar página original
Scroll to zoom, middle-drag to pan, Home to fit, Escape to return¦スクロールで拡大、中ドラッグで移動、Homeで全体、Escで戻る¦Scrollen: Zoom · Mitteltaste: Verschieben · Pos1: Einpassen · Esc: Zurück¦Défiler : zoom · Bouton central : déplacer · Début : ajuster · Échap : retour¦Rueda: zoom · Botón central: mover · Inicio: ajustar · Esc: volver
Cannot read source:¦素材を読み込めません：¦Quelle kann nicht gelesen werden:¦Impossible de lire la source :¦No se puede leer el recurso:
Encoding failed:¦エンコード失敗：¦Kodierung fehlgeschlagen:¦Échec de l’encodage :¦Error de codificación:
Cannot read page %@¦%@ページを読み込めません¦Seite %@ kann nicht gelesen werden¦Impossible de lire la page %@¦No se puede leer la página %@
Check page order, marks, and duration (maximum five minutes).¦ページ順、注釈、長さを確認してください（最大5分）。¦Seitenfolge, Markierungen und Dauer prüfen (höchstens fünf Minuten).¦Vérifiez pages, annotations et durée (cinq minutes maximum).¦Revisa páginas, marcas y duración (máximo cinco minutos).
Select a new filename with the matching extension; existing files are not replaced.¦拡張子に合う新しいファイル名を選択してください。既存ファイルは上書きしません。¦Neuen Dateinamen mit passender Endung wählen. Bestehende Dateien bleiben erhalten.¦Choisissez un nouveau nom avec la bonne extension. Les fichiers existants sont conservés.¦Elige un nombre nuevo con la extensión correcta. No se reemplazan archivos existentes.
Encoder did not respond in time.¦エンコーダーが応答しませんでした。¦Zeitüberschreitung beim Encoder.¦Le codeur n’a pas répondu à temps.¦El codificador no respondió a tiempo.
Could not allocate a frame buffer.¦フレームバッファを確保できませんでした。¦Bildpuffer konnte nicht reserviert werden.¦Impossible d’allouer une mémoire d’image.¦No se pudo asignar el búfer de imagen.
Export verification failed; destination was untouched.¦書き出しの検証に失敗しました。保存先は変更されていません。¦Exportprüfung fehlgeschlagen; Zieldatei unverändert.¦Échec de la vérification ; destination inchangée.¦Falló la verificación; el destino no se modificó.
Export cancelled.¦書き出しを中止しました。¦Export abgebrochen.¦Export annulé.¦Exportación cancelada.
Check for updates¦アップデートを確認¦Nach Updates suchen¦Rechercher des mises à jour¦Buscar actualizaciones
Checking for updates…¦アップデートを確認中…¦Updates werden gesucht…¦Recherche de mises à jour…¦Buscando actualizaciones…
You're up to date¦最新バージョンです¦Die App ist aktuell¦L’application est à jour¦La aplicación está actualizada
Update check unavailable; you can keep working.¦更新を確認できません。作業は続けられます。¦Updateprüfung nicht verfügbar; Sie können weiterarbeiten.¦Vérification indisponible ; vous pouvez continuer.¦No se puede comprobar; puedes seguir trabajando.
Update available¦新しいバージョンがあります¦Update verfügbar¦Mise à jour disponible¦Actualización disponible
Download update¦アップデートをダウンロード¦Update herunterladen¦Télécharger la mise à jour¦Descargar actualización
Select all¦すべて選択¦Alles auswählen¦Tout sélectionner¦Seleccionar todo
Invert selection¦選択を反転¦Auswahl umkehren¦Inverser la sélection¦Invertir selección
Delete¦削除¦Löschen¦Supprimer¦Eliminar
Remove selected pages from the library?¦選択したページを素材から削除しますか？¦Ausgewählte Seiten aus der Bibliothek entfernen?¦Retirer les pages sélectionnées de la bibliothèque ?¦¿Quitar las páginas seleccionadas de la biblioteca?
Associated annotations are removed too. You can undo; original files stay unchanged.¦関連する注釈も削除されます。元に戻せます。原本は変更しません。¦Zugehörige Anmerkungen werden ebenfalls entfernt. Rückgängig möglich; Originale bleiben unverändert.¦Les annotations liées seront retirées aussi. Annulation possible ; les originaux restent inchangés.¦También se quitarán sus anotaciones. Puedes deshacerlo; los originales no cambian.
Remove this asset¦この素材を削除¦Dieses Element entfernen¦Retirer cet élément¦Quitar este recurso
Select pages to preview¦プレビューするページを選択¦Seiten für die Vorschau auswählen¦Sélectionnez des pages à prévisualiser¦Selecciona páginas para previsualizar
"""
        var result: [String:[String]] = [:]
        for line in rows.split(separator: "\n") {
            let columns = line.components(separatedBy: "¦")
            precondition(columns.count == 5 && result[columns[0]] == nil)
            result[columns[0]] = Array(columns.dropFirst())
        }
        return result
    }()
}
