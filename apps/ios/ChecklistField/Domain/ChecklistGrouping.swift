import Foundation

struct ChecklistSectionGroup: Identifiable, Sendable {
    let key: String
    let title: String?
    let siteRoomId: String?
    let floor: Int?
    var completedCount: Int
    var totalCount: Int
    var estimatedMinutes: Int
    var items: [JobChecklistItemDto]

    var id: String { key }
}

enum ChecklistGrouping {
    static func groupChecklistItemsBySection(_ items: [JobChecklistItemDto]) -> [ChecklistSectionGroup] {
        var groups: [ChecklistSectionGroup] = []
        var indexByKey: [String: Int] = [:]

        for item in items {
            let rawTitle = (item.translatedSectionName ?? item.roomLabel ?? item.sectionName ?? "")
                .trimmingCharacters(in: .whitespacesAndNewlines)
            let key: String
            if let siteRoomId = item.siteRoomId, !siteRoomId.isEmpty {
                key = "room:\(siteRoomId)"
            } else if !rawTitle.isEmpty {
                key = rawTitle.lowercased()
            } else {
                key = "__general__"
            }

            if let idx = indexByKey[key] {
                groups[idx].items.append(item)
                groups[idx].totalCount += 1
                if item.isCompleted { groups[idx].completedCount += 1 }
                groups[idx].estimatedMinutes += item.estimatedMinutes ?? 0
            } else {
                let group = ChecklistSectionGroup(
                    key: key,
                    title: rawTitle.isEmpty ? nil : rawTitle,
                    siteRoomId: item.siteRoomId,
                    floor: item.floor,
                    completedCount: item.isCompleted ? 1 : 0,
                    totalCount: 1,
                    estimatedMinutes: item.estimatedMinutes ?? 0,
                    items: [item]
                )
                indexByKey[key] = groups.count
                groups.append(group)
            }
        }
        return groups
    }

    static func formatEnglishOrdinal(_ n: Int) -> String {
        let mod100 = abs(n) % 100
        if mod100 >= 11 && mod100 <= 13 { return "\(n)th" }
        switch abs(n) % 10 {
        case 1: return "\(n)st"
        case 2: return "\(n)nd"
        case 3: return "\(n)rd"
        default: return "\(n)th"
        }
    }

    /// Formats a canonical European/Swedish floor index (0 = ground/Bottenvåning, 1 = 1 tr, -1 = basement)
    /// according to locale conventions matching `@checklist/shared/floors.ts`.
    static func formatFloorLabel(_ floor: Int, locale: SupportedLocale) -> String {
        switch locale {
        case .sv:
            if floor == 0 { return "Bottenvåning" }
            if floor < 0 { return floor == -1 ? "Källare" : "Källarplan \(abs(floor))" }
            return "\(floor) tr"
        case .es:
            if floor < 0 { return floor == -1 ? "Sótano" : "Sótano \(abs(floor))" }
            return "Piso \(floor + 1)"
        case .en:
            if floor < 0 { return floor == -1 ? "Basement" : "Basement \(abs(floor))" }
            return "\(formatEnglishOrdinal(floor + 1)) Floor"
        }
    }

    static func formatRoomWithFloor(_ label: String, floor: Int?, locale: SupportedLocale) -> String {
        guard let floor else { return label }
        return "\(label) — \(formatFloorLabel(floor, locale: locale))"
    }

    static func hasMultipleFloors(_ groups: [ChecklistSectionGroup]) -> Bool {
        var seen = Set<Int>()
        for group in groups {
            if let floor = group.floor {
                seen.insert(floor)
                if seen.count > 1 { return true }
            }
        }
        return false
    }

    static func formatSekFromOre(_ ore: Int) -> String {
        if ore % 100 == 0 {
            return "\(ore / 100) kr"
        }
        return String(format: "%.2f kr", Double(ore) / 100.0)
    }

    static func isJobOverdue(_ job: JobDto, now: Date = Date()) -> Bool {
        guard job.status == .scheduled else { return false }
        let formatter = DateFormatter()
        formatter.calendar = Calendar(identifier: .gregorian)
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.timeZone = TimeZone.current

        if let startTime = job.scheduledStartTime, !startTime.isEmpty {
            formatter.dateFormat = "yyyy-MM-dd HH:mm"
            if let scheduled = formatter.date(from: "\(job.scheduledDate) \(startTime)") {
                return scheduled < now
            }
        }
        formatter.dateFormat = "yyyy-MM-dd"
        guard let scheduledDay = formatter.date(from: job.scheduledDate),
              let endOfDay = Calendar.current.date(byAdding: DateComponents(day: 1, second: -1), to: scheduledDay)
        else { return false }
        return endOfDay < now
    }
}
