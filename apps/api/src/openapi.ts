export function buildOpenApiDocument() {
  return {
    openapi: '3.1.0',
    info: {
      title: 'Checklist Management System API',
      version: '1.0.0',
      description: 'Fail-closed modular monolith API for multilingual field-service checklists.',
    },
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
      },
    },
    security: [{ bearerAuth: [] }],
    paths: {
      '/health': { get: { summary: 'Liveness probe', security: [] } },
      '/ready': { get: { summary: 'Readiness probe (PostgreSQL + storage)', security: [] } },
      '/api/v1/auth/invite': { post: { summary: 'Invite user and generate oral 8-char OTP' } },
      '/api/v1/auth/activate': {
        post: { summary: 'Activate account with username + OTP + newPassword', security: [] },
      },
      '/api/v1/auth/login': { post: { summary: 'Authenticate with username + password', security: [] } },
      '/api/v1/auth/refresh': { post: { summary: 'Rotate refresh token', security: [] } },
      '/api/v1/auth/logout': { post: { summary: 'Revoke refresh session' } },
      '/api/v1/auth/me': { get: { summary: 'Get authenticated user profile' } },
      '/api/v1/auth/sse-ticket': { post: { summary: 'Issue 60s single-use SSE stream ticket' } },
      '/api/v1/customers': { get: { summary: 'List customers' }, post: { summary: 'Create customer' } },
      '/api/v1/customers/{customerId}': {
        get: { summary: 'Get customer' },
        patch: { summary: 'Update customer' },
      },
      '/api/v1/sites': { get: { summary: 'List sites' }, post: { summary: 'Create site' } },
      '/api/v1/sites/{siteId}': { patch: { summary: 'Update site' } },
      '/api/v1/job-types': { get: { summary: 'List job types' }, post: { summary: 'Create job type' } },
      '/api/v1/users': { get: { summary: 'List users' } },
      '/api/v1/users/{userId}/deactivate': { post: { summary: 'Deactivate user' } },
      '/api/v1/users/me/preferences': { patch: { summary: 'Update own preferred language' } },
      '/api/v1/templates': { get: { summary: 'List templates' }, post: { summary: 'Create/upsert template' } },
      '/api/v1/templates/parse-document': {
        post: { summary: 'Upload document and extract draft template via local LLM' },
      },
      '/api/v1/templates/import': {
        post: { summary: 'Import canonical or reviewed template into database' },
      },
      '/api/v1/templates/{templateId}': {
        get: { summary: 'Get template with items' },
        patch: { summary: 'Update template metadata, job types, or items' },
      },
      '/api/v1/templates/{templateId}/job-types': {
        put: { summary: 'Replace job type associations and default flags for template' },
      },
      '/api/v1/templates/{templateId}/items': { post: { summary: 'Add template item' } },
      '/api/v1/templates/{templateId}/items/{itemId}': { patch: { summary: 'Update template item' } },
      '/api/v1/site-overrides': {
        get: { summary: 'List site overrides' },
        post: { summary: 'Create site add/subtract override' },
      },
      '/api/v1/site-overrides/{overrideId}': {
        patch: { summary: 'Update site add override' },
        delete: { summary: 'Deactivate site override' },
      },
      '/api/v1/sites/{siteId}/resolved-checklist': {
        get: { summary: 'Preview resolved base template + site overrides for a site' },
      },
      '/api/v1/jobs': { get: { summary: 'List role-scoped jobs' }, post: { summary: 'Schedule and assign job' } },
      '/api/v1/my-jobs/today': { get: { summary: 'Pre-generate and fetch today jobs for employee' } },
      '/api/v1/jobs/{jobId}': { get: { summary: 'Get job detail with translated items/notes/photos' } },
      '/api/v1/jobs/{jobId}/items/{itemId}': { patch: { summary: 'Toggle checklist item + audit + SSE' } },
      '/api/v1/jobs/{jobId}/notes': { post: { summary: 'Append note + translate + SSE' } },
      '/api/v1/jobs/{jobId}/time': { post: { summary: 'Start or stop time session with optional GPS metadata' } },
      '/api/v1/jobs/{jobId}/signoff': { post: { summary: 'Customer sign-off when requiresSignoff=true' } },
      '/api/v1/jobs/{jobId}/events': { get: { summary: 'Authenticated SSE stream for job updates' } },
      '/api/v1/jobs/{jobId}/photos': { post: { summary: 'Upload immutable JPEG exception photo' } },
      '/api/v1/jobs/{jobId}/photos/{photoId}': { get: { summary: 'Download authorized JPEG photo' } },
      '/api/v1/retention/run': { post: { summary: 'Run customer retention lifecycle job' } },
      '/api/v1/notifications': { get: { summary: 'List tenant notifications' } },
      '/api/v1/admin/overview': { get: { summary: 'System overview (sys_admin)' } },
      '/api/v1/admin/seed-catalog': { post: { summary: 'Seed Swedish standard catalog (sys_admin)' } },
      '/api/v1/room-blocks': { get: { summary: 'List room blocks' }, post: { summary: 'Create room block' } },
      '/api/v1/addons': { get: { summary: 'List add-on packages' }, post: { summary: 'Create add-on package' } },
      '/api/v1/catalog/addons': { get: { summary: 'Customer-bookable add-on catalog (customer/ops_lead)' } },
      '/api/v1/sites/{siteId}/rooms': { get: { summary: 'List site rooms' }, post: { summary: 'Create site room' } },
      '/api/v1/sites/{siteId}/addons/{addonId}': {
        put: { summary: 'Upsert site add-on config' },
        delete: { summary: 'Remove site add-on config' },
      },
      '/api/v1/templates/{templateId}/blocks': { put: { summary: 'Set room blocks attached to template' } },
      '/api/v1/jobs/{jobId}/addons': { post: { summary: 'Attach add-on to scheduled job' } },
      '/api/v1/sync/hems': { post: { summary: 'Trigger HEMS_Econ read-only master-data sync' } },
      '/api/v1/sync/runs': { get: { summary: 'List sync run audit history' } },
    },
  };
}
