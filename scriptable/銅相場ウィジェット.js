// 銅相場ウィジェット（iPhone 用・Scriptable アプリで動かします）
// COMEX銅を円/kgに換算した相場と、JX金属の銅建値を表示します。
// Apple Developer Program（有料）に入らずに、iPhone のホーム画面に銅相場を出すための方法です。
// 使い方は README の「iPhone を無料で使う（Scriptable）」を見てください。

// ▼ データの置き場所（自分の GitHub ユーザー名に書き換える）
const DATA_URL = "https://raw.githubusercontent.com/ykmmrn7030a1021-source/cu-market/main/data/cu.json";

const C = {
  from: new Color("#24476B"),
  to: new Color("#0F2338"),
  white: Color.white(),
  soft: new Color("#C9D6E3"),
  copper: new Color("#E9A47A"),
  up: new Color("#FF8A80"),
  down: new Color("#8AB4FF"),
};

const fm = FileManager.local();
const cachePath = fm.joinPath(fm.documentsDirectory(), "cu-market-cache.json");

function kg(v) {
  return v.toLocaleString("ja-JP", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

function when(iso) {
  const d = new Date(new Date(iso).getTime() + 9 * 3600 * 1000);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}

async function load() {
  try {
    const req = new Request(`${DATA_URL}?t=${Math.floor(Date.now() / 60000)}`);
    req.timeoutInterval = 15;
    const json = await req.loadJSON();
    if (!json || !json.latest) throw new Error("データがまだありません");
    fm.writeString(cachePath, JSON.stringify(json));
    return { data: json, failed: false };
  } catch (e) {
    const data = fm.fileExists(cachePath) ? JSON.parse(fm.readString(cachePath)) : null;
    return { data, failed: true };
  }
}

function build({ data, failed }) {
  const w = new ListWidget();
  const g = new LinearGradient();
  g.colors = [C.from, C.to];
  g.locations = [0, 1];
  g.startPoint = new Point(0, 0);
  g.endPoint = new Point(1, 1);
  w.backgroundGradient = g;
  w.setPadding(12, 14, 12, 14);
  w.url = "https://metalcharts.org";
  // 30分後に更新を依頼（実際のタイミングは iOS が決めます）
  w.refreshAfterDate = new Date(Date.now() + 30 * 60 * 1000);

  const head = w.addText("銅相場 COMEX");
  head.font = Font.semiboldSystemFont(11);
  head.textColor = C.copper;

  if (!data || !data.latest) {
    w.addSpacer();
    const t = w.addText(failed ? "取得できませんでした" : "取得中…");
    t.font = Font.semiboldSystemFont(13);
    t.textColor = C.white;
    w.addSpacer();
    return w;
  }

  const l = data.latest;
  w.addSpacer(4);
  const price = w.addText(kg(l.jpyPerKg));
  price.font = Font.boldRoundedSystemFont(data.jx ? 26 : 30);
  price.textColor = C.white;
  price.minimumScaleFactor = 0.6;
  price.lineLimit = 1;

  const unit = w.addText(`円/kg　$${l.usdPerLb.toFixed(3)}×${l.usdJpy.toFixed(1)}`);
  unit.font = Font.systemFont(10);
  unit.textColor = C.soft;
  unit.minimumScaleFactor = 0.7;
  unit.lineLimit = 1;

  // JX金属の銅建値（円/kg）
  const jx = data.jx;
  if (jx && jx.price) {
    w.addSpacer(3);
    const jr = w.addStack();
    jr.centerAlignContent();
    const jl = jr.addText("建値 ");
    jl.font = Font.semiboldSystemFont(10);
    jl.textColor = C.copper;
    const jv = jr.addText(Math.round(jx.price / 1000).toLocaleString("ja-JP"));
    jv.font = Font.boldSystemFont(13);
    jv.textColor = C.white;
    const jc = jx.change;
    if (jc !== null && jc !== undefined) {
      const jt = jr.addText(jc === 0 ? " ±0" : ` ${jc > 0 ? "▲" : "▼"}${Math.round(Math.abs(jc) / 1000).toLocaleString("ja-JP")}`);
      jt.font = Font.boldSystemFont(10);
      jt.textColor = jc > 0 ? C.up : jc < 0 ? C.down : C.soft;
    }
    jr.addSpacer();
    const today = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
    const [, jm, jd] = jx.date.split("-").map(Number);
    const jdt = jr.addText(jx.date === today ? "本日改定" : `${jm}/${jd}改定`);
    jdt.font = Font.systemFont(9);
    jdt.textColor = jx.date === today ? C.copper : C.soft;
  }

  w.addSpacer();
  const row = w.addStack();
  row.centerAlignContent();
  const c = l.change;
  const chg = row.addText(c === null || c === undefined ? "前日比 —" : Math.abs(c) < 0.05 ? "±0" : `${c > 0 ? "▲" : "▼"}${kg(Math.abs(c))}`);
  chg.font = Font.boldSystemFont(11);
  chg.textColor = c > 0 ? C.up : c < 0 ? C.down : C.soft;
  row.addSpacer();
  const at = row.addText(failed ? "⚠ 前回値" : when(l.at));
  at.font = Font.systemFont(10);
  at.textColor = C.soft;

  const credit = w.addText("Metal prices by MetalCharts / 建値：JX金属");
  credit.font = Font.systemFont(7);
  credit.textColor = C.soft;
  return w;
}

const widget = build(await load());
if (config.runsInWidget) {
  Script.setWidget(widget);
} else {
  await widget.presentSmall();
}
Script.complete();
