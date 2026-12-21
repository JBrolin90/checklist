import Foundation
import UIKit

/// Private BYOD photo sandbox storing compressed JPEGs inside Application Support (excluded from backup).
/// Never imports media-library APIs and never writes images to the device camera roll.
actor PhotoSandboxManager {
    static let maxWidth: CGFloat = 1600
    static let jpegQuality: CGFloat = 0.72
    private static let subdirName = "checklist_photos"
    private static let manifestFilename = "manifest.json"
    private let fm = FileManager.default
    private let decoder = JSONDecoder()
    private let encoder: JSONEncoder = {
        let e = JSONEncoder()
        e.outputFormatting = [.prettyPrinted, .sortedKeys]
        return e
    }()

    private func sandboxDirectory() throws -> URL {
        let base = try fm.url(
            for: .applicationSupportDirectory,
            in: .userDomainMask,
            appropriateFor: nil,
            create: true
        )
        var dir = base.appendingPathComponent(Self.subdirName, isDirectory: true)
        if !fm.fileExists(atPath: dir.path) {
            try fm.createDirectory(at: dir, withIntermediateDirectories: true)
        }
        var resourceValues = URLResourceValues()
        resourceValues.isExcludedFromBackup = true
        try? dir.setResourceValues(resourceValues)
        return dir
    }

    private func readManifest(in dir: URL) -> [PhotoManifestEntry] {
        let url = dir.appendingPathComponent(Self.manifestFilename)
        guard let data = try? Data(contentsOf: url),
              let entries = try? decoder.decode([PhotoManifestEntry].self, from: data)
        else { return [] }
        return entries
    }

    private func writeManifest(_ entries: [PhotoManifestEntry], in dir: URL) throws {
        let url = dir.appendingPathComponent(Self.manifestFilename)
        let data = try encoder.encode(entries)
        try data.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }

    func fileURL(for entry: PhotoManifestEntry) throws -> URL {
        try sandboxDirectory().appendingPathComponent(entry.filename)
    }

    func savePhoto(rawData: Data, jobId: String, jobChecklistItemId: String?) throws -> PhotoManifestEntry {
        guard let original = UIImage(data: rawData) else {
            throw APIError(status: 0, message: "Could not decode captured photo")
        }
        let resized = Self.resizeIfNeeded(original, maxWidth: Self.maxWidth)
        guard let compressed = resized.jpegData(compressionQuality: Self.jpegQuality) else {
            throw APIError(status: 0, message: "JPEG compression failed")
        }

        let dir = try sandboxDirectory()
        let photoId = "photo_\(Int(Date().timeIntervalSince1970 * 1000))_\(UUID().uuidString.prefix(8))"
        let filename = "\(photoId).jpg"
        let dest = dir.appendingPathComponent(filename)
        try compressed.write(to: dest, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])

        let entry = PhotoManifestEntry(
            photoId: photoId,
            filename: filename,
            jobId: jobId,
            jobChecklistItemId: jobChecklistItemId,
            capturedAt: PhotoPurgePlanner.formatISO(Date()),
            syncedAt: nil
        )
        var entries = readManifest(in: dir)
        entries.append(entry)
        try writeManifest(entries, in: dir)
        return entry
    }

    func markSynced(photoId: String, syncedAt: Date = Date()) throws {
        let dir = try sandboxDirectory()
        var entries = readManifest(in: dir)
        let stamp = PhotoPurgePlanner.formatISO(syncedAt)
        for idx in entries.indices where entries[idx].photoId == photoId {
            entries[idx].syncedAt = stamp
        }
        try writeManifest(entries, in: dir)
    }

    func unsyncedPhotos(for jobId: String? = nil) -> [PhotoManifestEntry] {
        guard let dir = try? sandboxDirectory() else { return [] }
        return readManifest(in: dir).filter { entry in
            entry.syncedAt == nil && (jobId == nil || entry.jobId == jobId)
        }
    }

    func purgeExpiredSyncedPhotos(
        now: Date = Date(),
        retentionSeconds: TimeInterval = PhotoPurgePlanner.defaultRetentionSeconds
    ) -> PhotoSandboxStats {
        guard let dir = try? sandboxDirectory() else {
            return PhotoSandboxStats(totalTracked: 0, pendingUnsyncedCount: 0, purgedCount: 0)
        }
        let entries = readManifest(in: dir)
        let plan = PhotoPurgePlanner.computePurgePlan(
            entries: entries,
            now: now,
            retentionSeconds: retentionSeconds
        )
        for expired in plan.toDelete {
            let file = dir.appendingPathComponent(expired.filename)
            try? fm.removeItem(at: file)
        }
        if !plan.toDelete.isEmpty {
            try? writeManifest(plan.toKeep, in: dir)
        }
        return PhotoSandboxStats(
            totalTracked: plan.toKeep.count,
            pendingUnsyncedCount: plan.pendingUnsyncedCount,
            purgedCount: plan.toDelete.count
        )
    }

    func retryUnsyncedUploads(api: APIClient, jobId: String? = nil) async -> Int {
        let pending = unsyncedPhotos(for: jobId)
        var syncedCount = 0
        for entry in pending {
            guard let url = try? fileURL(for: entry), fm.fileExists(atPath: url.path) else { continue }
            do {
                _ = try await api.uploadJobPhoto(
                    jobId: entry.jobId,
                    fileURL: url,
                    jobChecklistItemId: entry.jobChecklistItemId
                )
                try markSynced(photoId: entry.photoId)
                syncedCount += 1
            } catch {
                // Keep unsynced in sandbox; warning banner remains visible
            }
        }
        return syncedCount
    }

    private static func resizeIfNeeded(_ image: UIImage, maxWidth: CGFloat) -> UIImage {
        let size = image.size
        guard size.width > maxWidth, size.width > 0 else { return image }
        let ratio = maxWidth / size.width
        let targetSize = CGSize(width: maxWidth, height: (size.height * ratio).rounded())
        let renderer = UIGraphicsImageRenderer(size: targetSize)
        return renderer.image { _ in
            image.draw(in: CGRect(origin: .zero, size: targetSize))
        }
    }
}
