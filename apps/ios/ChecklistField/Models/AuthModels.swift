import Foundation

enum SupportedLocale: String, Codable, CaseIterable, Identifiable, Sendable {
    case en
    case sv
    case es

    var id: String { rawValue }

    var label: String {
        rawValue.uppercased()
    }

    var nativeName: String {
        switch self {
        case .en: return "English"
        case .sv: return "Svenska"
        case .es: return "Español"
        }
    }
}

enum UserRole: String, Codable, CaseIterable, Identifiable, Sendable {
    case employee
    case customer
    case opsLead = "ops_lead"
    case sysAdmin = "sys_admin"

    var id: String { rawValue }

    var translationKey: String {
        "role.\(rawValue)"
    }
}

enum RoleScreenTarget: String, CaseIterable, Identifiable, Sendable {
    case opsLead = "ops_lead"
    case employee
    case customer

    var id: String { rawValue }

    var iconName: String {
        switch self {
        case .opsLead: return "rectangle.grid.2x2"
        case .employee: return "checklist"
        case .customer: return "eye"
        }
    }

    var translationKey: String {
        switch self {
        case .opsLead: return "role.ops_lead"
        case .employee: return "role.employee"
        case .customer: return "role.customer"
        }
    }
}

struct AuthSessionUser: Codable, Identifiable, Equatable, Sendable {
    let id: String
    let tenantId: String
    let username: String
    let displayName: String
    let givenName: String?
    let familyName: String?
    let role: UserRole
    let roles: [UserRole]?
    let customerId: String?
    let employeeId: String?
    let email: String?
    let phone: String?
    let preferredLanguage: SupportedLocale?
    let isActive: Bool
    let activatedAt: String?
    let createdAt: String?

    var effectiveRoles: [UserRole] {
        if let roles, !roles.isEmpty { return roles }
        return [role]
    }
}

struct EmployeeRecordSummary: Codable, Identifiable, Equatable, Sendable {
    let id: String
    let displayName: String
    let givenName: String?
    let familyName: String?
    let email: String?
    let phone: String?
    let isActive: Bool
    let lastJobDate: String?
    let hoursPerMonth: Double?
}

struct UserDto: Codable, Identifiable, Equatable, Sendable {
    let id: String
    let tenantId: String
    let username: String
    let displayName: String
    let givenName: String?
    let familyName: String?
    let role: UserRole
    let roles: [UserRole]?
    let customerId: String?
    let employeeId: String?
    let preferredLanguage: SupportedLocale?
    let email: String?
    let phone: String?
    let isActive: Bool
    let activatedAt: String?
    let createdAt: String?

    var effectiveRoles: [UserRole] {
        if let roles, !roles.isEmpty { return roles }
        return [role]
    }
}

struct AuthTokensPayload: Codable, Sendable {
    let accessToken: String
    let refreshToken: String
    let expiresInSeconds: Int
    let user: AuthSessionUser
}

struct MeResponse: Codable, Sendable {
    let user: AuthSessionUser
    let employeeRecord: EmployeeRecordSummary?
}

struct InviteUserResult: Codable, Sendable {
    let userId: String
    let username: String
    let otp: String
    let expiresAt: String
}

struct ApiNotification: Codable, Identifiable, Equatable, Sendable {
    let id: String
    let tenantId: String
    let recipientRole: String
    let customerId: String?
    let type: String
    let message: String
    let isRead: Bool
    let createdAt: String
}

struct LoginRequest: Encodable, Sendable {
    let username: String
    let password: String
}

struct ActivateAccountRequest: Encodable, Sendable {
    let username: String
    let otp: String
    let newPassword: String
    let preferredLanguage: SupportedLocale?
}

struct InviteUserRequest: Encodable, Sendable {
    let username: String
    let displayName: String
    let roles: [UserRole]
    let customerId: String?
    let preferredLanguage: SupportedLocale?
}

struct UpdateUserRolesRequest: Encodable, Sendable {
    let roles: [UserRole]
    let customerId: String?

    private enum CodingKeys: String, CodingKey {
        case roles
        case customerId
    }

    func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(roles, forKey: .roles)
        try container.encode(customerId, forKey: .customerId)
    }
}

struct UpdateOwnProfileRequest: Encodable, Sendable {
    let displayName: String?
    let givenName: String?
    let familyName: String?
    let email: String?
    let phone: String?
    let preferredLanguage: SupportedLocale?
}

struct UpdatePreferencesRequest: Encodable, Sendable {
    let preferredLanguage: SupportedLocale
}

struct ProfileUpdateResponse: Codable, Sendable {
    let user: AuthSessionUser
}

struct PreferencesResponse: Codable, Sendable {
    let preferredLanguage: SupportedLocale?
}

struct UserUpdateResponse: Codable, Sendable {
    let user: UserDto
}
