# Security Specification — میزان البرکۃ (Meezan-ul-Barkat)

## 1. Data Invariants
1. **Default Deny**: All unmatched Firestore paths are strictly denied (`allow read, write: if false`).
2. **Admin Identity**: Only verified Google accounts (`request.auth.token.email_verified == true`) matching the store owner (`wakeelahmedsaeed@gmail.com`) or an explicit document in `/admins/{uid}` have admin access.
3. **PII Isolation**: Customer phone numbers and addresses in `/orders`, `/customers`, `/sales`, and `/udhar_entries` are strictly readable and listable ONLY by `isAdmin()`. Public users can never `get` or `list` `/orders`.
4. **Public Order Creation Integrity**: Unauthenticated customers may `create` documents in `/orders/{orderId}` ONLY if `status == 'pending'`, `convertedSaleId == ''`, `createdAt == request.time`, `updatedAt == request.time`, `orderItems` is a non-empty bounded list (`1..25`), and all required fields match strict type, length, and regex bounds with zero shadow keys (`keys().hasOnly(...)`).
5. **Duplicate Conversion Lock**: Once an order's `convertedSaleId` is set (non-empty), it is immutable and cannot be overwritten.
6. **Immutable Audit Fields**: `createdAt`, `orderNumber`, and `submissionKey` cannot be altered on update.

## 2. Dirty Dozen Adversarial Payloads
1. Unauthenticated `list` on `/orders` -> `PERMISSION_DENIED` (PII protection).
2. Unauthenticated `get` on `/orders/{orderId}` -> `PERMISSION_DENIED`.
3. Public order `create` with `status: 'converted'` -> `PERMISSION_DENIED` (state shortcutting).
4. Public order `create` with `isAdmin: true` ghost field -> `PERMISSION_DENIED` (`hasOnly` check).
5. Public order `create` with spoofed `createdAt` in the past -> `PERMISSION_DENIED` (`request.time` check).
6. Public order `create` with 1MB `customerAddress` -> `PERMISSION_DENIED` (`size() <= 300`).
7. Public order `create` with invalid document ID (`../../etc/passwd` or 500-char ID) -> `PERMISSION_DENIED` (`isValidId`).
8. Authenticated non-admin user attempting `list` on `/items` or `/sales` -> `PERMISSION_DENIED`.
9. Unverified email matching admin (`email_verified: false`) -> `PERMISSION_DENIED`.
10. Public order `create` with empty `orderItems: []` -> `PERMISSION_DENIED`.
11. Modifying `createdAt` on an existing `/items` or `/orders` document -> `PERMISSION_DENIED`.
12. Overwriting `convertedSaleId` on an already-converted order -> `PERMISSION_DENIED`.
