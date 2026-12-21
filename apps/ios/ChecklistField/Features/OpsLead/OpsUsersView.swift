import SwiftUI
import UIKit

struct OpsUsersView: View {
    @Environment(AppSession.self) private var session
    @Environment(LocalizationStore.self) private var l10n

    let users: [UserDto]
    let customers: [CustomerDto]
    let allowSysAdmin: Bool
    let onUpdated: () -> Void

    @State private var username = ""
    @State private var displayName = ""
    @State private var inviteRoles: [UserRole] = [.employee]
    @State private var inviteCustomerId = ""
    @State private var generatedOtp: String?
    @State private var inviteError: String?
    @State private var isInviting = false

    @State private var editingUserId: String?
    @State private var editRoles: [UserRole] = []
    @State private var editCustomerId = ""

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: DesignTokens.Spacing.s4) {
                inviteCard
                usersListCard
            }
            .padding(DesignTokens.Spacing.s4)
        }
        .background(DesignTokens.Colors.adaptiveCanvas.ignoresSafeArea())
        .navigationTitle(l10n.t("nav.users"))
        .onAppear {
            if inviteCustomerId.isEmpty {
                inviteCustomerId = customers.first?.id ?? ""
            }
        }
    }

    private var inviteCard: some View {
        VStack(alignment: .leading, spacing: DesignTokens.Spacing.s3) {
            Text(l10n.t("opsLead.inviteUser"))
                .font(.headline)
            TextField(l10n.t("auth.username"), text: $username)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .padding(DesignTokens.Spacing.s3)
                .background(RoundedRectangle(cornerRadius: DesignTokens.Radii.md).fill(DesignTokens.Colors.adaptiveSurfaceSubtle))
            TextField("Display name", text: $displayName)
                .padding(DesignTokens.Spacing.s3)
                .background(RoundedRectangle(cornerRadius: DesignTokens.Radii.md).fill(DesignTokens.Colors.adaptiveSurfaceSubtle))

            RoleSelectorView(selectedRoles: $inviteRoles, allowSysAdmin: allowSysAdmin, disabled: isInviting)

            if inviteRoles.contains(.customer), !customers.isEmpty {
                Picker(l10n.t("role.customer"), selection: $inviteCustomerId) {
                    ForEach(customers) { customer in
                        Text(customer.name).tag(customer.id)
                    }
                }
                .pickerStyle(.menu)
            }

            if let inviteError {
                WarningBannerView(message: inviteError, iconName: "xmark.octagon.fill")
            }

            if let generatedOtp {
                HStack {
                    Text(l10n.t("opsLead.oralOtpGenerated", args: ["otp": generatedOtp]))
                        .font(.subheadline.bold().monospaced())
                        .foregroundStyle(DesignTokens.Colors.accentPrimary)
                    Spacer()
                    Button {
                        UIPasteboard.general.string = generatedOtp
                    } label: {
                        Image(systemName: "doc.on.doc")
                    }
                    .buttonStyle(.glass)
                }
                .padding(DesignTokens.Spacing.s3)
                .background(RoundedRectangle(cornerRadius: DesignTokens.Radii.md).fill(DesignTokens.Colors.accentPrimaryMuted))
            }

            Button {
                Task { await sendInvite() }
            } label: {
                Text(l10n.t("opsLead.inviteUser"))
                    .fontWeight(.semibold)
                    .frame(maxWidth: .infinity, minHeight: DesignTokens.TouchTargets.iosMin)
            }
            .buttonStyle(.glassProminent)
            .tint(DesignTokens.Colors.accentPrimary)
            .disabled(isInviting || inviteRoles.isEmpty || username.trimmingCharacters(in: .whitespaces).isEmpty || displayName.trimmingCharacters(in: .whitespaces).isEmpty)
        }
        .contentCard()
    }

    private var usersListCard: some View {
        VStack(alignment: .leading, spacing: DesignTokens.Spacing.s3) {
            Text(l10n.t("users.roles"))
                .font(.headline)

            ForEach(users) { user in
                let isEditing = (editingUserId == user.id)
                let canEdit = allowSysAdmin || !RoleNavigation.userHasRole(user, .sysAdmin)

                VStack(alignment: .leading, spacing: DesignTokens.Spacing.s2) {
                    HStack {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(user.displayName)
                                .font(.subheadline.weight(.semibold))
                                .foregroundStyle(DesignTokens.Colors.adaptiveTextPrimary)
                            Text("\(user.username)\(user.isActive ? "" : " (\(l10n.t("status.inactive")))")")
                                .font(.caption)
                                .foregroundStyle(DesignTokens.Colors.adaptiveTextMuted)
                        }
                        Spacer()
                        if canEdit && !isEditing {
                            Button(l10n.t("users.editRoles")) {
                                editingUserId = user.id
                                editRoles = user.effectiveRoles
                                editCustomerId = user.customerId ?? customers.first?.id ?? ""
                            }
                            .buttonStyle(.glass)
                            .font(.caption)
                        }
                    }

                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: DesignTokens.Spacing.s1) {
                            ForEach(user.effectiveRoles) { role in
                                RoleBadge(role: role)
                            }
                        }
                    }

                    if isEditing {
                        VStack(alignment: .leading, spacing: DesignTokens.Spacing.s2) {
                            RoleSelectorView(selectedRoles: $editRoles, allowSysAdmin: allowSysAdmin)
                            if editRoles.contains(.customer), !customers.isEmpty {
                                Picker(l10n.t("role.customer"), selection: $editCustomerId) {
                                    ForEach(customers) { customer in
                                        Text(customer.name).tag(customer.id)
                                    }
                                }
                                .pickerStyle(.menu)
                            }
                            HStack(spacing: DesignTokens.Spacing.s2) {
                                Button(l10n.t("users.saveRoles")) {
                                    Task { await saveRoles(for: user) }
                                }
                                .buttonStyle(.glassProminent)
                                .tint(DesignTokens.Colors.accentPrimary)
                                .disabled(editRoles.isEmpty)
                                Button(l10n.t("common.cancel")) {
                                    editingUserId = nil
                                }
                                .buttonStyle(.glass)
                            }
                        }
                        .padding(DesignTokens.Spacing.s3)
                        .background(RoundedRectangle(cornerRadius: DesignTokens.Radii.md).fill(DesignTokens.Colors.adaptiveSurfaceSubtle))
                    }
                }
                if user.id != users.last?.id { Divider() }
            }
        }
        .contentCard()
    }

    private func sendInvite() async {
        isInviting = true
        inviteError = nil
        generatedOtp = nil
        defer { isInviting = false }
        let needsCustomer = inviteRoles.contains(.customer)
        do {
            let res = try await session.api.inviteUser(
                InviteUserRequest(
                    username: username.trimmingCharacters(in: .whitespacesAndNewlines),
                    displayName: displayName.trimmingCharacters(in: .whitespacesAndNewlines),
                    roles: inviteRoles,
                    customerId: needsCustomer ? (inviteCustomerId.isEmpty ? customers.first?.id : inviteCustomerId) : nil,
                    preferredLanguage: l10n.locale
                )
            )
            generatedOtp = res.otp
            username = ""
            displayName = ""
            onUpdated()
        } catch {
            inviteError = error.localizedDescription
        }
    }

    private func saveRoles(for user: UserDto) async {
        let needsCustomer = editRoles.contains(.customer)
        do {
            _ = try await session.api.updateUserRoles(
                userId: user.id,
                payload: UpdateUserRolesRequest(
                    roles: editRoles,
                    customerId: needsCustomer ? (editCustomerId.isEmpty ? user.customerId : editCustomerId) : nil
                )
            )
            editingUserId = nil
            onUpdated()
        } catch {
            inviteError = error.localizedDescription
        }
    }
}
