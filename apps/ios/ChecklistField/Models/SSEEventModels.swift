import Foundation

struct MyJobsTodayResponse: Codable, Sendable {
    let viewerLanguage: SupportedLocale
    let serverTimestamp: String
    let jobs: [JobDto]
}

struct JobListResponse: Codable, Sendable {
    let serverTimestamp: String
    let jobs: [JobDto]
}

struct JobDetailResponse: Codable, Sendable {
    let viewerLanguage: SupportedLocale
    let job: JobDto
}

struct TimeActionRequest: Encodable, Sendable {
    let action: String
    let metadata: ClockEventMetadata
}

struct TimeActionResponse: Codable, Sendable {
    let timeEntry: TimeEntryDto
}

struct CreateJobNoteRequest: Encodable, Sendable {
    let jobChecklistItemId: String?
    let sourceLanguage: SupportedLocale
    let originalText: String
}

struct NoteResponse: Codable, Sendable {
    let note: JobNoteDto
}

struct PhotoUploadResponse: Codable, Sendable {
    let photo: JobPhotoDto
}

struct SignOffRequest: Encodable, Sendable {
    let comment: String?
}

struct SignOffResponse: Codable, Sendable {
    let job: JobDto
}

struct ToggleItemRequest: Encodable, Sendable {
    let isCompleted: Bool
}

enum JobSseEvent: Decodable, Sendable {
    case itemToggled(jobId: String, item: JobChecklistItemDto, actorUserId: String, occurredAt: String)
    case noteAdded(jobId: String, note: JobNoteDto, occurredAt: String)
    case photoAdded(jobId: String, photo: JobPhotoDto, occurredAt: String)
    case timeEntryUpdated(jobId: String, timeEntry: TimeEntryDto, occurredAt: String)
    case jobStatusChanged(jobId: String, status: JobStatus, occurredAt: String)
    case heartbeat(serverTimestamp: String)

    private enum CodingKeys: String, CodingKey {
        case type
        case jobId
        case item
        case actorUserId
        case note
        case photo
        case timeEntry
        case status
        case occurredAt
        case serverTimestamp
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        let type = try container.decode(String.self, forKey: .type)
        switch type {
        case "item_toggled":
            self = .itemToggled(
                jobId: try container.decode(String.self, forKey: .jobId),
                item: try container.decode(JobChecklistItemDto.self, forKey: .item),
                actorUserId: try container.decode(String.self, forKey: .actorUserId),
                occurredAt: try container.decode(String.self, forKey: .occurredAt)
            )
        case "note_added":
            self = .noteAdded(
                jobId: try container.decode(String.self, forKey: .jobId),
                note: try container.decode(JobNoteDto.self, forKey: .note),
                occurredAt: try container.decode(String.self, forKey: .occurredAt)
            )
        case "photo_added":
            self = .photoAdded(
                jobId: try container.decode(String.self, forKey: .jobId),
                photo: try container.decode(JobPhotoDto.self, forKey: .photo),
                occurredAt: try container.decode(String.self, forKey: .occurredAt)
            )
        case "time_entry_updated":
            self = .timeEntryUpdated(
                jobId: try container.decode(String.self, forKey: .jobId),
                timeEntry: try container.decode(TimeEntryDto.self, forKey: .timeEntry),
                occurredAt: try container.decode(String.self, forKey: .occurredAt)
            )
        case "job_status_changed":
            self = .jobStatusChanged(
                jobId: try container.decode(String.self, forKey: .jobId),
                status: try container.decode(JobStatus.self, forKey: .status),
                occurredAt: try container.decode(String.self, forKey: .occurredAt)
            )
        case "heartbeat":
            self = .heartbeat(
                serverTimestamp: try container.decode(String.self, forKey: .serverTimestamp)
            )
        default:
            throw DecodingError.dataCorruptedError(
                forKey: .type,
                in: container,
                debugDescription: "Unknown SSE event type: \(type)"
            )
        }
    }
}
