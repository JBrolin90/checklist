import Foundation

enum JobStatus: String, Codable, CaseIterable, Sendable {
    case scheduled
    case inProgress = "in_progress"
    case awaitingSignoff = "awaiting_signoff"
    case completed
    case cancelled

    var translationKey: String {
        "status.\(rawValue)"
    }
}

enum FrequencyType: String, Codable, Sendable {
    case everyVisit = "every_visit"
    case everyNVisits = "every_n_visits"
    case calendar
    case asNeeded = "as_needed"
    case addon

    var translationKey: String {
        "frequency.\(rawValue)"
    }
}

enum PricingMode: String, Codable, Sendable {
    case hourly
    case perSqm = "per_sqm"
    case fixed
}

struct ClockEventLocation: Codable, Equatable, Sendable {
    let latitude: Double
    let longitude: Double
    let accuracyMeters: Double?
}

struct ClockEventMetadata: Codable, Equatable, Sendable {
    let source: String
    let location: ClockEventLocation?

    init(source: String = "manual_mobile", location: ClockEventLocation? = nil) {
        self.source = source
        self.location = location
    }
}

struct PriceLineItemDto: Codable, Equatable, Sendable {
    let kind: String
    let code: String
    let label: String
    let quantity: Double
    let unitPriceOre: Int
    let grossTotalOre: Int
    let rutEligible: Bool
    let rutDiscountOre: Int
}

struct JobPriceSnapshotDto: Codable, Equatable, Sendable {
    let currency: String
    let pricingMode: PricingMode
    let isRutEligible: Bool
    let customerRutEligible: Bool?
    let vatRateBps: Int
    let estimatedMinutes: Int
    let occupancyExtraMinutes: Int?
    let subtotalExclVatOre: Int
    let vatOre: Int
    let grossTotalOre: Int
    let rutDiscountOre: Int
    let customerPayableOre: Int
    let lineItems: [PriceLineItemDto]
}

struct JobAddonDto: Codable, Identifiable, Equatable, Sendable {
    let id: String
    let jobId: String
    let addonId: String
    let addonCode: String?
    let addonName: String?
    let translatedAddonName: String?
    let quantity: Int
    let status: String
    let appliedPriceOre: Int?
    let appliedMinutes: Int?
}

struct JobAssignmentDto: Codable, Identifiable, Equatable, Sendable {
    let jobId: String
    let employeeUserId: String
    let employeeDisplayName: String?
    let assignedAt: String

    var id: String { "\(jobId)-\(employeeUserId)" }
}

struct JobChecklistItemDto: Codable, Identifiable, Equatable, Sendable {
    let id: String
    let jobId: String
    let itemKey: String
    let sectionName: String?
    let sourceLanguage: SupportedLocale
    let sourceText: String
    let translatedText: String?
    let translated: Bool?
    let translatedSectionName: String?
    let sectionTranslated: Bool?
    let siteRoomId: String?
    let roomLabel: String?
    let floor: Int?
    let instructions: String?
    let translatedInstructions: String?
    let prerequisites: String?
    let translatedPrerequisites: String?
    let frequencyType: FrequencyType?
    let estimatedMinutes: Int?
    let origin: String?
    let addonId: String?
    var isCompleted: Bool
    var completedByUserId: String?
    var completedAt: String?
    let sortOrder: Int
    var version: Int
}

struct JobNoteDto: Codable, Identifiable, Equatable, Sendable {
    let id: String
    let jobId: String
    let jobChecklistItemId: String?
    let authorUserId: String
    let authorDisplayName: String?
    let sourceLanguage: SupportedLocale
    let originalText: String
    let translatedText: String?
    let translated: Bool?
    let createdAt: String
}

struct JobPhotoDto: Codable, Identifiable, Equatable, Sendable {
    let id: String
    let jobId: String
    let jobChecklistItemId: String?
    let uploadedByUserId: String
    let mimeType: String
    let sizeBytes: Int
    let sha256: String
    let url: String?
    let createdAt: String
}

struct TimeEntryDto: Codable, Identifiable, Equatable, Sendable {
    let id: String
    let tenantId: String
    let jobId: String
    let employeeUserId: String
    let startedAt: String
    let stoppedAt: String?
    let startMetadata: ClockEventMetadata
    let stopMetadata: ClockEventMetadata?
}

struct JobDto: Codable, Identifiable, Equatable, Sendable {
    let id: String
    let tenantId: String
    let siteId: String
    let customerId: String
    let jobTypeId: String
    let templateId: String?
    let scheduledDate: String
    let scheduledStartTime: String?
    var status: JobStatus
    let requiresSignoff: Bool
    let signedOffByUserId: String?
    let signedOffAt: String?
    let startedAt: String?
    let completedAt: String?
    let visitNumber: Int?
    let estimatedMinutes: Int?
    let priceSnapshot: JobPriceSnapshotDto?
    let addons: [JobAddonDto]?
    let assignments: [JobAssignmentDto]?
    var items: [JobChecklistItemDto]?
    var notes: [JobNoteDto]?
    var photos: [JobPhotoDto]?
    var timeEntries: [TimeEntryDto]?
    let serverTimestamp: String?
}
