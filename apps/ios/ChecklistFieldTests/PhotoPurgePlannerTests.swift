import XCTest
@testable import ChecklistField

final class PhotoPurgePlannerTests: XCTestCase {
    func testNeverDeletesUnsyncedPhotosRegardlessOfAge() {
        let now = PhotoPurgePlanner.parseISO("2026-12-21T12:00:00Z")!
        let oldUnsynced = PhotoManifestEntry(
            photoId: "unsynced-1",
            filename: "unsynced-1.jpg",
            jobId: "job-1",
            jobChecklistItemId: nil,
            capturedAt: "2026-12-01T12:00:00Z",
            syncedAt: nil
        )
        let recentSynced = PhotoManifestEntry(
            photoId: "synced-recent",
            filename: "synced-recent.jpg",
            jobId: "job-1",
            jobChecklistItemId: nil,
            capturedAt: "2026-12-20T12:00:00Z",
            syncedAt: "2026-12-20T13:00:00Z"
        )
        let expiredSynced = PhotoManifestEntry(
            photoId: "synced-expired",
            filename: "synced-expired.jpg",
            jobId: "job-1",
            jobChecklistItemId: nil,
            capturedAt: "2026-12-18T10:00:00Z",
            syncedAt: "2026-12-19T11:00:00Z"
        )

        let plan = PhotoPurgePlanner.computePurgePlan(
            entries: [oldUnsynced, recentSynced, expiredSynced],
            now: now
        )

        XCTAssertEqual(plan.pendingUnsyncedCount, 1)
        XCTAssertEqual(plan.toDelete.map(\.photoId), ["synced-expired"])
        XCTAssertEqual(Set(plan.toKeep.map(\.photoId)), Set(["unsynced-1", "synced-recent"]))
    }
}
