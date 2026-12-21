import Foundation

struct ParsedSSEResult: Sendable {
    let events: [JobSseEvent]
    let remainder: String
}

enum SSEFrameParser {
    static func parseBuffer(_ buffer: String) -> ParsedSSEResult {
        let decoder = JSONDecoder()
        let normalized = buffer.replacingOccurrences(of: "\r\n", with: "\n")
        var blocks = normalized.components(separatedBy: "\n\n")
        let remainder = blocks.popLast() ?? ""
        var events: [JobSseEvent] = []

        for block in blocks {
            var dataLines: [String] = []
            for line in block.components(separatedBy: "\n") {
                if line.hasPrefix("data:") {
                    let payload = line.dropFirst(5)
                    let trimmed = payload.hasPrefix(" ") ? payload.dropFirst() : payload
                    dataLines.append(String(trimmed))
                }
            }
            guard !dataLines.isEmpty else { continue }
            let raw = dataLines.joined(separator: "\n").trimmingCharacters(in: .whitespacesAndNewlines)
            guard !raw.isEmpty, let data = raw.data(using: .utf8) else { continue }
            if let event = try? decoder.decode(JobSseEvent.self, from: data) {
                events.append(event)
            }
        }

        return ParsedSSEResult(events: events, remainder: remainder)
    }
}
