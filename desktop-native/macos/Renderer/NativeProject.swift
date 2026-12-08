import CoreGraphics
import Foundation

enum NativeRatio: String, Codable, CaseIterable, Sendable {
    case landscape = "16:9", portrait = "9:16", classic = "4:3", classicPortrait = "3:4"
    var index: Int32 { Self.allCases.firstIndex(of: self).map(Int32.init) ?? 0 }
}
enum NativeQuality: String, Codable, CaseIterable, Sendable { case hd = "1080p", uhd = "4K" }
enum NativeBackground: String, Codable, CaseIterable, Sendable { case transparent, light, dark }
enum NativeMarkKind: String, Codable, CaseIterable, Sendable {
    case highlight, underline, box, arrow, text, spotlight, number
    var code: Int32 { Int32(Self.allCases.firstIndex(of: self)!) }
    var hasStroke: Bool { [.underline, .box, .arrow].contains(self) }
    var color: UInt32 {
        switch self {
        case .highlight: return 0xFFE14C
        case .spotlight: return 0x000000
        case .text: return 0x20372F
        case .number: return 0x29896E
        default: return 0xEF4444
        }
    }
}

struct NativeMark: Codable, Equatable, Sendable {
    var page: Int
    var rect: CGRect
    var kind: NativeMarkKind
    var color: UInt32
    var opacity: Double
    var thickness: Double
    var text: String?
    var fontScale: Double?
    var strokeColor: UInt32?
    var strokeWidth: Double?
    var feather: Double?
    var safeFontScale: CGFloat { CGFloat(min(4,max(0.25,fontScale ?? 1))) }
    var safeStrokeWidth: CGFloat { CGFloat(min(12,max(0,strokeWidth ?? 0))) / 1000 }

    func translated(dx:CGFloat,dy:CGFloat) -> NativeMark {
        var result=self
        let x = max(-rect.minX,min(1-rect.maxX,dx)), y = max(-rect.minY,min(1-rect.maxY,dy))
        result.rect=rect.offsetBy(dx:x,dy:y)
        result.arrowStart=arrowStart.map { .init(x:min(1,max(0,$0.x+x)),y:min(1,max(0,$0.y+y))) }
        result.arrowEnd=arrowEnd.map { .init(x:min(1,max(0,$0.x+x)),y:min(1,max(0,$0.y+y))) }
        return result
    }
    var number: Int?
    var arrowStart: CGPoint?
    var arrowEnd: CGPoint?
    var start: Int?
    var move: Int
    var hold: Int
    init(page: Int, rect: CGRect, kind: NativeMarkKind, color: UInt32? = nil,
         opacity: Double = 0.55, thickness: Double = 0.006, start: Int? = nil,
         move: Int = 54, hold: Int = 30) {
        self.page = page; self.rect = rect; self.kind = kind
        self.color = color ?? kind.color
        self.opacity = opacity; self.thickness = thickness; self.start = start
        self.move = move; self.hold = hold
    }
}

struct NativeProject: Codable, Equatable, Sendable {
    var pages: [Int] = []
    var removedPages: [Int]?
    var preset: Int = 0
    var marks: [NativeMark] = []
    var ratio: NativeRatio = .landscape
    var quality: NativeQuality = .hd
    var background: NativeBackground = .transparent
    var introFrames: Int?
    var outroFrames: Int?
    /// Optional so documents written before 0.7 still decode.
    var instantFocus: Bool?

    var frameCount: Int { max(1, withCore(ratios: []) { Int(la_duration($0)) }) }
    var intro: Int { withCore(ratios: []) { Int(la_intro($0)) } }
    func markStart(_ index: Int) -> Int {
        guard marks.indices.contains(index) else { return intro }
        return withCore(ratios: []) { Int(la_mark_start($0, Int32(clamping: index))) }
    }

    var contentEnd: Int { marks.indices.last.map{markStart($0)+marks[$0].move+marks[$0].hold} ?? intro }
    var outroLength:Int { max(1,frameCount-contentEnd) }
    enum Segment: Equatable {case intro, shot(Int), outro}
    mutating func resize(_ segment: Segment, left:Bool, delta:Int) {
        let adjustment=left ? -delta:delta
        switch segment {
        case .intro: introFrames=min(1800,max(1,intro+adjustment))
        case .outro: outroFrames=min(1800,max(1,outroLength+adjustment))
        case let .shot(i):
            guard marks.indices.contains(i) else{return}
            let m=marks[i],length=m.move+m.hold
            let newLength=min(660,max(48,length+adjustment))
            marks[i].start=nil
            let move=max(48,newLength-360,min(300,newLength,Int((Double(m.move)*Double(newLength)/Double(max(1,length))).rounded())))
            marks[i].move=move; marks[i].hold=newLength-move
        }
    }
    func validate(pageCount: Int) throws {
        guard Set(removedPages ?? []).count == (removedPages ?? []).count, (removedPages ?? []).allSatisfy({ (1...pageCount).contains($0) }), Set(removedPages ?? []).isDisjoint(with: pages), (0...1800).contains(introFrames ?? 0), (0...1800).contains(outroFrames ?? 0), !pages.isEmpty, pages.allSatisfy({ (1...pageCount).contains($0) }), Set(pages).count == pages.count,
              (0..<13).contains(preset), (1...18000).contains(frameCount) else { throw NativeRenderError.project }
        let selected = Set(pages)
        guard marks.count <= 3000, marks.allSatisfy({ mark in
            let r = mark.rect
            let arrowSafe = [mark.arrowStart, mark.arrowEnd].compactMap { $0 }.allSatisfy {
                $0.x.isFinite && $0.y.isFinite && (0...1).contains($0.x) && (0...1).contains($0.y)
            }
            return arrowSafe && (0.25...4).contains(mark.fontScale ?? 1) && (0...12).contains(mark.strokeWidth ?? 0) && (0...40).contains(mark.feather ?? 12) && (mark.text?.count ?? 0) <= 512 && (mark.number ?? 1) > 0 && selected.contains(mark.page) && r.origin.x.isFinite && r.origin.y.isFinite &&
                r.width.isFinite && r.height.isFinite && r.width > 0 && r.height > 0 &&
                r.minX >= 0 && r.minY >= 0 && r.maxX <= 1.000001 && r.maxY <= 1.000001 &&
                mark.opacity.isFinite && (0...1).contains(mark.opacity) && mark.thickness.isFinite &&
                mark.thickness > 0 && mark.thickness <= 0.1 && (1...18000).contains(mark.move) &&
                (0...18000).contains(mark.hold) && (0...18000).contains(mark.start ?? 0)
        }) else { throw NativeRenderError.project }
    }

    func withCore<T>(ratios: [Float], _ use: (UnsafePointer<LAProject>) -> T) -> T {
        let pageIndices = pages.map { Int32(clamping: $0 <= 0 ? -1 : $0 - 1) }
        let coreMarks = marks.map { m in
            LAMark(page: Int32(clamping: m.page <= 0 ? -1 : m.page - 1),
                   start: Int32(clamping: m.start ?? 0), lift: Int32(clamping: m.move),
                   hold: Int32(clamping: m.hold), kind: m.kind.code,
                   rect: LARect(x: Float(m.rect.origin.x), y: Float(m.rect.origin.y),
                                w: Float(m.rect.width), h: Float(m.rect.height)),
                   color: ((m.color & 0xFFFFFF) << 8) | 0xFF,
                   opacity: Float(m.opacity), thickness: Float(m.thickness * 1000))
        }
        return pageIndices.withUnsafeBufferPointer { pages in
            ratios.withUnsafeBufferPointer { ratios in
                coreMarks.withUnsafeBufferPointer { marks in
                    var project = LAProject(pages: pages.baseAddress, page_count: Int32(clamping: pages.count),
                        ratios: ratios.baseAddress, ratio_count: Int32(clamping: ratios.count),
                        marks: marks.baseAddress, mark_count: Int32(clamping: marks.count), preset: Int32(clamping: preset),
                        aspect: ratio.index, uhd: quality == .uhd ? 1 : 0,intro_frames:Int32(clamping:introFrames ?? 0),outro_frames:Int32(clamping:outroFrames ?? 0),focus_cut:instantFocus == true ? 1 : 0)
                    return withUnsafePointer(to: &project, use)
                }
            }
        }
    }
}

enum NativeRenderError: LocalizedError {
    case invalidDocument(String), unreadablePage(Int), project, destination, busy
    case allocation, codec(String), verification, cancelled

    var errorDescription: String? {
        switch self {
        case .invalidDocument(let name): return "无法读取素材：\(name) / Cannot read source: \(name)"
        case .unreadablePage(let page): return "无法读取第 \(page) 页 / Cannot read page \(page)"
        case .project: return "检查页序、标注和时长（最多五分钟）。 / Check page order, marks, and duration (maximum five minutes)."
        case .destination: return "请选择正确格式的新文件名；不会覆盖已有文件。 / Select a new filename with the matching extension; existing files are not replaced."
        case .busy: return "编码等待超时。 / Encoder did not respond in time."
        case .allocation: return "无法分配画面缓冲。 / Could not allocate a frame buffer."
        case .codec(let reason): return "编码失败 / Encoding failed: \(reason)"
        case .verification: return "成片校验失败，未写入目标。 / Export verification failed; destination was untouched."
        case .cancelled: return "已取消导出。 / Export cancelled."
        }
    }
}
