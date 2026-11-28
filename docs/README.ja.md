# PDF Animator

**文書の要点を、伝わる映像に。**

[English](../README.md) · [简体中文](README.zh-CN.md) · 日本語 · [Deutsch](README.de.md) · [Français](README.fr.md) · [Español](README.es.md)

PDF・画像を読み込み、重要な箇所に注釈を付け、カメラワークを並べて動画にするローカル優先のアプリです。Web版、ネイティブmacOS版、ネイティブWindows版があります。

## ダウンロードして使う

お使いの環境を選んでください。**デスクトップ版は必要な実行部品を同梱。Node.js、Python、ブラウザー、FFmpegを別途インストールする必要はありません。**

| 環境 | ダウンロード | 起動方法 |
|---|---|---|
| **Windows 10/11 · 64ビット** | **[Windowsインストーラー (.exe)](https://github.com/YeaBrave/PDF-Animator/releases/latest/download/PDF-Animator-Windows-x64-Setup.exe)** | インストーラーを実行し、スタートメニューから開きます。 |
| **Mac · Apple silicon（M1 / M2 / M3 / M4 / M5…）** | **[Apple silicon版 (.dmg)](https://github.com/YeaBrave/PDF-Animator/releases/latest/download/PDF-Animator-macOS-Apple-Silicon.dmg)** | ディスクイメージを開き、Applicationsにドラッグして起動します。 |
| **Mac · Intel** | **[Intel版 (.dmg)](https://github.com/YeaBrave/PDF-Animator/releases/latest/download/PDF-Animator-macOS-Intel.dmg)** | ディスクイメージを開き、Applicationsにドラッグして起動します。 |
| **Web · ローカル実行** | **[Web版セットアップ](INSTALL.md#web)** | 初回のみセットアップ。コーディングエージェントにも依頼できます。 |

Macの種類は **Appleメニュー → このMacについて** で確認できます。「チップ：Apple M…」はApple silicon、「プロセッサ：Intel…」はIntelを選択します。 [インストールの詳細](INSTALL.md) · [すべてのダウンロード](https://github.com/YeaBrave/PDF-Animator/releases/latest)

役に立ったら [Star ⭐ でプロジェクトを応援してください](https://github.com/YeaBrave/PDF-Animator/stargazers)。

[![製品アニメーション](assets/product-overview.gif)](assets/product-demo.mp4)

[製品動画を見る · 64秒](assets/product-demo.mp4)

### 動きを見る

| カメラワーク | 注釈の強調 | 文書レイアウト |
|---|---|---|
| ![カメラワーク](assets/demo-camera.gif) | ![注釈の強調](assets/demo-highlight.gif) | ![文書レイアウト](assets/demo-layout.gif) |

### ワークスペース

**English**

![English](assets/workbench.png)

**简体中文**

![简体中文](assets/workbench-zh.png)

画面上部で言語を切り替えられます。読み込んだ文書の言語は変わりません。

## 主な機能

- PDF、JPEG、PNG、自己完結した静的SVGを混在・追加。元ファイルは変更しません。
- 13種類のカメラプリセットと、ページ上の位置に固定されたショット。
- ハイライト、下線、枠、矢印、文字、全画面スポットライト、丸数字。
- ドラッグで注釈を移動。文字サイズ・縁取り、線幅、不透明度、ぼかしを調整。
- マグネティックタイムライン：端をドラッグしてショット全体をリタイミングし、中央をドラッグして並べ替えます。後続ショットは隙間なく追従します。
- 1080/4K、4画角、60fps。H.264 MP4または実際のアルファを含むProRes 4444 MOV。
- 英語・中国語・日本語・ドイツ語・フランス語・スペイン語。初期言語は英語です。

### 透明出力を合成する

| 紙のスタック | 文書ウォール |
|---|---|
| ![紙のスタック](assets/alpha-stack.gif) | ![文書ウォール](assets/alpha-wall.gif) |
| **ジャーナル** | **縦長構図** |
| ![ジャーナル](assets/alpha-journal.gif) | ![縦長構図](assets/alpha-portrait.gif) |

実際のアルファ付き出力を別の背景に重ねたGIFです。グリーンバック合成や焼き込みチェッカーではありません。GIFは表示用のプレビューで、透明書き出しは **ProRes 4444 MOV** です。

## Web版を起動

Node.js 22.22.3（22.x）、Chrome/Edge、FFmpegとffprobeを準備し、ソースフォルダで実行します。

~~~sh
npm ci
npm run prepare:assets
npm run build:runtime
npm run build
npm start
~~~

http://127.0.0.1:5201/ を開きます。サービスを外部ネットワークへ公開しないでください。

コーディングエージェントに任せる場合は、README.md・docs/BUILD.md・THIRD_PARTY_NOTICES.mdを読み、上記コマンドを順番に実行するよう依頼してください。既存のユーザーデータを削除せず、実際に起動したURLを報告するよう指定します。

## 最初の動画

1. 文書と画像をインポートし、使用するページを選択します。
2. ページカードをドラッグして入場順を決めます。
3. ページまたはツールをクリックして編集。ホイールでズーム、中ボタンドラッグで移動します。
4. 実際の内容に注釈を追加します。右側リスト・キャンバス・タイムラインの選択は連動します。
5. ショットの端で長さ、中央で順番を調整します。内容は切り落とされません。
6. プレビューし、品質と画角、保存先を選んで書き出します。

Delete/Backspaceで注釈を削除、Cmd/Ctrl+Zで元に戻す、Cmd/Ctrl+Shift+ZまたはCtrl+Yでやり直します。入力欄では通常の文字編集を維持します。Web版で素材を追加すると新しい履歴が始まります。

## ネイティブ版・ガイド

macOS版はmacOS 13以降、Apple silicon/Intelに対応。Windows版はWindows 10/11 x64向けです。WebViewのラッパーではありません。GPU経路はハードウェア・ドライバー・コーデックに依存し、CUDA Toolkitは不要です。ProRes圧縮はCPUを使用します。

[使い方](USER_GUIDE.md) · [ビルド](BUILD.md) · [貢献](../CONTRIBUTING.md) · [謝辞](ACKNOWLEDGMENTS.md)

本プロジェクト独自のソースは[MIT](../LICENSE)です。依存ライブラリのライセンスは別で、特にRemotionは独自のFree/Companyライセンスです。[第三者の通知](../THIRD_PARTY_NOTICES.md)をご確認ください。

メンテナー：[YeaBrave](https://github.com/YeaBrave)。
