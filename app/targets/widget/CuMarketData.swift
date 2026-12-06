// 銅相場データ（GitHub に置いた data/cu.json）の取得（iOS ウィジェット用）
// アプリ本体の src/market.ts と同じ JSON を読みます。

import Foundation
import WidgetKit

struct CuPoint: Codable, Hashable {
    let at: String      // ISO 日時（価格の時刻）
    let jpyPerKg: Double
    let usdPerLb: Double
    let usdJpy: Double
}

struct CuLatest: Codable {
    let at: String
    let jpyPerKg: Double
    let usdPerLb: Double
    let usdJpy: Double
    let fxDate: String?
    let change: Double?
    let changePct: Double?
}

struct CuFile: Codable {
    let version: Int
    let updatedAt: String?
    let latest: CuLatest?
    let history: [CuPoint]
}

struct CuSnapshot: Codable {
    let latest: CuLatest
    let history: [CuPoint]   // 新しい順（ウィジェットでは最大60件）
    let fetchedAt: Date
}

enum CuMarket {
    private static let cacheKey = "cumarket.snapshot.v1"

    static func fetch() async throws -> CuSnapshot {
        guard !CuConfig.dataURL.contains("YOUR_GITHUB_USER"),
              var comps = URLComponents(string: CuConfig.dataURL) else {
            throw NSError(domain: "CuMarket", code: -2,
                          userInfo: [NSLocalizedDescriptionKey: "データの置き場所が未設定です"])
        }
        comps.queryItems = [URLQueryItem(name: "t", value: String(Int(Date().timeIntervalSince1970 / 60)))]
        var req = URLRequest(url: comps.url!, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 15)
        req.setValue("application/json", forHTTPHeaderField: "Accept")

        let (data, response) = try await URLSession.shared.data(for: req)
        if let http = response as? HTTPURLResponse, http.statusCode != 200 {
            throw NSError(domain: "CuMarket", code: http.statusCode,
                          userInfo: [NSLocalizedDescriptionKey: "HTTP \(http.statusCode)"])
        }
        let file = try JSONDecoder().decode(CuFile.self, from: data)
        guard file.version == 1, let latest = file.latest else {
            throw NSError(domain: "CuMarket", code: -1,
                          userInfo: [NSLocalizedDescriptionKey: "相場データがまだありません"])
        }
        let history = file.history.sorted { $0.at > $1.at }
        return CuSnapshot(latest: latest, history: Array(history.prefix(60)), fetchedAt: Date())
    }

    static func loadCache() -> CuSnapshot? {
        guard let data = UserDefaults.standard.data(forKey: cacheKey) else { return nil }
        return try? JSONDecoder().decode(CuSnapshot.self, from: data)
    }

    static func saveCache(_ snap: CuSnapshot) {
        if let data = try? JSONEncoder().encode(snap) {
            UserDefaults.standard.set(data, forKey: cacheKey)
        }
    }

    /// ネットから取得し、失敗したら前回の保存データを返す
    static func loadEntry() async -> CuEntry {
        do {
            let snap = try await fetch()
            saveCache(snap)
            return CuEntry(date: Date(), snapshot: snap, failed: false)
        } catch {
            return CuEntry(date: Date(), snapshot: loadCache(), failed: true)
        }
    }

    // MARK: - 表示用

    private static let kgFormatter: NumberFormatter = {
        let f = NumberFormatter()
        f.numberStyle = .decimal
        f.locale = Locale(identifier: "ja_JP")
        f.minimumFractionDigits = 1
        f.maximumFractionDigits = 1
        return f
    }()

    /// 1,537.7
    static func kg(_ v: Double) -> String {
        kgFormatter.string(from: NSNumber(value: v)) ?? String(format: "%.1f", v)
    }

    private static func parseISO(_ s: String) -> Date? {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        if let d = f.date(from: s) { return d }
        f.formatOptions = [.withInternetDateTime]
        return f.date(from: s)
    }

    private static let jst = TimeZone(identifier: "Asia/Tokyo")!

    /// 12/3 14:00（日本時間）
    static func when(_ iso: String) -> String {
        guard let d = parseISO(iso) else { return "" }
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = jst
        let c = cal.dateComponents([.month, .day, .hour, .minute], from: d)
        return String(format: "%ld/%ld %ld:%02ld", c.month ?? 0, c.day ?? 0, c.hour ?? 0, c.minute ?? 0)
    }

    /// 価格の時刻から何時間たったか
    static func ageHours(_ iso: String) -> Double {
        guard let d = parseISO(iso) else { return 0 }
        return Date().timeIntervalSince(d) / 3600
    }
}

struct CuEntry: TimelineEntry {
    let date: Date
    let snapshot: CuSnapshot?
    let failed: Bool

    var latest: CuLatest? { snapshot?.latest }

    static let sample: CuEntry = {
        let base = Date()
        let iso = ISO8601DateFormatter()
        let values: [Double] = [1537.7, 1530.2, 1528.0, 1520.4, 1524.9, 1512.3, 1509.8, 1515.5, 1503.1, 1498.6]
        let history = values.enumerated().map { i, v in
            CuPoint(at: iso.string(from: base.addingTimeInterval(Double(-i) * 7200)),
                    jpyPerKg: v, usdPerLb: v / 155.2 * 0.45359237, usdJpy: 155.2)
        }
        let latest = CuLatest(at: history[0].at, jpyPerKg: 1537.7, usdPerLb: 4.4932, usdJpy: 155.2,
                              fxDate: nil, change: 17.3, changePct: 1.14)
        return CuEntry(date: base, snapshot: CuSnapshot(latest: latest, history: history, fetchedAt: base), failed: false)
    }()
}
