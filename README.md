# 銅相場アプリ（円/kg）

COMEX（ニューヨーク）の銅価格を、ドル円レートで**円/kg**に換算してスマホに表示するアプリです。**JX金属の電気銅建値**も同じ画面・ウィジェットで見られます。ホーム画面ウィジェットに対応しています。社内の数人で使うことを想定しています。

![アプリ画面](docs/app.png)
![ウィジェット](docs/widgets.png)

## しくみ

```
MetalCharts（銅価格＋為替）   JX金属「銅建値」ページ
   │                              │
   └──── 平日の日本時間 8〜20時に1時間おき＋土曜朝（GitHub Actions が取得）
   ▼
GitHub リポジトリの data/cu.json（円/kgを計算して履歴・建値と一緒に保存）
   │
   ▼
スマホのアプリ・ウィジェット（このJSONを読むだけ）
```

- **計算式**：円/kg ＝ COMEX銅（USD/ポンド）× ドル円 ÷ 0.45359237（1ポンドあたりのkg）
- **前日比**：日本時間で前の日の最後の値との差です。
- **JX建値**：JX金属の公表ページ（https://www.jx-nmm.com/cuprice/ ）から最新の改定日・建値・前回比と、直近60回の改定履歴を読み取ります。円/kg は 建値（円/トン）÷1,000 です。改定当日は「本日改定」と表示します。
- **為替**：欧州中央銀行（ECB）の参考レートです。1日1回の更新なので、日中の為替の動きは反映されません。
- **費用**：0円です。MetalCharts の無料枠は月200回までです。GitHub は混雑時に予定の実行を飛ばすことがあるため、予定は1時間おきに多めに入れ、COMEX の取得回数はその月の経過日数に応じて配分しています（月185回まで。手動実行の分を残しています）。JX建値の確認は回数に数えないので、毎回行います。
- スマホから MetalCharts に直接アクセスしないので、APIキーがスマホに入ることはありません。人数が増えても取得回数は増えません。

> COMEX換算の円/kgは、LMEの価格やJX金属の銅建値とは一致しません。相場の方向感をつかむための目安です。アプリには参考として「建値 − 相場」の差も表示します。

---

## 初期設定（1回だけ）

### 1. MetalCharts の APIキーを取る（無料）
1. https://metalcharts.org にアクセスして無料アカウントを作ります（カード登録は不要です）。
2. 管理画面（API console）で APIキーを発行します。`mc_live_` で始まる文字列です。

### 2. GitHub にリポジトリを作る
1. GitHub で新しいリポジトリを作ります。名前は `cu-market` がおすすめです。
   **Public（公開）**にしてください。スマホは認証なしでデータを読むため、公開リポジトリが必要です。公開されるのは銅価格と為替の数字だけです。
2. このフォルダの中身（`app/node_modules` は除く）をすべてアップロードします。
   GitHub の画面で「Add file → Upload files」にフォルダをドラッグすれば大丈夫です。`.github` フォルダも忘れずに入れてください。

### 3. APIキーを登録して、取得を動かす
1. リポジトリの「Settings → Secrets and variables → Actions → New repository secret」を開きます。
   - Name：`METALCHARTS_API_KEY`
   - Secret：手順1のAPIキー
2. 「Actions」タブ →「銅相場の取得」→「Run workflow」を押します。
3. 1分ほどで緑のチェックが付き、`data/cu.json` に最初の値が入ります。
   - 赤い×が付いて「Permission」や「403」と出る場合は、「Settings → Actions → General」の一番下にある「Workflow permissions」を「Read and write permissions」にして Save し、もう一度 Run workflow を押します。

### 4. アプリにデータの置き場所を設定する
PCの `app` フォルダで PowerShell を開き、次を実行します（`<ユーザー名>` は GitHub のユーザー名）。
```powershell
npm ci
npm run setup -- <ユーザー名> cu-market jp.co.yourcompany.cumarket
```
- 3つ目の値はアプリの識別名です。世界で重複しない名前にします（英小文字・数字・ピリオド）。前に作った銅建値アプリとは別の名前にしてください。
- アプリ（`src/config.ts`）、iPhoneウィジェット（`targets/widget/Config.swift`）、Scriptable用スクリプトの3か所が書き換わります。

---

## Android に入れる（無料）
```powershell
npx eas-cli@latest login
npx eas-cli@latest init
npx eas-cli@latest build -p android --profile preview
```
- `init` では、銅建値アプリとは別の新しいプロジェクトとして登録します。
- 10〜20分で、ダウンロード用のURLとQRコードが表示されます。各スマホでそのURLを開き、APKをインストールします。「提供元不明のアプリ」の許可を求められたら、ブラウザに許可します。
- **ウィジェットの置き方**：ホーム画面の空いている所を長押し →「ウィジェット」→「銅相場」→「銅相場（円/kg）」をドラッグします。
- ウィジェットは約30分ごとに自動で更新されます。「↻」をタップするとその場で更新します。

## iPhone に入れる

### A. 無料で使う（Scriptable）… おすすめ
Apple Developer Program（年額99米ドル）に入らずにホーム画面へ出す方法です。アプリ本体の画面（グラフ・履歴）は使えませんが、ウィジェットは使えます。
1. App Store で無料アプリ「**Scriptable**」を入れます。
2. `scriptable/銅相場ウィジェット.js` の中身をコピーします（手順4で書き換わったもの）。
3. Scriptable を開き、右上の「＋」→ 中身を貼り付け → 上部の名前を「銅相場」にして「Done」を押します。
4. ホーム画面を長押し →「＋」→「Scriptable」→ 小サイズを追加します。
5. 追加したウィジェットを長押し →「ウィジェットを編集」→「Script」で「銅相場」を選びます。

### B. アプリとして入れる（有料）
Apple Developer Program への加入が必要です。手順は銅建値アプリと同じです（社内配布 Ad Hoc）。
```powershell
npx eas-cli@latest device:create
npx eas-cli@latest build -p ios --profile preview
```
- ホーム画面の小・中サイズと、ロック画面（長方形・1行）のウィジェットがあります。
- iPhone用ウィジェットのコード（Swift）は、ここではビルドして確かめられていません。初回のビルドでエラーが出たら、内容を教えてください。

---

## よくある質問

**Q. いつの値が出ていますか？**
平日の日本時間 8〜20時の毎時23分ごろと、土曜の朝7時23分ごろ（金曜のニューヨーク市場の終値）に取得を予定しています。GitHub の都合で遅れたり、飛ばされたりすることがあります。COMEX は月の配分に応じて約2時間おき、JX建値は毎回確認します。画面とウィジェットには「何時時点の値か」「何日の改定か」を表示しています。

**Q. 週末や祝日は？**
市場が休みの間は、最後の値をそのまま表示します。価格の時刻から30時間以上たっている場合は、アプリに「市場休み・前回値」と表示されます。

**Q. 取得が止まった**
- GitHub の「Actions」で赤い×が付いていないか確認します。失敗すると、GitHub から登録メールアドレスにお知らせが届きます。
- 「401」と出る場合は、APIキーが間違っているか失効しています。手順3の Secret を登録し直します。
- 「429」と出る場合は、月の上限に達しています。毎月1日の朝9時（日本時間）に再開します。
- リポジトリに60日間動きがないと、GitHub が自動取得を止めることがあります（取得のたびに更新されるので、通常は起きません）。止まった場合は「Actions」→「銅相場の取得」→「Enable workflow」を押します。

**Q. もっと頻繁に更新したい**
MetalCharts の有料プラン（Starter：月9ドル、月10,000回まで）にすると、10分おき程度まで増やせます。その場合は `server/lib.mjs` の `MONTHLY_LIMIT` と `MONTHLY_BUDGET`、`.github/workflows/fetch.yml` の取得時刻を変更します。

**Q. JX建値だけ古いまま／取得に失敗したと通知が来た**
JX金属のページの体裁が変わった可能性があります。「Actions」の失敗したログに「JX建値：」で始まる理由が出ます。COMEX の方は失敗しても更新を続けます（逆も同じ）。

**Q. 出典の表示について**
MetalCharts の無料枠では、データを表示するときに MetalCharts へのリンク表示が求められています。アプリの画面下部と Scriptable ウィジェットに「Metal prices by MetalCharts」を入れてあります。

---

## フォルダ構成

```
.github/workflows/fetch.yml   定期取得（GitHub Actions）
server/fetch.mjs              取得スクリプト（APIキーは環境変数から）
server/lib.mjs                円/kg換算・前日比・履歴・回数管理
server/jx.mjs                 JX金属の銅建値ページの読み取り
server/test/                  テスト（node --test server/test/*.test.mjs）と建値ページの抜粋
data/cu.json                  取得結果（アプリが読むファイル）
app/                          スマホアプリ（Expo SDK 58）
  App.tsx                     アプリ画面
  src/market.ts               データの読み込みと表示用の整形
  src/widget/                 Android ウィジェット
  targets/widget/             iPhone ウィジェット（SwiftUI）
  scripts/setup.mjs           初期設定（データの置き場所・識別名）
  tests/                      テスト（npm test）
scriptable/                   iPhone 用の無料ウィジェット（Scriptable）
docs/                         画面見本（見本データ）
```
