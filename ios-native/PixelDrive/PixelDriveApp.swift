import AVFoundation
import SwiftUI

struct DriveItem: Identifiable, Hashable {
    let id: String
    let name: String
    let uri: String
    let isFolder: Bool
    let size: Int64
    let mime: String

    var isAudio: Bool {
        mime.lowercased().hasPrefix("audio/") ||
        ["mp3", "flac", "wav", "m4a", "aac", "ogg", "opus"].contains((name as NSString).pathExtension.lowercased())
    }

    var isVisualMedia: Bool {
        mime.lowercased().hasPrefix("image/") ||
        mime.lowercased().hasPrefix("video/") ||
        ["jpg", "jpeg", "png", "webp", "heic", "mp4", "mov", "mkv"].contains((name as NSString).pathExtension.lowercased())
    }
}

@main
struct PixelDriveApp: App {
    @AppStorage("pixeldrive_server_url") private var serverURL = ""
    @AppStorage("pixeldrive_token") private var token = ""
    @AppStorage("pixeldrive_email") private var email = ""
    @State private var items: [DriveItem] = []
    @State private var currentURI = "cloudreve://my"
    @State private var activeAudio: DriveItem?
    @State private var player: AVPlayer?
    @State private var isPlaying = false
    @Environment(\.openURL) private var openURL

    var body: some Scene {
        WindowGroup {
            ZStack {
                ambientBackground
                if serverURL.isEmpty {
                    ServerSetupView { url in serverURL = url }
                } else if token.isEmpty {
                    LoginView(serverURL: serverURL, onChangeServer: { serverURL = "" }) { tok, em in
                        token = tok
                        email = em
                    }
                } else {
                    mainTabs
                }
            }
            .task(id: "\(token)|\(currentURI)") {
                if !token.isEmpty { await fetchFiles() }
            }
        }
    }

    private var ambientBackground: some View {
        let pal = activeAudio.map { micaPalette(for: "\($0.id)-\($0.name)") } ?? micaPalettes[0]
        return ZStack {
            Color(.systemBackground).ignoresSafeArea()
            RadialGradient(colors: [pal.primary.opacity(activeAudio == nil ? 0.14 : 0.34), .clear], center: .topLeading, startRadius: 20, endRadius: 520)
                .ignoresSafeArea()
            RadialGradient(colors: [pal.secondary.opacity(activeAudio == nil ? 0.10 : 0.24), .clear], center: .bottomTrailing, startRadius: 20, endRadius: 520)
                .ignoresSafeArea()
        }
        .drawingGroup()
    }

    private var mainTabs: some View {
        TabView {
            fileListView.tabItem { Label("Files", systemImage: "folder") }
            fileListView.onAppear { currentURI = "cloudreve://my?category=image" }.tabItem { Label("Photos", systemImage: "photo") }
            fileListView.onAppear { currentURI = "cloudreve://shared_with_me" }.tabItem { Label("Shared", systemImage: "square.and.arrow.up") }
            Text("Background sync & transfers").tabItem { Label("Tasks", systemImage: "icloud.and.arrow.up") }
            settingsView.tabItem { Label("Settings", systemImage: "gear") }
        }
    }

    private var fileListView: some View {
        NavigationStack {
            VStack(spacing: 0) {
                List(items) { item in
                    HStack(spacing: 12) {
                        if item.isAudio {
                            FlattenedMicaArtworkView(seed: "\(item.id)-\(item.name)", size: 44)
                        } else {
                            Image(systemName: item.isFolder ? "folder.fill" : (item.isVisualMedia ? "photo" : "doc"))
                                .frame(width: 44, height: 44)
                                .background(Color.accentColor.opacity(0.14))
                                .clipShape(RoundedRectangle(cornerRadius: 10))
                        }
                        VStack(alignment: .leading) {
                            Text(item.name).lineLimit(1)
                            Text(item.isFolder ? "Folder" : "\(item.size / 1024) KB")
                                .font(.caption).foregroundStyle(.secondary)
                        }
                        Spacer()
                        if item.isVisualMedia {
                            Button {
                                if let u = URL(string: "pixelsync://open?origin=pixeldrive&fileId=\(item.id)") {
                                    openURL(u)
                                }
                            } label: { Image(systemName: "photo.stack") }
                        }
                        if item.isAudio {
                            Button {
                                if let u = URL(string: "pixelmelody://play?origin=pixeldrive&fileId=\(item.id)") {
                                    openURL(u)
                                }
                            } label: { Image(systemName: "music.note") }
                        }
                    }
                    .listRowBackground(
                        item.isAudio
                            ? LinearGradient(colors: [micaPalette(for: "\(item.id)-\(item.name)").primary.opacity(0.22), .clear], startPoint: .leading, endPoint: .trailing)
                            : LinearGradient(colors: [.clear], startPoint: .leading, endPoint: .trailing)
                    )
                    .contentShape(Rectangle())
                    .onTapGesture {
                        if item.isFolder { currentURI = item.uri }
                        else if item.isAudio { Task { await playAudio(item) } }
                    }
                }
                .listStyle(.plain)

                if let track = activeAudio {
                    let pal = micaPalette(for: "\(track.id)-\(track.name)")
                    HStack(spacing: 10) {
                        FlattenedMicaArtworkView(seed: "\(track.id)-\(track.name)", size: 40)
                        Text(track.name).lineLimit(1).font(.subheadline.weight(.semibold))
                        Spacer()
                        Button {
                            if isPlaying { player?.pause() } else { player?.play() }
                            isPlaying.toggle()
                        } label: {
                            Image(systemName: isPlaying ? "pause.fill" : "play.fill")
                        }
                    }
                    .padding(12)
                    .background(LinearGradient(colors: [pal.primary.opacity(0.26), pal.secondary.opacity(0.14)], startPoint: .leading, endPoint: .trailing))
                }
            }
            .navigationTitle("PixelDrive")
        }
    }

    private var settingsView: some View {
        Form {
            Section("Account") {
                Text(email)
                Text(serverURL).font(.caption).foregroundStyle(.secondary)
            }
            Section("About") {
                Text("Owner: PixelDrive, Anantachitta")
                Text("Version: 4.52.0")
                Text("Rendering: SwiftUI Metal Hardware Accelerated")
            }
            Section {
                Button("Sign out", role: .destructive) { token = "" }
                Button("Switch server", role: .destructive) { token = ""; serverURL = "" }
            }
        }
    }

    private func fetchFiles() async {
        guard let encoded = currentURI.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed),
              let url = URL(string: "\(serverURL)/api/v4/file?uri=\(encoded)&page_size=200") else { return }
        var req = URLRequest(url: url)
        req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        if let (data, _) = try? await URLSession.shared.data(for: req),
           let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
           let d = json["data"] as? [String: Any],
           let files = d["files"] as? [[String: Any]] {
            items = files.map { f in
                let meta = f["metadata"] as? [String: Any]
                return DriveItem(
                    id: "\(f["id"] ?? "")",
                    name: f["name"] as? String ?? "Untitled",
                    uri: f["path"] as? String ?? "cloudreve://my",
                    isFolder: (f["type"] as? Int ?? 0) == 1,
                    size: f["size"] as? Int64 ?? 0,
                    mime: meta?["mime"] as? String ?? ""
                )
            }
        }
    }

    private func playAudio(_ item: DriveItem) async {
        guard let url = URL(string: "\(serverURL)/api/v4/file/url") else { return }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        req.httpBody = try? JSONSerialization.data(withJSONObject: ["uris": [item.uri]])
        if let (data, _) = try? await URLSession.shared.data(for: req),
           let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
           let d = json["data"] as? [String: Any],
           let urls = d["urls"] as? [[String: Any]],
           let stream = urls.first?["url"] as? String,
           let streamURL = URL(string: stream) {
            activeAudio = item
            player = AVPlayer(url: streamURL)
            player?.play()
            isPlaying = true
        }
    }
}

struct ServerSetupView: View {
    @State private var draft = ""
    @State private var err = ""
    let onConnected: (String) -> Void

    var body: some View {
        VStack(spacing: 14) {
            Text("PixelDrive").font(.title2.bold())
            Text("Connect to server").font(.subheadline).foregroundStyle(.secondary)
            TextField("https://your-server.example", text: $draft)
                .textFieldStyle(.roundedBorder)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
            if !err.isEmpty { Text(err).font(.caption).foregroundStyle(.red) }
            Button("Continue") {
                Task {
                    let normalized = draft.trimmingCharacters(in: .whitespacesAndNewlines).trimmingCharacters(in: CharacterSet(charactersIn: "/"))
                    let base = normalized.hasPrefix("http") ? normalized : "https://\(normalized)"
                    guard let pingURL = URL(string: "\(base)/api/v4/site/ping") else { err = "Invalid URL"; return }
                    if let (_, resp) = try? await URLSession.shared.data(from: pingURL),
                       (resp as? HTTPURLResponse)?.statusCode == 200 {
                        onConnected(base)
                    } else {
                        err = "Could not reach /api/v4/site/ping"
                    }
                }
            }
            .buttonStyle(.borderedProminent)
            .frame(maxWidth: .infinity)
        }
        .padding(24)
        .frame(maxWidth: 360)
    }
}

struct LoginView: View {
    let serverURL: String
    let onChangeServer: () -> Void
    let onSignedIn: (String, String) -> Void
    @State private var email = ""
    @State private var password = ""
    @State private var showPassword = false
    @State private var err = ""

    var body: some View {
        VStack(spacing: 12) {
            Text("PixelDrive").font(.title2.bold())
            Text(serverURL).font(.caption).foregroundStyle(.secondary).lineLimit(1)
            TextField("Email", text: $email)
                .textFieldStyle(.roundedBorder)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
            HStack {
                if showPassword {
                    TextField("Password", text: $password)
                } else {
                    SecureField("Password", text: $password)
                }
                Button { showPassword.toggle() } label: {
                    Image(systemName: showPassword ? "eye.slash" : "eye")
                        .foregroundStyle(.primary)
                }
            }
            .padding(8)
            .overlay(RoundedRectangle(cornerRadius: 6).stroke(Color.secondary.opacity(0.3)))
            if !err.isEmpty { Text(err).font(.caption).foregroundStyle(.red) }
            Button("Sign in") {
                Task {
                    guard let url = URL(string: "\(serverURL)/api/v4/session/token") else { return }
                    var req = URLRequest(url: url)
                    req.httpMethod = "POST"
                    req.setValue("application/json", forHTTPHeaderField: "Content-Type")
                    req.httpBody = try? JSONSerialization.data(withJSONObject: ["email": email, "password": password])
                    if let (data, _) = try? await URLSession.shared.data(for: req),
                       let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                       let d = json["data"] as? [String: Any],
                       let tokObj = d["token"] as? [String: Any],
                       let tok = tokObj["access_token"] as? String {
                        onSignedIn(tok, email)
                    } else {
                        err = "Sign-in failed"
                    }
                }
            }
            .buttonStyle(.borderedProminent)
            .frame(maxWidth: .infinity)
            Button("Change server", action: onChangeServer).font(.caption)
        }
        .padding(24)
        .frame(maxWidth: 360)
    }
}
