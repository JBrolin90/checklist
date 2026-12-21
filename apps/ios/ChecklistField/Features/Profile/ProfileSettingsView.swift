import SwiftUI

struct ProfileSettingsView: View {
    @Environment(AppSession.self) private var session
    @Environment(LocalizationStore.self) private var l10n

    @State private var displayName = ""
    @State private var givenName = ""
    @State private var familyName = ""
    @State private var email = ""
    @State private var phone = ""
    @State private var isSaving = false
    @State private var savedBanner = false
    @State private var errorMessage: String?

    var body: some View {
        Form {
            if let user = session.user {
                Section {
                    VStack(alignment: .leading, spacing: DesignTokens.Spacing.s2) {
                        Text(user.displayName)
                            .font(.title3.bold())
                        Text(user.username)
                            .font(.subheadline)
                            .foregroundStyle(DesignTokens.Colors.adaptiveTextMuted)
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: DesignTokens.Spacing.s1) {
                                ForEach(user.effectiveRoles) { role in
                                    RoleBadge(role: role)
                                }
                            }
                        }
                    }
                    .padding(.vertical, DesignTokens.Spacing.s1)

                    if let emp = session.employeeRecord {
                        HStack {
                            Text("Hours / Month")
                            Spacer()
                            Text(String(format: "%.1f h", emp.hoursPerMonth ?? 0))
                                .foregroundStyle(DesignTokens.Colors.adaptiveTextSecondary)
                        }
                    }
                }
            }

            Section(l10n.t("nav.language")) {
                Picker(l10n.t("nav.language"), selection: Binding(
                    get: { l10n.locale },
                    set: { session.setLocale($0) }
                )) {
                    ForEach(SupportedLocale.allCases) { loc in
                        Text(loc.nativeName).tag(loc)
                    }
                }
                .pickerStyle(.segmented)
            }

            Section("My Details") {
                TextField("Display name", text: $displayName)
                TextField("Given name", text: $givenName)
                TextField("Family name", text: $familyName)
                TextField("Email", text: $email)
                    .keyboardType(.emailAddress)
                    .textInputAutocapitalization(.never)
                TextField("Phone", text: $phone)
                    .keyboardType(.phonePad)

                if let errorMessage {
                    Text(errorMessage)
                        .font(.footnote)
                        .foregroundStyle(DesignTokens.Status.danger.fg)
                }

                if savedBanner {
                    Text(l10n.t("admin.settingsSaved"))
                        .font(.footnote.weight(.semibold))
                        .foregroundStyle(DesignTokens.Status.completed.fg)
                }

                Button {
                    Task { await saveProfile() }
                } label: {
                    HStack {
                        if isSaving { ProgressView() }
                        Text(l10n.t("common.save"))
                            .fontWeight(.semibold)
                    }
                }
                .disabled(isSaving || displayName.trimmingCharacters(in: .whitespaces).isEmpty)
            }

            Section("Storage & Server") {
                HStack {
                    Text("Server")
                    Spacer()
                    Text(session.serverUrl)
                        .font(.caption)
                        .foregroundStyle(DesignTokens.Colors.adaptiveTextMuted)
                        .lineLimit(1)
                }
                HStack {
                    Text("Pending Photos")
                    Spacer()
                    Text("\(session.pendingUnsyncedPhotos)")
                        .monospacedDigit()
                        .foregroundStyle(
                            session.pendingUnsyncedPhotos > 0
                                ? DesignTokens.Status.warning.fg
                                : DesignTokens.Colors.adaptiveTextSecondary
                        )
                }
                if session.pendingUnsyncedPhotos > 0 {
                    Button(l10n.t("common.retry")) {
                        Task { await session.runPhotoHygiene(retryUploads: true) }
                    }
                }
            }

            Section {
                Button(role: .destructive) {
                    Task { await session.logout() }
                } label: {
                    HStack {
                        Spacer()
                        Text(l10n.t("auth.signOut"))
                            .fontWeight(.semibold)
                        Spacer()
                    }
                }
            }
        }
        .navigationTitle(l10n.t("nav.settings"))
        .onAppear(perform: populateFields)
    }

    private func populateFields() {
        guard let user = session.user else { return }
        displayName = user.displayName
        givenName = user.givenName ?? ""
        familyName = user.familyName ?? ""
        email = user.email ?? ""
        phone = user.phone ?? ""
    }

    private func saveProfile() async {
        isSaving = true
        savedBanner = false
        errorMessage = nil
        defer { isSaving = false }
        do {
            try await session.updateProfile(
                UpdateOwnProfileRequest(
                    displayName: displayName.trimmingCharacters(in: .whitespacesAndNewlines),
                    givenName: givenName.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? nil : givenName.trimmingCharacters(in: .whitespacesAndNewlines),
                    familyName: familyName.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? nil : familyName.trimmingCharacters(in: .whitespacesAndNewlines),
                    email: email.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? nil : email.trimmingCharacters(in: .whitespacesAndNewlines),
                    phone: phone.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? nil : phone.trimmingCharacters(in: .whitespacesAndNewlines),
                    preferredLanguage: l10n.locale
                )
            )
            savedBanner = true
        } catch {
            errorMessage = error.localizedDescription
        }
    }
}
