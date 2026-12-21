import XCTest
@testable import ChecklistField

final class SSEFrameParserTests: XCTestCase {
    func testParsesHeartbeatAndStatusChangedEvents() {
        let buffer = """
        event: heartbeat\r
        data: {"type":"heartbeat","serverTimestamp":"2026-12-21T10:00:00Z"}\r
        \r
        data: {"type":"job_status_changed","jobId":"job-1","status":"in_progress","occurredAt":"2026-12-21T10:01:00Z"}\r
        \r
        data: {"type":"heart
        """

        let result = SSEFrameParser.parseBuffer(buffer)
        XCTAssertEqual(result.events.count, 2)
        XCTAssertTrue(result.remainder.contains("data: {\"type\":\"heart"))

        if case .heartbeat(let ts) = result.events[0] {
            XCTAssertEqual(ts, "2026-12-21T10:00:00Z")
        } else {
            XCTFail("Expected heartbeat event")
        }

        if case .jobStatusChanged(let jobId, let status, _) = result.events[1] {
            XCTAssertEqual(jobId, "job-1")
            XCTAssertEqual(status, .inProgress)
        } else {
            XCTFail("Expected job_status_changed event")
        }
    }

    func testIgnoresMalformedFramesAndContinues() {
        let buffer = "data: {not-valid-json}\n\ndata: {\"type\":\"heartbeat\",\"serverTimestamp\":\"2026-12-21T12:00:00Z\"}\n\n"
        let result = SSEFrameParser.parseBuffer(buffer)
        XCTAssertEqual(result.events.count, 1)
        XCTAssertEqual(result.remainder, "")
    }
}
