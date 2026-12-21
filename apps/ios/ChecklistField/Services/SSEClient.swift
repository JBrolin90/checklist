import Foundation

enum SSEConnectionState: Sendable {
    case connecting
    case connected
    case reconnecting
    case closed
}

/// Streams real-time peer updates (`GET /api/v1/jobs/:jobId/events`) using `URLSession.bytes(for:)`.
actor SSEClient {
    private var streamTask: Task<Void, Never>?

    func subscribe(
        api: APIClient,
        jobId: String,
        onEvent: @escaping @Sendable (JobSseEvent) async -> Void,
        onStateChange: @escaping @Sendable (SSEConnectionState) async -> Void
    ) {
        stop()
        streamTask = Task { [weak self] in
            await self?.runLoop(api: api, jobId: jobId, onEvent: onEvent, onStateChange: onStateChange)
        }
    }

    func stop() {
        streamTask?.cancel()
        streamTask = nil
    }

    private func runLoop(
        api: APIClient,
        jobId: String,
        onEvent: @escaping @Sendable (JobSseEvent) async -> Void,
        onStateChange: @escaping @Sendable (SSEConnectionState) async -> Void
    ) async {
        var attempt = 0
        let config = URLSessionConfiguration.default
        config.timeoutIntervalForRequest = 90
        config.timeoutIntervalForResource = 0
        let session = URLSession(configuration: config)
        defer { session.invalidateAndCancel() }

        while !Task.isCancelled {
            let baseUrl = await api.getBaseUrl()
            guard let token = await api.getAccessToken(),
                  let url = URL(string: "\(baseUrl)/api/v1/jobs/\(jobId)/events")
            else {
                attempt += 1
                await onStateChange(.reconnecting)
                try? await Task.sleep(for: .seconds(backoffSeconds(attempt)))
                continue
            }

            await onStateChange(attempt == 0 ? .connecting : .reconnecting)
            var request = URLRequest(url: url)
            request.httpMethod = "GET"
            request.setValue("text/event-stream", forHTTPHeaderField: "Accept")
            request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")

            do {
                let (bytes, response) = try await session.bytes(for: request)
                guard let http = response as? HTTPURLResponse, (200...299).contains(http.statusCode) else {
                    attempt += 1
                    await onStateChange(.reconnecting)
                    try? await Task.sleep(for: .seconds(backoffSeconds(attempt)))
                    continue
                }

                attempt = 0
                await onStateChange(.connected)
                var buffer = ""
                for try await line in bytes.lines {
                    if Task.isCancelled { break }
                    buffer.append(line)
                    buffer.append("\n")
                    if line.isEmpty {
                        let parsed = SSEFrameParser.parseBuffer(buffer + "\n")
                        buffer = parsed.remainder
                        for event in parsed.events {
                            await onEvent(event)
                        }
                    }
                }
            } catch {
                if Task.isCancelled { break }
            }

            if Task.isCancelled { break }
            attempt += 1
            await onStateChange(.reconnecting)
            try? await Task.sleep(for: .seconds(backoffSeconds(attempt)))
        }
        await onStateChange(.closed)
    }

    private func backoffSeconds(_ attempt: Int) -> Double {
        let clamped = min(max(attempt - 1, 0), 4)
        return min(15.0, pow(2.0, Double(clamped)))
    }
}
