# Health & Training Log 歩数検証版

Capacitor 7で個人用・無料β用のWeb画面を再利用する検証用プロジェクトです。Node.js 24（24.13以上）、Python 3、AndroidはJDK 21、iOSはクラウドのmacOS/Xcodeでビルドします。

別々の作業フォルダーで `npm ci` 後、どちらか一方を実行します。ソースは個人用のGitHubコミット 904d1c2 の展開先、または無料β v2.5 の承認済みZIPの展開先を指定します。入力はアプリのファイルのみです。

- 個人用 `node prepare.mjs personal PERSONAL_SNAPSHOT`
- 無料β `node prepare.mjs beta BETA_SNAPSHOT`

個人用 `jp.takkeelab.healthlog.personalpreview`、無料β `jp.takkeelab.healthlog.betapreview` のアプリIDを付けます。検証版は本番のGAS同期から切り離し、架空データを新規保存してください。既存Safariデータの移行は未実装です。

## Android

1. `npx cap add android`
2. `python3 configure-native.py android`
3. `cd android` のあと、Windowsでは `gradlew.bat assembleDebug`、macOS/Linuxでは `./gradlew assembleDebug`。Android SDK 36が必要です。
4. 検証用APKは `android/app/build/outputs/apk/debug/app-debug.apk`。実機へのインストール後、「今日の歩数」から読み取りを許可します。

Health Connect対応状況と歩数の供給元を確認してください。端末内歩数の標準計測の要件はAndroid 14かつSDK Extension 20以上です。別の供給元からHealth Connectへ同期された歩数も日単位で集計します。

## iOS

GitHub ActionsのiOSジョブを使います。Capacitor CLIが初回のパッケージ管理方式を引き継ぐように、Web資産を一時移動してからSPMテンプレートを追加し、戻してから別プロセスで同期します。iOS 17以上を対象とします。クラウドの署名なしビルドはコンパイルの検証用です。実機配布準備は別工程です。

## 実機確認

アプリをロックして持ち歩き、再度開いて標準の健康アプリと当日合計を比較します。スマートウォッチ併用、日付跨ぎ、権限の拒否・撤回、同一端末への個人／β版の導入を確認します。検証用の筋トレ・健康記録を保存し、再起動後に各アプリの記録だけが復元されることも確認します。
