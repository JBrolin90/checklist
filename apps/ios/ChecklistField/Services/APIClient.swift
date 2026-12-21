import Foundation

struct APIError: LocalizedError, Sendable {
    let status: Int
    let message: String

    var errorDescription: String? { message }
}

private struct ErrorEnvelope: Decodable {
    let message: String?
    let error: String?
}

private struct EmptyResponse: Decodable {}

actor APIClient {
    private var baseUrl: String
    private var accessToken: String?
    private var refreshToken: String?
    private var locale: SupportedLocale = .en
    private var refreshTask: Task<Bool, Never>?
    private let session: URLSession
    private let decoder = JSONDecoder()
    private let encoder = JSONEncoder()
    private var onTokensUpdated: @Sendable (String, String) async -> Void
    private var onAuthExpired: @Sendable () async -> Void

    init(
        baseUrl: String = ServerConfigStore.defaultApiBaseUrl,
        session: URLSession = .shared,
        onTokensUpdated: @escaping @Sendable (String, String) async -> Void = { _, _ in },
        onAuthExpired: @escaping @Sendable () async -> Void = {}
    ) {
        self.baseUrl = baseUrl.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        self.session = session
        self.onTokensUpdated = onTokensUpdated
        self.onAuthExpired = onAuthExpired
    }

    func setAuthHandlers(
        onTokensUpdated: @escaping @Sendable (String, String) async -> Void,
        onAuthExpired: @escaping @Sendable () async -> Void
    ) {
        self.onTokensUpdated = onTokensUpdated
        self.onAuthExpired = onAuthExpired
    }

    func getBaseUrl() -> String { baseUrl }
    func getAccessToken() -> String? { accessToken }
    func getLocale() -> SupportedLocale { locale }
    func setBaseUrl(_ url: String) {
        baseUrl = url.trimmingCharacters(in: .whitespacesAndNewlines)
            .trimmingCharacters(in: CharacterSet(charactersIn: "/"))
    }
    func setLocale(_ next: SupportedLocale) { locale = next }
    func setTokens(accessToken: String?, refreshToken: String?) {
        self.accessToken = accessToken
        self.refreshToken = refreshToken
    }

    private func buildURL(_ path: String, includeLang: Bool) throws -> URL {
        let clean = path.hasPrefix("/") ? path : "/\(path)"
        let separator = clean.contains("?") ? "&" : "?"
        let full = includeLang ? "\(baseUrl)\(clean)\(separator)lang=\(locale.rawValue)" : "\(baseUrl)\(clean)"
        guard let url = URL(string: full) else {
            throw APIError(status: 0, message: "Invalid server URL")
        }
        return url
    }

    private func tryRefresh() async -> Bool {
        if let existing = refreshTask {
            return await existing.value
        }
        guard let currentRefresh = refreshToken else { return false }
        let task = Task<Bool, Never> {
            guard let url = try? buildURL("/api/v1/auth/refresh", includeLang: false) else { return false }
            var req = URLRequest(url: url)
            req.httpMethod = "POST"
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            req.setValue("application/json", forHTTPHeaderField: "Accept")
            req.httpBody = try? encoder.encode(["refreshToken": currentRefresh])
            guard let (data, response) = try? await session.data(for: req),
                  let http = response as? HTTPURLResponse,
                  (200...299).contains(http.statusCode),
                  let tokens = try? decoder.decode(AuthTokensPayload.self, from: data)
            else { return false }
            self.accessToken = tokens.accessToken
            self.refreshToken = tokens.refreshToken
            await onTokensUpdated(tokens.accessToken, tokens.refreshToken)
            return true
        }
        refreshTask = task
        let result = await task.value
        refreshTask = nil
        return result
    }

    func request<T: Decodable>(
        _ path: String,
        method: String = "GET",
        bodyData: Data? = nil,
        auth: Bool = true,
        includeLang: Bool = false,
        allowRetry: Bool = true
    ) async throws -> T {
        let url = try buildURL(path, includeLang: includeLang)
        var req = URLRequest(url: url)
        req.httpMethod = method
        req.setValue("application/json", forHTTPHeaderField: "Accept")
        req.setValue(locale.rawValue, forHTTPHeaderField: "Accept-Language")
        if let bodyData {
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            req.httpBody = bodyData
        }
        if auth, let token = accessToken {
            req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        }

        let (data, response) = try await session.data(for: req)
        guard let http = response as? HTTPURLResponse else {
            throw APIError(status: 0, message: "Invalid HTTP response")
        }

        if http.statusCode == 401, auth, allowRetry, await tryRefresh() {
            return try await request(
                path,
                method: method,
                bodyData: bodyData,
                auth: auth,
                includeLang: includeLang,
                allowRetry: false
            )
        }
        if http.statusCode == 401, auth {
            await onAuthExpired()
        }
        guard (200...299).contains(http.statusCode) else {
            let env = try? decoder.decode(ErrorEnvelope.self, from: data)
            let msg = env?.message ?? env?.error ?? "Request failed (\(http.statusCode))"
            throw APIError(status: http.statusCode, message: msg)
        }
        if http.statusCode == 204, T.self == EmptyResponse.self {
            return EmptyResponse() as! T
        }
        return try decoder.decode(T.self, from: data)
    }

    func encodeBody<B: Encodable>(_ body: B) throws -> Data {
        try encoder.encode(body)
    }

    func login(username: String, password: String) async throws -> AuthTokensPayload {
        let data = try encodeBody(LoginRequest(username: username, password: password))
        return try await request("/api/v1/auth/login", method: "POST", bodyData: data, auth: false)
    }

    func activate(username: String, otp: String, newPassword: String, preferredLanguage: SupportedLocale) async throws -> AuthTokensPayload {
        let data = try encodeBody(ActivateAccountRequest(username: username, otp: otp, newPassword: newPassword, preferredLanguage: preferredLanguage))
        return try await request("/api/v1/auth/activate", method: "POST", bodyData: data, auth: false)
    }

    func logout() async {
        let payload = refreshToken.map { ["refreshToken": $0] } ?? [:]
        let data = try? encodeBody(payload)
        let _: EmptyResponse? = try? await request("/api/v1/auth/logout", method: "POST", bodyData: data, auth: true, allowRetry: false)
    }

    func me() async throws -> MeResponse {
        try await request("/api/v1/auth/me")
    }

    func updateMyLocale(_ next: SupportedLocale) async throws -> PreferencesResponse {
        let data = try encodeBody(UpdatePreferencesRequest(preferredLanguage: next))
        return try await request("/api/v1/users/me/preferences", method: "PATCH", bodyData: data)
    }

    func updateMyProfile(_ payload: UpdateOwnProfileRequest) async throws -> ProfileUpdateResponse {
        let data = try encodeBody(payload)
        return try await request("/api/v1/users/me/profile", method: "PATCH", bodyData: data)
    }

    func getMyJobsToday(date: String? = nil) async throws -> MyJobsTodayResponse {
        let q = date.map { "?date=\($0)" } ?? ""
        return try await request("/api/v1/my-jobs/today\(q)", includeLang: true)
    }

    func listJobs(scope: String? = nil, date: String? = nil) async throws -> JobListResponse {
        var params: [String] = []
        if let scope { params.append("scope=\(scope)") }
        if let date { params.append("date=\(date)") }
        let q = params.isEmpty ? "" : "?\(params.joined(separator: "&"))"
        return try await request("/api/v1/jobs\(q)", includeLang: true)
    }

    func getJobDetail(jobId: String) async throws -> JobDetailResponse {
        try await request("/api/v1/jobs/\(jobId)", includeLang: true)
    }

    func toggleChecklistItem(jobId: String, itemId: String, isCompleted: Bool) async throws {
        let data = try encodeBody(ToggleItemRequest(isCompleted: isCompleted))
        let _: [String: AnyCodableIgnored] = try await request(
            "/api/v1/jobs/\(jobId)/items/\(itemId)",
            method: "PATCH",
            bodyData: data
        )
    }

    func addJobNote(jobId: String, payload: CreateJobNoteRequest) async throws -> NoteResponse {
        let data = try encodeBody(payload)
        return try await request("/api/v1/jobs/\(jobId)/notes", method: "POST", bodyData: data, includeLang: true)
    }

    func recordTimeAction(jobId: String, action: String) async throws -> TimeActionResponse {
        let data = try encodeBody(TimeActionRequest(action: action, metadata: ClockEventMetadata(source: "manual_mobile")))
        return try await request("/api/v1/jobs/\(jobId)/time", method: "POST", bodyData: data)
    }

    func signOffJob(jobId: String, comment: String? = nil) async throws -> SignOffResponse {
        let data = try encodeBody(SignOffRequest(comment: comment))
        return try await request("/api/v1/jobs/\(jobId)/signoff", method: "POST", bodyData: data)
    }

    func fetchPhotoData(jobId: String, photoId: String) async throws -> Data {
        let url = try buildURL("/api/v1/jobs/\(jobId)/photos/\(photoId)", includeLang: false)
        var req = URLRequest(url: url)
        req.httpMethod = "GET"
        req.setValue("image/jpeg", forHTTPHeaderField: "Accept")
        if let token = accessToken {
            req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        }
        let (data, response) = try await session.data(for: req)
        guard let http = response as? HTTPURLResponse, (200...299).contains(http.statusCode) else {
            throw APIError(status: (response as? HTTPURLResponse)?.statusCode ?? 0, message: "Photo download failed")
        }
        return data
    }

    /// Uploads a compressed JPEG photo as multipart/form-data.
    /// Writes `jobChecklistItemId` BEFORE the `file` part so `@fastify/multipart`'s `request.file()` receives it.
    func uploadJobPhoto(jobId: String, fileURL: URL, jobChecklistItemId: String?) async throws -> PhotoUploadResponse {
        let url = try buildURL("/api/v1/jobs/\(jobId)/photos", includeLang: false)
        let boundary = "ChecklistBoundary-\(UUID().uuidString)"
        let jpegData = try Data(contentsOf: fileURL)

        var body = Data()
        if let itemId = jobChecklistItemId, !itemId.isEmpty {
            body.append(Data("--\(boundary)\r\n".utf8))
            body.append(Data("Content-Disposition: form-data; name=\"jobChecklistItemId\"\r\n\r\n".utf8))
            body.append(Data("\(itemId)\r\n".utf8))
        }
        body.append(Data("--\(boundary)\r\n".utf8))
        body.append(Data("Content-Disposition: form-data; name=\"file\"; filename=\"exception.jpg\"\r\n".utf8))
        body.append(Data("Content-Type: image/jpeg\r\n\r\n".utf8))
        body.append(jpegData)
        body.append(Data("\r\n--\(boundary)--\r\n".utf8))

        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("multipart/form-data; boundary=\(boundary)", forHTTPHeaderField: "Content-Type")
        req.setValue("application/json", forHTTPHeaderField: "Accept")
        if let token = accessToken {
            req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        }
        req.httpBody = body

        let (data, response) = try await session.data(for: req)
        guard let http = response as? HTTPURLResponse, (200...299).contains(http.statusCode) else {
            let status = (response as? HTTPURLResponse)?.statusCode ?? 0
            throw APIError(status: status, message: "Photo upload failed (\(status))")
        }
        return try decoder.decode(PhotoUploadResponse.self, from: data)
    }
}

private struct AnyCodableIgnored: Decodable {
    init(from decoder: Decoder) throws {}
}
