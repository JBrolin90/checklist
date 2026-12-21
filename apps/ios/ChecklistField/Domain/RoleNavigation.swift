import Foundation

enum RoleNavigation {
    static let rolePriority: [UserRole] = [.sysAdmin, .opsLead, .employee, .customer]
    static let workspaceOrder: [RoleScreenTarget] = [.opsLead, .employee, .customer]

    static func resolvePrimaryRole(_ roles: [UserRole]) -> UserRole {
        for candidate in rolePriority where roles.contains(candidate) {
            return candidate
        }
        return .employee
    }

    static func userHasRole(_ user: AuthSessionUser, _ allowed: UserRole...) -> Bool {
        let effective = user.effectiveRoles
        return allowed.contains { effective.contains($0) }
    }

    static func userHasRole(_ user: UserDto, _ allowed: UserRole...) -> Bool {
        let effective = user.effectiveRoles
        return allowed.contains { effective.contains($0) }
    }

    static func resolveRoleScreen(_ role: UserRole) -> RoleScreenTarget {
        switch role {
        case .employee: return .employee
        case .customer: return .customer
        case .opsLead, .sysAdmin: return .opsLead
        }
    }

    static func resolveAvailableScreens(_ roles: [UserRole]) -> [RoleScreenTarget] {
        let set = Set(roles.map(resolveRoleScreen))
        return workspaceOrder.filter { set.contains($0) }
    }
}
