import Foundation

enum CustomerStatus: String, Codable, Sendable {
    case active
    case inactivityWarned = "inactivity_warned"
    case inactive
    case purged
}

enum CustomerType: String, Codable, Sendable {
    case `private`
    case company
}

struct CustomerDto: Codable, Identifiable, Equatable, Sendable {
    let id: String
    let tenantId: String
    let name: String
    let givenName: String?
    let familyName: String?
    let email: String?
    let phone: String?
    let defaultJobTypeId: String?
    let baseTemplateId: String?
    let customerType: CustomerType?
    let isRutEligible: Bool?
    let status: CustomerStatus
    let defaultRequiresSignoff: Bool
    let createdAt: String?
}

struct SiteDto: Codable, Identifiable, Equatable, Sendable {
    let id: String
    let tenantId: String
    let customerId: String?
    let name: String
    let address: String?
    let defaultJobTypeId: String?
    let baseTemplateId: String?
    let requiresSignoffOverride: Bool?
    let areaSqm: Double?
    let isRutEligible: Bool?
    let occupantCount: Int?
    let petCount: Int?
    let dwellingType: String?
    let isActive: Bool
    let createdAt: String?
}

struct ChecklistTemplateDto: Codable, Identifiable, Equatable, Sendable {
    let id: String
    let tenantId: String
    let jobTypeId: String?
    let parentTemplateId: String?
    let name: String
    let translatedName: String?
    let description: String?
    let category: String?
    let version: Int
    let isActive: Bool
    let blockCount: Int?
    let itemCount: Int?
}

struct TemplateItemDto: Codable, Identifiable, Equatable, Sendable {
    let id: String
    let templateId: String
    let itemKey: String
    let sectionName: String?
    let sourceLanguage: SupportedLocale
    let sourceText: String
    let sortOrder: Int
    let isActive: Bool
}

struct SiteItemOverrideDto: Codable, Identifiable, Equatable, Sendable {
    let id: String
    let tenantId: String
    let siteId: String
    let templateId: String
    let overrideType: String
    let targetTemplateItemId: String?
    let siteRoomId: String?
    let sectionName: String?
    let sourceLanguage: SupportedLocale?
    let sourceText: String?
    let sortOrder: Int?
    let isActive: Bool
}

struct SiteResolvedSiteInfo: Codable, Sendable {
    let id: String
    let customerId: String?
    let name: String
    let defaultJobTypeId: String?
    let baseTemplateId: String?
}

struct SiteResolvedChecklistResponseDto: Codable, Sendable {
    let site: SiteResolvedSiteInfo
    let effectiveTemplate: ChecklistTemplateDto?
    let templateSource: String
    let baseItems: [TemplateItemDto]
    let overrides: [SiteItemOverrideDto]
    let estimatedMinutes: Int?
}

struct UpdateSiteRequest: Encodable, Sendable {
    let baseTemplateId: String?

    private enum CodingKeys: String, CodingKey {
        case baseTemplateId
    }

    func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(baseTemplateId, forKey: .baseTemplateId)
    }
}

struct CreateSiteOverrideRequest: Encodable, Sendable {
    let siteId: String
    let templateId: String
    let overrideType: String
    let targetTemplateItemId: String?
    let sectionName: String?
    let sourceLanguage: SupportedLocale?
    let sourceText: String?
    let sortOrder: Int?
}

struct CustomersResponse: Codable, Sendable { let customers: [CustomerDto] }
struct SitesResponse: Codable, Sendable { let sites: [SiteDto] }
struct TemplatesResponse: Codable, Sendable { let templates: [ChecklistTemplateDto] }
struct UsersResponse: Codable, Sendable { let users: [UserDto] }
struct NotificationsResponse: Codable, Sendable { let notifications: [ApiNotification] }
struct OverrideResponse: Codable, Sendable { let override: SiteItemOverrideDto }
struct SiteUpdateResponse: Codable, Sendable { let site: SiteDto }
