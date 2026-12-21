import Foundation

extension APIClient {
    func listUsers() async throws -> UsersResponse {
        try await request("/api/v1/users")
    }

    func listCustomers() async throws -> CustomersResponse {
        try await request("/api/v1/customers")
    }

    func listSites() async throws -> SitesResponse {
        try await request("/api/v1/sites")
    }

    func listTemplates() async throws -> TemplatesResponse {
        try await request("/api/v1/templates", includeLang: true)
    }

    func listNotifications() async throws -> NotificationsResponse {
        try await request("/api/v1/notifications")
    }

    func inviteUser(_ payload: InviteUserRequest) async throws -> InviteUserResult {
        let data = try encodeBody(payload)
        return try await request("/api/v1/auth/invite", method: "POST", bodyData: data)
    }

    func updateUserRoles(userId: String, payload: UpdateUserRolesRequest) async throws -> UserUpdateResponse {
        let data = try encodeBody(payload)
        return try await request("/api/v1/users/\(userId)/roles", method: "PATCH", bodyData: data)
    }

    func updateSite(siteId: String, baseTemplateId: String?) async throws -> SiteUpdateResponse {
        let data = try encodeBody(UpdateSiteRequest(baseTemplateId: baseTemplateId))
        return try await request("/api/v1/sites/\(siteId)", method: "PATCH", bodyData: data)
    }

    func getSiteResolvedChecklist(siteId: String, templateId: String? = nil) async throws -> SiteResolvedChecklistResponseDto {
        let q = templateId.map { "?templateId=\($0)" } ?? ""
        return try await request("/api/v1/sites/\(siteId)/resolved-checklist\(q)", includeLang: true)
    }

    func createSiteOverride(_ payload: CreateSiteOverrideRequest) async throws -> OverrideResponse {
        let data = try encodeBody(payload)
        return try await request("/api/v1/site-overrides", method: "POST", bodyData: data)
    }

    func deleteSiteOverride(overrideId: String) async throws -> OverrideResponse {
        try await request("/api/v1/site-overrides/\(overrideId)", method: "DELETE")
    }
}
