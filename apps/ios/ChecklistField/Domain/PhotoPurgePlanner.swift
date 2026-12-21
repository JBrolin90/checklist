import Foundation

struct PhotoManifestEntry: Codable, Identifiable, Equatable, Sendable {
    let photoId: String
    let filename: String
    let jobId: String
    let jobChecklistItemId: String?
    let capturedAt: String
    var syncedAt: String?

    var id: String { photoId }
}

struct PhotoPurgePlan: Sendable {
    let toDelete: [PhotoManifestEntry]
    let toKeep: [PhotoManifestEntry]
    let pendingUnsyncedCount: Int
}

struct PhotoSandboxStats: Sendable {
    let totalTracked: Int
    let pendingUnsyncedCount: Int
    let purgedCount: Int
}

enum PhotoPurgePlanner {
    static let defaultRetentionSeconds: TimeInterval = 48 * 60 * 60

    static func parseISO(_ value: String) -> Date? {
        let fractional = ISO8601DateFormatter()
        fractional.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        if let date = fractional.date(from: value) {
            return date
        }
        let standard = ISO8601DateFormatter()
        standard.formatOptions = [.withInternetDateTime]
        return standard.date(from: value)
    }

    static func formatISO(_ date: Date) -> String {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return formatter.string(from: date)
    }

    /// Pure BYOD photo hygiene planner:
    /// - NEVER deletes entries where `syncedAt == nil` (unsynced photos are preserved regardless of age).
    /// - Purges server-confirmed synced entries (`syncedAt != nil`) older than `retentionSeconds` (default 48h).
    /// - Reports `pendingUnsyncedCount` so the UI displays a warning until every photo syncs.
    static func computePurgePlan(
        entries: [PhotoManifestEntry],
        now: Date = Date(),
        retentionSeconds: TimeInterval = defaultRetentionSeconds
    ) -> PhotoPurgePlan {
        var toDelete: [PhotoManifestEntry] = []
        var toKeep: [PhotoManifestEntry] = []
        var pendingUnsyncedCount = 0

        for entry in entries {
            guard let syncedAt = entry.syncedAt else {
                pendingUnsyncedCount += 1
                toKeep.append(entry)
                continue
            }

            let referenceDate = parseISO(syncedAt) ?? parseISO(entry.capturedAt)
            if let referenceDate, now.timeIntervalSince(referenceDate) >= retentionSeconds {
                toDelete.append(entry)
            } else {
                toKeep.append(entry)
            }
        }

        return PhotoPurgePlan(
            toDelete: toDelete,
            toKeep: toKeep,
            pendingUnsyncedCount: pendingUnsyncedCount
        )
    }
}
