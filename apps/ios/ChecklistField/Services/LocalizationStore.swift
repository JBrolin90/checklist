import Foundation
import Observation

@MainActor
@Observable
final class LocalizationStore {
    private(set) var locale: SupportedLocale
    private let bundles: [String: [String: String]]

    init(initialLocale: SupportedLocale? = nil) {
        self.bundles = Self.loadBundles()
        self.locale = initialLocale ?? Self.detectDeviceLocale()
    }

    static func detectDeviceLocale() -> SupportedLocale {
        for preferred in Locale.preferredLanguages {
            if let matched = match(preferred) {
                return matched
            }
        }
        return .en
    }

    static func match(_ raw: String?) -> SupportedLocale? {
        guard let raw, !raw.isEmpty else { return nil }
        let primary = raw
            .trimmingCharacters(in: .whitespacesAndNewlines)
            .lowercased()
            .replacingOccurrences(of: "_", with: "-")
            .components(separatedBy: "-")
            .first ?? ""
        return SupportedLocale(rawValue: primary)
    }

    private static func loadBundles() -> [String: [String: String]] {
        guard let url = Bundle.main.url(forResource: "Translations", withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let decoded = try? JSONDecoder().decode([String: [String: String]].self, from: data)
        else {
            return [:]
        }
        return decoded
    }

    func setLocale(_ next: SupportedLocale) {
        locale = next
    }

    func t(_ key: String, args: [String: String] = [:]) -> String {
        let template = bundles[locale.rawValue]?[key]
            ?? bundles["en"]?[key]
            ?? key
        guard !args.isEmpty else { return template }
        var resolved = template
        for (name, value) in args {
            resolved = resolved.replacingOccurrences(of: "{{\(name)}}", with: value)
        }
        return resolved
    }
}
