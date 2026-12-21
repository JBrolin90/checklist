import Foundation
import Observation

@MainActor
@Observable
final class AppSession {
    let keychain = KeychainStore()
    let configStore = ServerConfigStore()
    let photoSandbox = PhotoSandboxManager()
    let l10n: LocalizationStore
    let api: APIClient

    var user: AuthSessionUser?
    var employeeRecord: EmployeeRecordSummary?
    var isBootstrapping = true
    var serverUrl: String
    var pendingUnsyncedPhotos = 0
    var selectedTab: String = "workspace"

    init() {
        let savedUrl = configStore.loadBaseUrl()
        let savedLocale = configStore.loadLocale()
        self.serverUrl = savedUrl
        self.l10n = LocalizationStore(initialLocale: savedLocale)
        self.api = APIClient(baseUrl: savedUrl)
    }

    func bootstrap() async {
        let keychainRef = self.keychain
        await api.setAuthHandlers(
            onTokensUpdated: { access, refresh in
                keychainRef.saveTokens(accessToken: access, refreshToken: refresh)
            },
            onAuthExpired: { [weak self] in
                keychainRef.clearTokens()
                await MainActor.run {
                    self?.user = nil
                    self?.employeeRecord = nil
                }
            }
        )
        await api.setLocale(l10n.locale)
        let stats = await photoSandbox.purgeExpiredSyncedPhotos()
        pendingUnsyncedPhotos = stats.pendingUnsyncedCount

        if let stored = keychain.loadTokens() {
            await api.setTokens(accessToken: stored.accessToken, refreshToken: stored.refreshToken)
            do {
                let me = try await api.me()
                applyUser(me.user, employeeRecord: me.employeeRecord)
            } catch {
                keychain.clearTokens()
                await api.setTokens(accessToken: nil, refreshToken: nil)
            }
        }
        isBootstrapping = false
    }

    private func applyUser(_ nextUser: AuthSessionUser, employeeRecord: EmployeeRecordSummary?) {
        self.user = nextUser
        self.employeeRecord = employeeRecord
        if let preferred = nextUser.preferredLanguage {
            l10n.setLocale(preferred)
            configStore.saveLocale(preferred)
            Task { await api.setLocale(preferred) }
        }
    }

    func login(username: String, password: String, baseUrl: String) async throws {
        let cleaned = normalizeUrl(baseUrl)
        serverUrl = cleaned
        configStore.saveBaseUrl(cleaned)
        await api.setBaseUrl(cleaned)
        let payload = try await api.login(username: username, password: password)
        keychain.saveTokens(accessToken: payload.accessToken, refreshToken: payload.refreshToken)
        await api.setTokens(accessToken: payload.accessToken, refreshToken: payload.refreshToken)
        applyUser(payload.user, employeeRecord: nil)
        await refreshMe()
    }

    func activate(username: String, otp: String, newPassword: String, baseUrl: String) async throws {
        let cleaned = normalizeUrl(baseUrl)
        serverUrl = cleaned
        configStore.saveBaseUrl(cleaned)
        await api.setBaseUrl(cleaned)
        let payload = try await api.activate(
            username: username,
            otp: otp,
            newPassword: newPassword,
            preferredLanguage: l10n.locale
        )
        keychain.saveTokens(accessToken: payload.accessToken, refreshToken: payload.refreshToken)
        await api.setTokens(accessToken: payload.accessToken, refreshToken: payload.refreshToken)
        applyUser(payload.user, employeeRecord: nil)
        await refreshMe()
    }

    func logout() async {
        await api.logout()
        await api.setTokens(accessToken: nil, refreshToken: nil)
        keychain.clearTokens()
        user = nil
        employeeRecord = nil
    }

    func refreshMe() async {
        guard let me = try? await api.me() else { return }
        applyUser(me.user, employeeRecord: me.employeeRecord)
    }

    func setLocale(_ next: SupportedLocale) {
        l10n.setLocale(next)
        configStore.saveLocale(next)
        Task {
            await api.setLocale(next)
            if user != nil {
                _ = try? await api.updateMyLocale(next)
            }
        }
    }

    func updateProfile(_ payload: UpdateOwnProfileRequest) async throws {
        let response = try await api.updateMyProfile(payload)
        applyUser(response.user, employeeRecord: employeeRecord)
        await refreshMe()
    }

    func runPhotoHygiene(retryUploads: Bool = false) async {
        if retryUploads {
            _ = await photoSandbox.retryUnsyncedUploads(api: api)
        }
        let stats = await photoSandbox.purgeExpiredSyncedPhotos()
        pendingUnsyncedPhotos = stats.pendingUnsyncedCount
    }

    private func normalizeUrl(_ raw: String) -> String {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
            .trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        return trimmed.isEmpty ? ServerConfigStore.defaultApiBaseUrl : trimmed
    }
}
