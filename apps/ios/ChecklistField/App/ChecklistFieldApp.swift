import SwiftUI

@main
struct ChecklistFieldApp: App {
    @State private var session = AppSession()

    var body: some Scene {
        WindowGroup {
            RootShellView()
                .environment(session)
                .environment(session.l10n)
                .tint(DesignTokens.Colors.accentPrimary)
                .task {
                    await session.bootstrap()
                }
        }
    }
}
