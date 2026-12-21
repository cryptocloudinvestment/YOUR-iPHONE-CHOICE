# Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. Guest checkout can **create** an order document in `/orders/{orderId}` only with `status == 'pending'`, `paymentStatus == 'awaiting_gateway'`, server timestamp `request.time` for `createdAt` and `updatedAt`, valid bounded field sizes, and `id == orderId`.
2. Guest buyers and unauthenticated users can **never** `get`, `list`, `update`, or `delete` `/orders/{orderId}` or `/inquiries/{inquiryId}` (strict PII isolation).
3. Only a verified administrator (`request.auth.token.email_verified == true` for `youriphonechoice@gmail.com` or `convickystore9@gmail.com`, or listed in `/admins/{uid}`) can `get`, `list`, `update`, or `delete` `/orders/{orderId}` and `/inquiries/{inquiryId}`.
4. Order updates by admins preserve immutable fields (`id`, `orderNumber`, `createdAt`) and require `updatedAt == request.time`.
5. No user can self-assign admin privileges by writing to `/admins/{uid}`.

## 2. Dirty Dozen Attack Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated `get` on `/orders/order-123` (PII read attempt).
2. Unauthenticated `list` on `/orders` (PII scraping attempt).
3. Authenticated non-admin user `list` on `/orders` (PII scraping attempt).
4. Spoofed admin email with `email_verified: false` reading `/orders`.
5. Guest order `create` with `status: 'approved'` (initial state shortcutting).
6. Guest order `create` with extra ghost field `isAdminApproved: true` (shadow field).
7. Guest order `create` with client-forged `createdAt` not equal to `request.time`.
8. Guest order `create` with oversized `orderId` (> 128 chars) or invalid characters `../admin`.
9. Guest order `create` with > 120 char `customerName` or > 600 char `itemsSummary` (resource poisoning).
10. Admin `update` on `/orders/order-123` mutating immutable `createdAt` or `orderNumber`.
11. Non-admin `create` on `/admins/attackerUid` (`role: 'admin'`) (privilege escalation).
12. Unauthenticated `list` or `update` on `/inquiries`.
