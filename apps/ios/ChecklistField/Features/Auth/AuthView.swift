import SwiftUI

struct AuthView: View {
    @Environment(AppSession.self) private var session
    @Environment(LocalizationStore.self) private var l10n

    @State private var mode: AuthMode = .login
    @State private var username = ""
    @State private var password = ""
    @State private var otp = ""
    @State private var serverUrl = ""
    @State private var showServerConfig = false
    @State private var isSubmitting = false
    @State private var errorMessage: String?

    private enum AuthMode: String, CaseIterable {
        case login
        case activate
    }

    var body: some View {
        ZStack {
            LinearGradient(
                colors: [DesignTokens.Colors.accentPrimaryMuted, DesignTokens.Colors.adaptiveCanvas],
                startPoint: .topLeading,
                endPoint: .bottomTrailing
            )
            .ignoresSafeArea()

            ScrollView {
                VStack(spacing: DesignTokens.Spacing.s5) {
                    languagePicker

                    VStack(spacing: DesignTokens.Spacing.s2) {
                        Image(systemName: "checklist.checked")
                            .font(.system(size: 40, weight: .semibold))
                            .foregroundStyle(DesignTokens.Colors.accentPrimary)
                            .padding(DesignTokens.Spacing.s4)
                            .glassEffect(.regular.tint(DesignTokens.Colors.accentPrimary.opacity(0.14)), in: .circle)

                        Text("Checklist Field")
                            .font(.title.bold())
                            .foregroundStyle(DesignTokens.Colors.adaptiveTextPrimary)
                    }
                    .padding(.top, DesignTokens.Spacing.s4)

                    VStack(alignment: .leading, spacing: DesignTokens.Spacing.s3) {
                        Text(mode == .login ? l10n.t("auth.loginTitle") : l10n.t("auth.activateTitle"))
                            .font(.title2.bold())
                            .foregroundStyle(DesignTokens.Colors.adaptiveTextPrimary)

                        if mode == .activate {
                            Text(l10n.t("auth.otpHint"))
                                .font(.footnote)
                                .foregroundStyle(DesignTokens.Colors.adaptiveTextMuted)
                        }

                        labeledField(l10n.t("auth.username")) {
                            TextField(l10n.t("auth.username"), text: $username)
                                .textInputAutocapitalization(.never)
                                .autocorrectionDisabled()
                                .textContentType(.username)
                        }

                        if mode == .activate {
                            labeledField(l10n.t("auth.otp")) {
                                TextField("ABCD-2345", text: $otp)
                                    .textInputAutocapitalization(.characters)
                                    .autocorrectionDisabled()
                                    .font(.body.monospaced().weight(.bold))
                            }
                        }

                        labeledField(mode == .login ? l10n.t("auth.password") : l10n.t("auth.newPassword")) {
                            SecureField(mode == .login ? l10n.t("auth.password") : l10n.t("auth.newPassword"), text: $password)
                                .textContentType(mode == .login ? .password : .newPassword)
                        }

                        DisclosureGroup("Server URL", isExpanded: $showServerConfig) {
                            TextField("https://sincera.casacam.net", text: $serverUrl)
                                .keyboardType(.URL)
                                .textInputAutocapitalization(.never)
                                .autocorrectionDisabled()
                                .padding(DesignTokens.Spacing.s3)
                                .background(
                                    RoundedRectangle(cornerRadius: DesignTokens.Radii.md, style: .continuous)
                                        .fill(DesignTokens.Colors.adaptiveSurfaceSubtle)
                                )
                                .padding(.top, DesignTokens.Spacing.s1)
                        }
                        .font(.footnote.weight(.medium))
                        .foregroundStyle(DesignTokens.Colors.adaptiveTextSecondary)

                        if let errorMessage {
                            WarningBannerView(message: errorMessage, iconName: "xmark.octagon.fill")
                        }

                        Button {
                            Task { await submit() }
                        } label: {
                            HStack {
                                if isSubmitting {
                                    ProgressView().tint(DesignTokens.Colors.textInverse)
                                }
                                Text(mode == .login ? l10n.t("auth.signIn") : l10n.t("auth.activate"))
                                    .fontWeight(.semibold)
                            }
                            .frame(maxWidth: .infinity, minHeight: DesignTokens.TouchTargets.iosMin)
                        }
                        .buttonStyle(.glassProminent)
                        .tint(DesignTokens.Colors.accentPrimary)
                        .disabled(isSubmitting || username.trimmingCharacters(in: .whitespaces).isEmpty || password.isEmpty)
                        .padding(.top, DesignTokens.Spacing.s2)

                        Button {
                            errorMessage = nil
                            withAnimation(.snappy(duration: 0.22)) {
                                mode = (mode == .login ? .activate : .login)
                            }
                        } label: {
                            Text(mode == .login ? l10n.t("auth.haveOtp") : l10n.t("auth.backToLogin"))
                                .font(.subheadline.weight(.semibold))
                                .frame(maxWidth: .infinity, minHeight: DesignTokens.TouchTargets.iosMin)
                        }
                        .buttonStyle(.glass)
                    }
                    .contentCard(padding: DesignTokens.Spacing.s5)
                }
                .padding(.horizontal, DesignTokens.Spacing.s4)
                .padding(.vertical, DesignTokens.Spacing.s6)
                .frame(maxWidth: 460)
            }
        }
        .onAppear {
            if serverUrl.isEmpty {
                serverUrl = session.serverUrl
            }
        }
    }

    private var languagePicker: some View {
        GlassEffectContainer(spacing: DesignTokens.Spacing.s2) {
            HStack(spacing: DesignTokens.Spacing.s2) {
                ForEach(SupportedLocale.allCases) { loc in
                    let isActive = (loc == l10n.locale)
                    Button {
                        session.setLocale(loc)
                    } label: {
                        Text(loc.label)
                            .font(.caption.weight(.bold))
                            .foregroundStyle(isActive ? DesignTokens.Colors.textInverse : DesignTokens.Colors.adaptiveTextPrimary)
                            .padding(.horizontal, DesignTokens.Spacing.s4)
                            .padding(.vertical, DesignTokens.Spacing.s2)
                            .frame(minHeight: DesignTokens.TouchTargets.iosMin)
                    }
                    .glassEffect(
                        isActive
                            ? .regular.tint(DesignTokens.Colors.accentPrimary).interactive()
                            : .regular.interactive(),
                        in: .capsule
                    )
                }
            }
        }
    }

    @ViewBuilder
    private func labeledField<Field: View>(_ label: String, @ViewBuilder field: () -> Field) -> some View {
        VStack(alignment: .leading, spacing: DesignTokens.Spacing.s1) {
            Text(label)
                .font(.footnote.weight(.semibold))
                .foregroundStyle(DesignTokens.Colors.adaptiveTextSecondary)
            field()
                .padding(DesignTokens.Spacing.s3)
                .frame(minHeight: DesignTokens.TouchTargets.iosMin)
                .background(
                    RoundedRectangle(cornerRadius: DesignTokens.Radii.md, style: .continuous)
                        .fill(DesignTokens.Colors.adaptiveSurfaceSubtle)
                )
        }
    }

    private func submit() async {
        errorMessage = nil
        isSubmitting = true
        defer { isSubmitting = false }
        do {
            let trimmedUser = username.trimmingCharacters(in: .whitespacesAndNewlines)
            if mode == .login {
                try await session.login(username: trimmedUser, password: password, baseUrl: serverUrl)
            } else {
                try await session.activate(
                    username: trimmedUser,
                    otp: otp.trimmingCharacters(in: .whitespacesAndNewlines),
                    newPassword: password,
                    baseUrl: serverUrl
                )
            }
        } catch let err as APIError where err.status == 401 {
            errorMessage = mode == .activate ? l10n.t("error.invalidOtp") : l10n.t("error.invalidCredentials")
        } catch {
            errorMessage = error.localizedDescription
        }
    }
}
