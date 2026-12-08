import CryptoKit
import Foundation

enum NativeAppVersion {
    static let current = "0.7.0"
    static let repository = "YeaBrave/PDF-Animator"
    static let endpoint = URL(string: "https://api.github.com/repos/YeaBrave/PDF-Animator/releases/latest")!
    static let manifest = URL(string: "https://github.com/YeaBrave/PDF-Animator/releases/latest/download/latest.json")!
}

struct NativeReleaseVersion: Comparable, Equatable {
    let major: Int, minor: Int, patch: Int
    init?(_ text: String) {
        let bare = text.hasPrefix("v") ? String(text.dropFirst()) : text
        let core = bare
        let parts = core.split(separator: ".", omittingEmptySubsequences: false)
        guard parts.count == 3, parts.allSatisfy({ !$0.isEmpty && $0.allSatisfy({ $0.isASCII && $0.isNumber }) && ($0.count == 1 || $0.first != "0") }),
              let a=Int(parts[0]),let b=Int(parts[1]),let c=Int(parts[2]) else {return nil}
        major=a;minor=b;patch=c
    }
    static func <(a:Self,b:Self)->Bool {
        if a.major != b.major{return a.major<b.major}
        if a.minor != b.minor{return a.minor<b.minor}
        return a.patch<b.patch
    }
}

final class NativeUpdateRedirectPolicy:NSObject,URLSessionTaskDelegate,@unchecked Sendable {
    private let lock=NSLock()
    private var redirects=0
    static func permits(_ url:URL)->Bool {
        guard url.scheme=="https",(url.port==nil || url.port==443),url.user==nil,url.password==nil,url.query==nil,url.fragment==nil else{return false}
        if url.host=="api.github.com" {return url.path=="/repos/\(NativeAppVersion.repository)/releases/latest"}
        // Release archives are served from GitHub's signed CDN hosts; paths there are opaque.
        if url.host=="objects.githubusercontent.com" || url.host=="release-assets.githubusercontent.com" {return true}
        guard url.host=="github.com" else{return false}
        if url.path=="/\(NativeAppVersion.repository)/releases/latest/download/latest.json" {return true}
        if url.path.hasPrefix("/\(NativeAppVersion.repository)/releases/download/") {return true}
        if url.path=="/\(NativeAppVersion.repository)/releases/latest" {return true}
        let prefix="/\(NativeAppVersion.repository)/releases/tag/"
        guard url.path.hasPrefix(prefix) else{return false}
        let tag=String(url.path.dropFirst(prefix.count))
        return tag.hasPrefix("v") && NativeReleaseVersion(tag) != nil
    }
    func urlSession(_ session:URLSession,task:URLSessionTask,willPerformHTTPRedirection response:HTTPURLResponse,
                    newRequest request:URLRequest,completionHandler:@escaping (URLRequest?)->Void){
        lock.lock();redirects+=1;let allowed=redirects<=3;lock.unlock()
        guard allowed,let url=request.url,Self.permits(url) else{completionHandler(nil);return}
        completionHandler(request)
    }
}

struct NativeReleaseUpdate: Equatable, Sendable {
    let version: String
    let releaseURL: URL
    let downloadURL: URL?
    static var architecture: String {
        #if arch(arm64)
        return "Apple-Silicon"
        #else
        return "Intel"
        #endif
    }
    static func parse(_ data: Data,current: String = NativeAppVersion.current,architecture: String = Self.architecture) throws -> Self? {
        struct Asset:Decodable {let name:String;let browser_download_url:String}
        struct Release:Decodable {let tag_name:String;let draft:Bool;let prerelease:Bool;let html_url:String;let assets:[Asset]}
        guard ["Apple-Silicon","Intel"].contains(architecture) else{throw URLError(.badServerResponse)}
        let release=try JSONDecoder().decode(Release.self,from:data)
        guard !release.draft,!release.prerelease,let latest=NativeReleaseVersion(release.tag_name),let installed=NativeReleaseVersion(current),latest>installed else{return nil}
        guard let url=URL(string:release.html_url),url.scheme=="https",url.host=="github.com",(url.port==nil || url.port==443),
              url.path=="/\(NativeAppVersion.repository)/releases/tag/\(release.tag_name)",url.query==nil,url.fragment==nil,url.user==nil,url.password==nil else {throw URLError(.badServerResponse)}
        let name="PDF-Animator-macOS-\(architecture).dmg"
        let asset=release.assets.first{$0.name==name}
        let download=asset.flatMap{URL(string:$0.browser_download_url)}.flatMap { u -> URL? in
            guard u.scheme=="https",u.host=="github.com",(u.port==nil || u.port==443),u.path=="/\(NativeAppVersion.repository)/releases/download/\(release.tag_name)/\(name)",
                  u.query==nil,u.fragment==nil,u.user==nil,u.password==nil else{return nil}
            return u
        }
        return Self(version:release.tag_name.hasPrefix("v") ? String(release.tag_name.dropFirst()):release.tag_name,releaseURL:url,downloadURL:download)
    }
    static func check() async throws -> Self? {
        let configuration=URLSessionConfiguration.ephemeral
        configuration.timeoutIntervalForRequest=8;configuration.timeoutIntervalForResource=8
        let session=URLSession(configuration:configuration,delegate:NativeUpdateRedirectPolicy(),delegateQueue:nil)
        let began=Date()
        defer{session.invalidateAndCancel()}
        do{return try await check(using:session)}
        catch {
            // The public API may be rate-limited; GitHub's Latest redirect does not require an API token.
            let remaining=8-Date().timeIntervalSince(began)
            guard remaining>0.05 else{throw URLError(.timedOut)}
            var request=URLRequest(url:URL(string:"https://github.com/\(NativeAppVersion.repository)/releases/latest")!,cachePolicy:.reloadIgnoringLocalCacheData,timeoutInterval:remaining)
            request.httpMethod="HEAD";request.setValue("PDF-Animator/\(NativeAppVersion.current)",forHTTPHeaderField:"User-Agent")
            let (_,response)=try await session.data(for:request)
            guard let http=response as? HTTPURLResponse,(200...299).contains(http.statusCode),let url=http.url else{throw URLError(.badServerResponse)}
            return try parseLatestRedirect(url)
        }
    }
    static func parseLatestRedirect(_ url:URL,current:String=NativeAppVersion.current,architecture:String=Self.architecture) throws -> Self? {
        let prefix="/\(NativeAppVersion.repository)/releases/tag/"
        guard ["Apple-Silicon","Intel"].contains(architecture),url.scheme=="https",url.host=="github.com",(url.port==nil || url.port==443),
              url.user==nil,url.password==nil,url.query==nil,url.fragment==nil,url.path.hasPrefix(prefix) else{throw URLError(.badServerResponse)}
        let tag=String(url.path.dropFirst(prefix.count))
        guard tag.hasPrefix("v"),let latest=NativeReleaseVersion(tag),let installed=NativeReleaseVersion(current) else{throw URLError(.badServerResponse)}
        guard latest>installed else{return nil}
        let asset="PDF-Animator-macOS-\(architecture).dmg"
        return Self(version:tag.hasPrefix("v") ? String(tag.dropFirst()):tag,releaseURL:url,
            downloadURL:URL(string:"https://github.com/\(NativeAppVersion.repository)/releases/download/\(tag)/\(asset)"))
    }
    static func check(using session:URLSession) async throws -> Self? {
        var request=URLRequest(url:NativeAppVersion.endpoint,cachePolicy:.reloadIgnoringLocalCacheData,timeoutInterval:8)
        request.setValue("application/vnd.github+json",forHTTPHeaderField:"Accept")
        request.setValue("PDF-Animator/\(NativeAppVersion.current)",forHTTPHeaderField:"User-Agent")
        let (data,response)=try await session.data(for:request)
        guard let http=response as? HTTPURLResponse,(200...299).contains(http.statusCode),data.count<=1024*1024 else{throw URLError(.badServerResponse)}
        return try parse(data)
    }
}

enum NativeUpdateState: Equatable {
    case idle,checking,current,unavailable,available(NativeReleaseUpdate)
}

// MARK: - In-app update download

/// The release manifest carries the exact archive, digest and size for this machine.
struct NativeManifestUpdate: Equatable, Sendable {
    let version: String
    let archive: URL
    let sha256: String

    static func check() async throws -> Self? {
        var request = URLRequest(url: NativeAppVersion.manifest, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 8)
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.setValue("PDF-Animator/\(NativeAppVersion.current)", forHTTPHeaderField: "User-Agent")
        let configuration = URLSessionConfiguration.ephemeral
        configuration.timeoutIntervalForRequest = 8
        let session = URLSession(configuration: configuration, delegate: NativeUpdateRedirectPolicy(), delegateQueue: nil)
        defer { session.invalidateAndCancel() }
        let (data, response) = try await session.data(for: request)
        guard let http = response as? HTTPURLResponse, (200...299).contains(http.statusCode), data.count <= 512 * 1024 else {
            throw URLError(.badServerResponse)
        }
        return try parse(data)
    }

    static func parse(_ data: Data, current: String = NativeAppVersion.current, architecture: String = NativeReleaseUpdate.architecture) throws -> Self? {
        struct Asset: Decodable { let url: String; let sha256: String }
        struct Manifest: Decodable { let version: String; let assets: [String: Asset] }
        let manifest = try JSONDecoder().decode(Manifest.self, from: data)
        guard let latest = NativeReleaseVersion(manifest.version), let installed = NativeReleaseVersion(current), latest > installed else { return nil }
        let key = "macos-\(architecture == "Apple-Silicon" ? "arm64" : "intel")"
        guard let asset = manifest.assets[key], asset.sha256.count == 64, asset.sha256.allSatisfy({ $0.isHexDigit }) else {
            throw URLError(.badServerResponse)
        }
        let name = "PDF-Animator-macOS-\(architecture)-\(manifest.version).zip"
        guard let url = URL(string: asset.url), url.scheme == "https", url.host == "github.com", (url.port == nil || url.port == 443),
              url.path == "/YeaBrave/PDF-Animator/releases/download/v\(manifest.version)/\(name)", url.query == nil else {
            throw URLError(.badServerResponse)
        }
        return Self(version: manifest.version, archive: url, sha256: asset.sha256)
    }
}

enum NativeUpdateInstaller {
    static func download(_ url: URL, to destination: URL, progress: @escaping (Double) -> Void) async throws {
        let configuration = URLSessionConfiguration.ephemeral
        configuration.timeoutIntervalForRequest = 30
        configuration.timeoutIntervalForResource = 600
        let session = URLSession(configuration: configuration, delegate: NativeUpdateRedirectPolicy(), delegateQueue: nil)
        defer { session.invalidateAndCancel() }
        let (temporary, response) = try await session.download(from: url)
        guard let http = response as? HTTPURLResponse, (200...299).contains(http.statusCode) else { throw URLError(.badServerResponse) }
        progress(1)
        try? FileManager.default.removeItem(at: destination)
        try FileManager.default.moveItem(at: temporary, to: destination)
    }

    static func verify(_ file: URL, sha256: String) throws {
        let data = try Data(contentsOf: file, options: .mappedIfSafe)
        let digest = SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
        guard digest == sha256.lowercased() else { throw NativeRenderError.verification }
    }

    /// Unpack next to the running bundle, then hand the swap to a detached shell that waits for this
    /// process to exit. A failed copy restores the previous bundle instead of leaving none.
    static func install(_ archive: URL) throws {
        let bundle = URL(fileURLWithPath: Bundle.main.bundlePath)
        let parent = bundle.deletingLastPathComponent()
        guard FileManager.default.isWritableFile(atPath: parent.path) else { throw NativeRenderError.destination }
        let work = FileManager.default.temporaryDirectory.appendingPathComponent("pdf-animator-update-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: work, withIntermediateDirectories: true)
        let unzip = Process()
        unzip.executableURL = URL(fileURLWithPath: "/usr/bin/ditto")
        unzip.arguments = ["-x", "-k", archive.path, work.path]
        try unzip.run()
        unzip.waitUntilExit()
        guard unzip.terminationStatus == 0,
              let source = try FileManager.default.contentsOfDirectory(at: work, includingPropertiesForKeys: nil)
                .first(where: { $0.pathExtension == "app" }) else {
            throw NativeRenderError.verification
        }
        let script = work.appendingPathComponent("apply.sh")
        let body = """
        #!/bin/sh
        set -e
        TARGET="$1"; SOURCE="$2"; PID="$3"
        while kill -0 "$PID" 2>/dev/null; do sleep 0.3; done
        OLD="$TARGET.previous"
        rm -rf "$OLD"
        mv "$TARGET" "$OLD" 2>/dev/null || true
        if /usr/bin/ditto "$SOURCE" "$TARGET"; then
          rm -rf "$OLD"
          /usr/bin/open "$TARGET"
        else
          rm -rf "$TARGET"
          [ -d "$OLD" ] && mv "$OLD" "$TARGET"
          /usr/bin/osascript -e 'display notification "更新失败，已恢复旧版本" with title "PDF Animator"'
        fi
        """
        try body.write(to: script, atomically: true, encoding: .utf8)
        try FileManager.default.setAttributes([.posixPermissions: 0o755], ofItemAtPath: script.path)
        let helper = Process()
        helper.executableURL = URL(fileURLWithPath: "/bin/sh")
        helper.arguments = [script.path, bundle.path, source.path, String(ProcessInfo.processInfo.processIdentifier)]
        helper.standardOutput = FileHandle.nullDevice
        helper.standardError = FileHandle.nullDevice
        try helper.run()
    }
}
