// 銅相場ウィジェット（iOS）
// ホーム画面：小・中サイズ　ロック画面：長方形・1行
// 約30分ごとにデータを確認します（iOS の都合で前後することがあります）。
// データ自体は平日の日中に約2時間おきに更新されます。

import SwiftUI
import WidgetKit

// MARK: - タイムライン

struct CuProvider: TimelineProvider {
    func placeholder(in context: Context) -> CuEntry { .sample }

    func getSnapshot(in context: Context, completion: @escaping (CuEntry) -> Void) {
        if context.isPreview {
            completion(CuMarket.loadCache().map { CuEntry(date: Date(), snapshot: $0, failed: false) } ?? .sample)
            return
        }
        Task { completion(await CuMarket.loadEntry()) }
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<CuEntry>) -> Void) {
        Task {
            let entry = await CuMarket.loadEntry()
            // 取得できたら30分後、失敗したら15分後に再確認
            let minutes = entry.failed ? 15 : 30
            let next = Calendar.current.date(byAdding: .minute, value: minutes, to: Date()) ?? Date().addingTimeInterval(1800)
            completion(Timeline(entries: [entry], policy: .after(next)))
        }
    }
}

// MARK: - 色

private enum Palette {
    static let from = Color(red: 0.14, green: 0.28, blue: 0.42)   // #24476B
    static let to = Color(red: 0.06, green: 0.14, blue: 0.22)     // #0F2338
    static let soft = Color(red: 0.79, green: 0.84, blue: 0.89)   // #C9D6E3
    static let copper = Color(red: 0.91, green: 0.64, blue: 0.48) // #E9A47A
    static let up = Color(red: 0.82, green: 0.19, blue: 0.18)     // #D0312D
    static let down = Color(red: 0.12, green: 0.37, blue: 0.75)   // #1F5FBF
    static let flat = Color(white: 0.35)
}

private func changeText(_ c: Double?) -> String {
    guard let c = c else { return "—" }
    if abs(c) < 0.05 { return "±0" }
    return "\(c > 0 ? "▲" : "▼")\(CuMarket.kg(abs(c)))"
}

private func changeColor(_ c: Double?) -> Color {
    guard let c = c, abs(c) >= 0.05 else { return Palette.flat }
    return c > 0 ? Palette.up : Palette.down
}

// MARK: - 部品

private struct ChangeChip: View {
    let change: Double?
    var body: some View {
        Text(changeText(change))
            .font(.system(size: 11, weight: .bold))
            .monospacedDigit()
            .foregroundStyle(changeColor(change))
            .padding(.horizontal, 7)
            .padding(.vertical, 2)
            .background(Capsule().fill(Color.white))
            .lineLimit(1)
            .minimumScaleFactor(0.7)
    }
}

/// JX建値の1行（紺の背景の上）
private struct JxRow: View {
    let jx: CuJx
    var body: some View {
        HStack(spacing: 3) {
            Text("建値").font(.system(size: 10, weight: .semibold)).foregroundStyle(Palette.copper)
            Text("\(CuMarket.jxKg(jx.price))")
                .font(.system(size: 13, weight: .bold))
                .monospacedDigit()
                .foregroundStyle(.white)
            Text(CuMarket.jxChange(jx.change))
                .font(.system(size: 10, weight: .bold))
                .monospacedDigit()
                .foregroundStyle(jxColor(jx.change))
            Spacer(minLength: 0)
            Text(CuMarket.jxDateLabel(jx.date))
                .font(.system(size: 9))
                .foregroundStyle(Palette.soft)
        }
        .lineLimit(1)
        .minimumScaleFactor(0.7)
    }

    private func jxColor(_ c: Double?) -> Color {
        guard let c = c, c != 0 else { return Palette.soft }
        return c > 0 ? Color(red: 1.0, green: 0.54, blue: 0.50) : Color(red: 0.54, green: 0.71, blue: 1.0)
    }
}

/// 円/kg の推移（折れ線）
private struct Sparkline: View {
    let values: [Double] // 古い順

    var body: some View {
        GeometryReader { geo in
            if values.count >= 2, let lo = values.min(), let hi = values.max() {
                let span = max(hi - lo, 10)
                let minV = lo - span * 0.1
                let maxV = hi + span * 0.1
                let w = geo.size.width
                let h = geo.size.height
                let x = { (i: Int) -> CGFloat in w * CGFloat(i) / CGFloat(values.count - 1) }
                let y = { (v: Double) -> CGFloat in h * CGFloat(1 - (v - minV) / (maxV - minV)) }

                let line = Path { p in
                    p.move(to: CGPoint(x: x(0), y: y(values[0])))
                    for i in 1..<values.count {
                        p.addLine(to: CGPoint(x: x(i), y: y(values[i])))
                    }
                }
                let area = Path { p in
                    p.addPath(line)
                    p.addLine(to: CGPoint(x: w, y: h))
                    p.addLine(to: CGPoint(x: 0, y: h))
                    p.closeSubpath()
                }
                ZStack {
                    area.fill(LinearGradient(colors: [Palette.copper.opacity(0.45), Palette.copper.opacity(0.02)],
                                             startPoint: .top, endPoint: .bottom))
                    line.stroke(Palette.copper, style: StrokeStyle(lineWidth: 1.6, lineJoin: .round))
                    Circle()
                        .fill(Color.white)
                        .frame(width: 6, height: 6)
                        .position(x: x(values.count - 1), y: y(values[values.count - 1]))
                }
            }
        }
    }
}

// MARK: - 本体ビュー

struct CuWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: CuEntry

    var body: some View {
        content
            .containerBackground(for: .widget) {
                switch family {
                case .systemSmall, .systemMedium, .systemLarge, .systemExtraLarge:
                    LinearGradient(colors: [Palette.from, Palette.to], startPoint: .topLeading, endPoint: .bottomTrailing)
                default:
                    Color.clear
                }
            }
    }

    @ViewBuilder private var content: some View {
        switch family {
        case .accessoryInline:
            inline
        case .accessoryRectangular:
            rectangular
        case .systemMedium:
            medium
        default:
            small
        }
    }

    // ---- データなし ----
    private var noData: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text("銅相場").font(.caption2.weight(.semibold)).foregroundStyle(Palette.copper)
            Spacer(minLength: 0)
            Text(entry.failed ? "取得できませんでした" : "取得中…")
                .font(.footnote.weight(.semibold)).foregroundStyle(.white)
            Text("通信環境をご確認ください").font(.caption2).foregroundStyle(Palette.soft)
            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    // ---- 小 ----
    @ViewBuilder private var small: some View {
        if let l = entry.latest {
            VStack(alignment: .leading, spacing: 0) {
                HStack(spacing: 4) {
                    Text("銅相場 COMEX").font(.system(size: 11, weight: .semibold)).foregroundStyle(Palette.copper)
                    Spacer(minLength: 0)
                }
                Spacer(minLength: 2)
                Text(CuMarket.kg(l.jpyPerKg))
                    .font(.system(size: entry.snapshot?.jx == nil ? 32 : 28, weight: .bold, design: .rounded))
                    .monospacedDigit()
                    .foregroundStyle(.white)
                    .lineLimit(1)
                    .minimumScaleFactor(0.55)
                Text("円/kg　$\(String(format: "%.3f", l.usdPerLb))×\(String(format: "%.1f", l.usdJpy))")
                    .font(.system(size: 10))
                    .foregroundStyle(Palette.soft)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
                if let jx = entry.snapshot?.jx {
                    Spacer(minLength: 2)
                    JxRow(jx: jx)
                }
                Spacer(minLength: 2)
                HStack(spacing: 4) {
                    ChangeChip(change: l.change)
                    Spacer(minLength: 0)
                    Text(CuMarket.when(l.at))
                        .font(.system(size: 10))
                        .foregroundStyle(Palette.soft)
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)
                }
            }
        } else {
            noData
        }
    }

    // ---- 中 ----
    @ViewBuilder private var medium: some View {
        if let snap = entry.snapshot {
            HStack(spacing: 14) {
                small.frame(maxWidth: 150)
                VStack(alignment: .trailing, spacing: 4) {
                    HStack(spacing: 4) {
                        Text("直近\(min(snap.history.count, 30))回の推移")
                            .font(.system(size: 10)).foregroundStyle(Palette.soft)
                        Spacer(minLength: 0)
                        if entry.failed {
                            Text("⚠ 前回値").font(.system(size: 10)).foregroundStyle(Palette.soft)
                        } else if CuMarket.ageHours(snap.latest.at) > 30 {
                            Text("市場休み").font(.system(size: 10)).foregroundStyle(Palette.soft)
                        } else {
                            Text(snap.fetchedAt, style: .time).font(.system(size: 10)).foregroundStyle(Palette.soft)
                        }
                    }
                    Sparkline(values: snap.history.prefix(30).reversed().map { $0.jpyPerKg })
                    if let pct = snap.latest.changePct {
                        Text("前日比 \(pct >= 0 ? "+" : "")\(String(format: "%.2f", pct))%")
                            .font(.system(size: 10))
                            .foregroundStyle(Palette.soft)
                            .lineLimit(1)
                    }
                }
                .id(snap.latest.at)
            }
        } else {
            noData
        }
    }

    // ---- ロック画面（長方形）----
    @ViewBuilder private var rectangular: some View {
        if let l = entry.latest {
            VStack(alignment: .leading, spacing: 0) {
                Text("銅相場 \(CuMarket.when(l.at))")
                    .font(.caption2)
                    .widgetAccentable()
                Text("\(CuMarket.kg(l.jpyPerKg))円/kg")
                    .font(.headline)
                    .monospacedDigit()
                    .minimumScaleFactor(0.7)
                if let jx = entry.snapshot?.jx {
                    Text("前日比 \(changeText(l.change))　建値 \(CuMarket.jxKg(jx.price))円")
                        .font(.caption2)
                        .monospacedDigit()
                } else {
                    Text("前日比 \(changeText(l.change))")
                        .font(.caption2)
                        .monospacedDigit()
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        } else {
            Text("銅相場：取得できません").font(.caption)
        }
    }

    // ---- ロック画面（1行）----
    @ViewBuilder private var inline: some View {
        if let l = entry.latest {
            if let jx = entry.snapshot?.jx {
                Text("銅 \(CuMarket.kg(l.jpyPerKg)) 建値 \(CuMarket.jxKg(jx.price))")
            } else {
                Text("銅 \(CuMarket.kg(l.jpyPerKg))円/kg \(changeText(l.change))")
            }
        } else {
            Text("銅相場 —")
        }
    }
}

// MARK: - ウィジェット定義

struct CuMarketWidget: Widget {
    let kind = "CuMarketWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: CuProvider()) { entry in
            CuWidgetView(entry: entry)
        }
        .configurationDisplayName("銅相場（円/kg）")
        .description("COMEXの銅価格をドル円で換算した円/kgと、JX金属の銅建値を表示します。")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular, .accessoryInline])
    }
}

@main
struct CuMarketWidgetBundle: WidgetBundle {
    var body: some Widget {
        CuMarketWidget()
    }
}

#Preview(as: .systemSmall) {
    CuMarketWidget()
} timeline: {
    CuEntry.sample
}
