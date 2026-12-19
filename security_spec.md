# obeeMotion Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Strict Account Isolation**: A user may only read, create, update, or delete their own `/users/{userId}` document and `/projects/{projectId}` documents where `ownerId == request.auth.uid`.
2. **PII Protection**: `/users/{userId}` contains private email PII; `list` is strictly denied (`allow list: if false;`) and `get` is restricted exclusively to `request.auth.uid == userId`.
3. **Verified Identity Enforcement**: All write operations require `request.auth != null && request.auth.token.email_verified == true`.
4. **Immutable Ownership & Timestamps**: `id`, `ownerId`, and `createdAt` can never be altered after creation. All `createdAt` / `updatedAt` timestamps must match `request.time`.
5. **Version Monotonicity**: Updating a project requires `incoming().version == existing().version + 1` to enforce optimistic concurrency across devices.
6. **Zero Shadow Fields & Bounded Strings**: Every document write passes a strict key allowlist (`hasAll` + `hasOnly` on create; `affectedKeys().hasOnly(...)` on update) and explicit `.size()` bounds on every string and ID.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Create**: Create `/projects/proj-1` with `request.auth == null`. -> `PERMISSION_DENIED`.
2. **Unverified Email Spoof**: Create `/projects/proj-1` with `email_verified: false`. -> `PERMISSION_DENIED`.
3. **Identity Spoofing on Create**: User A creates `/projects/proj-1` with `ownerId: "user-b"`. -> `PERMISSION_DENIED`.
4. **Cross-User Project Read**: User A reads User B's `/projects/proj-b`. -> `PERMISSION_DENIED`.
5. **Cross-User Project List Scraping**: User A lists `/projects` without `where('ownerId', '==', uid)`. -> `PERMISSION_DENIED`.
6. **PII Blanket Read / User Enumeration**: User A gets `/users/user-b` or lists `/users`. -> `PERMISSION_DENIED`.
7. **Shadow Ghost Field Injection**: User A creates or updates `/projects/proj-1` with an extra key `isAdmin: true`. -> `PERMISSION_DENIED`.
8. **Owner Hijack on Update**: User A updates `/projects/proj-1` changing `ownerId` to `"user-b"`. -> `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: User A creates `/projects/proj-1` with backdated `createdAt` instead of `request.time`. -> `PERMISSION_DENIED`.
10. **ID Poisoning**: User A creates `/projects/bad$id/with/../../1500chars` failing `isValidId()`. -> `PERMISSION_DENIED`.
11. **Value Poisoning (Oversized String / Bad Enum)**: User A updates `title` with a 500-char string or `aspectRatio: "99:99"`. -> `PERMISSION_DENIED`.
12. **Stale Version Overwrite**: User A updates `/projects/proj-1` without incrementing `version` (`version: 1` when existing is `1`). -> `PERMISSION_DENIED`.
