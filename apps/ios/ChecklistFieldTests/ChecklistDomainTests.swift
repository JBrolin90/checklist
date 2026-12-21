import XCTest
@testable import ChecklistField

final class ChecklistDomainTests: XCTestCase {
    func testFloorFormattingAcrossLocales() {
        XCTAssertEqual(ChecklistGrouping.formatFloorLabel(-1, locale: .sv), "Källare")
        XCTAssertEqual(ChecklistGrouping.formatFloorLabel(0, locale: .sv), "Bottenvåning")
        XCTAssertEqual(ChecklistGrouping.formatFloorLabel(1, locale: .sv), "1 tr")

        XCTAssertEqual(ChecklistGrouping.formatFloorLabel(-1, locale: .en), "Basement")
        XCTAssertEqual(ChecklistGrouping.formatFloorLabel(0, locale: .en), "1st Floor")
        XCTAssertEqual(ChecklistGrouping.formatFloorLabel(1, locale: .en), "2nd Floor")

        XCTAssertEqual(ChecklistGrouping.formatFloorLabel(-1, locale: .es), "Sótano")
        XCTAssertEqual(ChecklistGrouping.formatFloorLabel(0, locale: .es), "Piso 1")
        XCTAssertEqual(ChecklistGrouping.formatFloorLabel(1, locale: .es), "Piso 2")
    }

    func testSekFormatting() {
        XCTAssertEqual(ChecklistGrouping.formatSekFromOre(45000), "450 kr")
        XCTAssertEqual(ChecklistGrouping.formatSekFromOre(45050), "450.50 kr")
    }

    func testMultiRoleAvailableScreensOrdering() {
        XCTAssertEqual(
            RoleNavigation.resolveAvailableScreens([.customer, .employee, .sysAdmin]),
            [.opsLead, .employee, .customer]
        )
        XCTAssertEqual(RoleNavigation.resolveRoleScreen(.sysAdmin), .opsLead)
        XCTAssertEqual(RoleNavigation.resolveRoleScreen(.employee), .employee)
    }

    func testSectionGroupingCountsAndMinutes() {
        let items = [
            JobChecklistItemDto(
                id: "1", jobId: "j1", itemKey: "k1", sectionName: "Kök",
                sourceLanguage: .sv, sourceText: "Torka bänkar", translatedText: nil,
                translated: nil, translatedSectionName: "Kitchen", sectionTranslated: true,
                siteRoomId: "r1", roomLabel: "Kök", floor: 0, instructions: nil,
                translatedInstructions: nil, prerequisites: nil, translatedPrerequisites: nil,
                frequencyType: .everyVisit, estimatedMinutes: 10, origin: "block", addonId: nil,
                isCompleted: true, completedByUserId: "u1", completedAt: nil, sortOrder: 1, version: 1
            ),
            JobChecklistItemDto(
                id: "2", jobId: "j1", itemKey: "k2", sectionName: "Kök",
                sourceLanguage: .sv, sourceText: "Torka spis", translatedText: nil,
                translated: nil, translatedSectionName: "Kitchen", sectionTranslated: true,
                siteRoomId: "r1", roomLabel: "Kök", floor: 0, instructions: nil,
                translatedInstructions: nil, prerequisites: nil, translatedPrerequisites: nil,
                frequencyType: .everyVisit, estimatedMinutes: 15, origin: "block", addonId: nil,
                isCompleted: false, completedByUserId: nil, completedAt: nil, sortOrder: 2, version: 1
            ),
        ]

        let groups = ChecklistGrouping.groupChecklistItemsBySection(items)
        XCTAssertEqual(groups.count, 1)
        XCTAssertEqual(groups[0].title, "Kitchen")
        XCTAssertEqual(groups[0].completedCount, 1)
        XCTAssertEqual(groups[0].totalCount, 2)
        XCTAssertEqual(groups[0].estimatedMinutes, 25)
    }
}
