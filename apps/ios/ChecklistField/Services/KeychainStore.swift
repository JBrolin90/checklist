import Foundation
import Security

struct StoredAuthTokens: Sendable {
    let accessToken: String
    let refreshToken: String
}

/// Stateless Keychain wrapper storing OAuth/JWT tokens exclusively in the iOS Keychain.
struct KeychainStore: Sendable {
    static let service = "com.checklist.field.auth"
    private static let accessKey = "access_token"
    private static let refreshKey = "refresh_token"

    func saveTokens(accessToken: String, refreshToken: String) {
        setValue(accessToken, forAccount: Self.accessKey)
        setValue(refreshToken, forAccount: Self.refreshKey)
    }

    func loadTokens() -> StoredAuthTokens? {
        guard let access = readValue(forAccount: Self.accessKey),
              let refresh = readValue(forAccount: Self.refreshKey),
              !access.isEmpty,
              !refresh.isEmpty
        else { return nil }
        return StoredAuthTokens(accessToken: access, refreshToken: refresh)
    }

    func clearTokens() {
        deleteValue(forAccount: Self.accessKey)
        deleteValue(forAccount: Self.refreshKey)
    }

    private func baseQuery(forAccount account: String) -> [String: Any] {
        [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: Self.service,
            kSecAttrAccount as String: account,
        ]
    }

    private func setValue(_ value: String, forAccount account: String) {
        guard let data = value.data(using: .utf8) else { return }
        let query = baseQuery(forAccount: account)
        let update: [String: Any] = [
            kSecValueData as String: data,
            kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
        ]
        let status = SecItemUpdate(query as CFDictionary, update as CFDictionary)
        if status == errSecItemNotFound {
            var addQuery = query
            addQuery[kSecValueData as String] = data
            addQuery[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
            SecItemAdd(addQuery as CFDictionary, nil)
        }
    }

    private func readValue(forAccount account: String) -> String? {
        var query = baseQuery(forAccount: account)
        query[kSecReturnData as String] = true
        query[kSecMatchLimit as String] = kSecMatchLimitOne
        var result: AnyObject?
        let status = SecItemCopyMatching(query as CFDictionary, &result)
        guard status == errSecSuccess, let data = result as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }

    private func deleteValue(forAccount account: String) {
        let query = baseQuery(forAccount: account)
        SecItemDelete(query as CFDictionary)
    }
}

/// Non-secret configuration persisted in UserDefaults (server URL and UI locale only).
struct ServerConfigStore: Sendable {
    static let defaultApiBaseUrl = "https://sincera.casacam.net"
    private static let baseUrlKey = "checklist.apiBaseUrl"
    private static let localeKey = "checklist.preferredLocale"

    func loadBaseUrl() -> String {
        let stored = UserDefaults.standard.string(forKey: Self.baseUrlKey)?
            .trimmingCharacters(in: .whitespacesAndNewlines)
        guard let stored, !stored.isEmpty else { return Self.defaultApiBaseUrl }
        return stored.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
    }

    func saveBaseUrl(_ url: String) {
        let cleaned = url.trimmingCharacters(in: .whitespacesAndNewlines)
            .trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        UserDefaults.standard.set(cleaned.isEmpty ? Self.defaultApiBaseUrl : cleaned, forKey: Self.baseUrlKey)
    }

    func loadLocale() -> SupportedLocale? {
        guard let raw = UserDefaults.standard.string(forKey: Self.localeKey) else { return nil }
        return SupportedLocale(rawValue: raw)
    }

    func saveLocale(_ locale: SupportedLocale) {
        UserDefaults.standard.set(locale.rawValue, forKey: Self.localeKey)
    }
}
