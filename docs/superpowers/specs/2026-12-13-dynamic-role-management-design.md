# Dynamic role management design

## Intent

Give super admins a Data Master page for creating, editing, and removing named user roles, similar to the Slot Jadwal ASAS management page. Each role combines an existing account/data profile with an allowlist of SIAPOS modules. When creating or editing a user, an administrator assigns one of the configured roles.

## Goals

- Let only `super_admin` manage role definitions.
- Let a role definition choose a base profile (`admin`, `guru`, `siswa`, or `wali`) and the modules it may access.
- Use the selected base profile for existing domain identity and data-scope behavior; module permissions further restrict reachable features.
- Apply module authorization on server-rendered pages, middleware-protected routes, and API endpoints, not only in the sidebar.
- Keep built-in roles and the `super_admin` safety boundary protected.
- Prevent deleting a role while users are assigned to it.

## Non-goals

- Creating new domain/data profiles beyond Admin, Guru, Siswa, and Wali.
- Configuring per-action permissions such as separate view/create/edit/delete grants.
- Reworking Wali features or implementing the currently deferred Wali pages.
- Persisting notification preferences or changing notification delivery.
- Allowing role definitions to grant privileges beyond the selected base profile.

## Approaches

1. **Dynamic role labels with inherited profile permissions.** A custom role chooses a built-in profile and inherits its entire access. Simpler, but cannot provide the requested per-module selection. Rejected.
2. **Dynamic roles with a base profile and module allowlist.** Each role selects an existing data profile and specific modules. This matches the requested workflow while preserving the domain assumptions used by current services. Selected.
3. **Fully configurable action-level permissions.** Add separate view/create/edit/delete permissions per module. More granular, but significantly expands the UI, policy model, and API migration beyond the requested module access.

## Design

### Role catalog

- Add a Data Master route and sidebar entry named **Role Pengguna**, using the existing CRUD interaction patterns from Slot Jadwal ASAS.
- The list shows role name, base profile, selected modules, and assigned-user count.
- Create/edit captures a role name, one base profile, and a checklist of allowlisted application modules.
- Super admins can create, edit, and delete custom roles. Only custom roles are editable or removable; built-in roles are immutable.
- Seed built-in roles for the existing profiles and preserve their current access by default. The `super_admin` role remains immutable and cannot be assigned by non-super-admin users.
- Require at least one module for a custom role.
- A custom role with assigned users cannot be deleted; the UI explains that users must first be reassigned.
- Module identifiers are a server-owned allowlist mapped to routes and APIs; clients cannot submit arbitrary route patterns or permissions.
- Derive the canonical module list from the current sidebar's functional sections, and explicitly map nested pages and APIs to those module identifiers. Sensitive platform routes are separately classified and never granted by ordinary module permissions.

### User assignment and compatibility

- User create/edit forms select a configured role. The selected role provides both the base profile and module allowlist. Only super admins may assign custom roles; ordinary admins retain current ordinary-user management but cannot grant a custom role or `super_admin`.
- Add a role-definition table and a required user relation to it. Keep the existing enum as the role's base profile so existing data-scoping and identity-specific code can continue to use a typed profile; migrate existing users to seeded built-in definitions.
- Preserve the selected base profile in the authenticated session for existing data-scoping behavior. Add the configured module grants to the session through a server-validated role lookup.
- Existing feature-specific data scopes remain in force; module grants only narrow feature reachability and never widen record-level scope.

### Authorization enforcement

- Sidebar items are filtered by the configured module allowlist for a clear UX.
- Server page/middleware access checks resolve module access and reject direct navigation to disallowed modules.
- API handlers enforce the same module permission on every request before reading or mutating module data. Hidden menu items are not a security boundary.
- Super-admin retains full access. Other roles must satisfy both their base-profile/data-scope rules and the module allowlist.
- Protect authentication, role management, account recovery, and other platform-sensitive routes explicitly; custom grants must not imply super-admin capabilities.
- Return the standard forbidden response/redirect and avoid exposing internal permission mappings.
- Role catalog management and built-in role assignment are restricted to super admins. A super admin cannot edit or delete the built-in `super_admin` definition.

## Constraints and calls

- The existing Prisma `Role` enum and `UserRole` TypeScript union are fixed to built-in profiles, while middleware, sidebar, and API services branch directly on those values. Supporting custom role definitions therefore requires a database migration and an authorization compatibility layer.
- User chose base profile plus module-level access; action-level permissions are out of scope for the first version.
- Built-in roles are immutable; custom roles require a profile and at least one module. These are implementation safety calls, not additional user-facing configuration choices.
- Existing Wali behavior remains deferred; a Wali-based custom role does not make unfinished Wali screens functional.
- No dependencies are required.
- Do not merge or switch branches as part of implementation.

## Verification

- Migration preserves all existing users' profiles and access.
- Tests cover role CRUD authorization, built-in-role protections, assigned-role deletion refusal, module allowlist validation, sidebar/page/API enforcement, and data-scope preservation.
- Tests prove a custom role cannot gain access by calling a protected API directly or by submitting an unrecognized module identifier.
- Typecheck, lint, focused tests, and production build pass before staging deployment.
- Staging validates existing built-in roles and at least one custom role for each supported base profile.
