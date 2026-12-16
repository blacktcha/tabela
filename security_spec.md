# Security Specification — Tabela do Bar (Public Read, Owner-Only Write)

## Access Model
Per explicit user requirement ("deixa ela para qualquer um ver mas não poder editar apenas eu"), this application hosts a public read-only bar price catalog with no PII stored in Firestore (no user profiles, emails, phones, or addresses in collections). Anyone with the link may read categories, items, and item photos (`isPublic == true`), while ONLY the verified owner account (`hugo.fellows@gmail.com` with `request.auth.token.email_verified == true`) may create, update, or delete data.

## 1. Data Invariants
1. No unknown/ghost fields (`hasOnly` on create, `affectedKeys().hasOnly(...)` on update).
2. All document IDs match `^[a-zA-Z0-9_\-]+$` and are `<= 128` characters.
3. Every write operation (`create`, `update`, `delete`) across all collections strictly requires `isOwner()` (`request.auth != null && request.auth.token.email_verified == true && request.auth.token.email == 'hugo.fellows@gmail.com'`).
4. Every `BarItem.categoryId` must reference an existing document in `/bar_categories/{categoryId}` (checked via `existsAfter` so batch seeding/imports remain atomic).
5. Every `BarItemPhoto` document ID must match `itemId` and reference an existing `/bar_items/{itemId}` document.
6. `costPrice` and `counterPrice` must each be `null` or a number between `0` and `1000000`; `volumeMl` must be `null` or a positive number `<= 100000`.
7. `BarCategory.name` length `1..80`; `BarItem.name` length `1..120`.
8. `BarItemPhoto.dataUrl` must start with `data:image/(jpeg|png|webp);base64,` and stay `<= 200000` characters.
9. `createdAt` equals `request.time` on create and is immutable on update; `updatedAt` equals `request.time` on both create and update.
10. `bar_meta` only permits the sentinel ID `main`.
11. All `allow list` rules explicitly enforce `resource.data.isPublic == true`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated write attempt**: Anonymous/unauthenticated user calling `setDoc` or `updateDoc` on `/bar_items/it_1`
2. **Non-owner authenticated write attempt**: Signed-in Google user `other@gmail.com` (`email_verified: true`) attempting to update `counterPrice` on `/bar_items/it_1`
3. **Email spoofing with unverified email**: User with `email: "hugo.fellows@gmail.com"` and `email_verified: false` attempting to create `/bar_categories/cat_new`
4. **Shadow field on category create**: Owner creating `{ name: "Vinhos", sortOrder: 1, isPublic: true, isAdmin: true, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }`
5. **Oversized category name**: Owner creating `{ name: "A".repeat(81), sortOrder: 1, isPublic: true, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }`
6. **Invalid category ID (ID poisoning)**: Owner writing to path `/bar_categories/bad$id with spaces`
7. **Negative counter price**: Owner creating `{ categoryId: "cat_cerveja", name: "Skol", costPrice: 3, counterPrice: -5, hasPhoto: false, sortOrder: 0, isPublic: true, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }`
8. **Type poisoning on price**: Owner updating `{ counterPrice: "6,00" }` (string instead of number/null)
9. **Orphan item create**: Owner creating `{ categoryId: "cat_does_not_exist", name: "Teste", ... }`
10. **Immutable `createdAt` tampering**: Owner updating `createdAt` on an existing `bar_items` doc
11. **Non-image data URL / XSS vector**: Owner writing `{ itemId: "it_1", dataUrl: "data:text/html;base64,PHNjcmlwdD4=", isPublic: true, updatedAt: serverTimestamp() }`
12. **Arbitrary sentinel doc write**: Writing to `/bar_meta/hacked` instead of `/bar_meta/main`
