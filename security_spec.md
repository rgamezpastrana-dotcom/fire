# Security Specification — Site Visit Counter (`/siteStats/visits`)

## 1. Data Invariants
1. **Singleton Document ID**: Only `/siteStats/visits` may be read (`get`), created, or updated. Any other document ID in `/siteStats/{statId}` or any other collection is strictly denied.
2. **No Collection Listing**: `list` on `/siteStats` is strictly forbidden (`allow list: if false`).
3. **Strict Schema & Zero Shadow Fields**: Document keys MUST be strictly `['totalVisits', 'createdAt', 'updatedAt']` — no extra fields (`isAdmin`, `role`, `notes`, etc.) are permitted.
4. **Atomic +1 Monotonic Counter**:
   - On `create`: `totalVisits` MUST be an integer equal to `1`.
   - On `update`: `totalVisits` MUST be an integer equal to `existing().totalVisits + 1`. Decrements, resets, jumps (`+100`), floats, and non-integers are denied.
5. **Temporal Integrity & Immutability**:
   - `createdAt` and `updatedAt` MUST equal `request.time` on `create`.
   - `createdAt` is immutable on `update` (`incoming().createdAt == existing().createdAt`), and `updatedAt` MUST equal `request.time`.
6. **Non-Deletable**: `delete` is strictly denied (`allow delete: if false`).
7. **Zero PII**: No email, IP, user ID, or personal information is stored.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return `PERMISSION_DENIED`)
1. **Shadow Field Injection on Create**: `{ "totalVisits": 1, "createdAt": "<serverTime>", "updatedAt": "<serverTime>", "isAdmin": true }`
2. **Shadow Field Injection on Update**: `{ "totalVisits": 2, "createdAt": "<orig>", "updatedAt": "<serverTime>", "ghostField": "injected" }`
3. **Arbitrary Initial Count Spoofing**: `create` with `{ "totalVisits": 999999, "createdAt": "<serverTime>", "updatedAt": "<serverTime>" }`
4. **Counter Jump Attack on Update**: `update` changing `totalVisits` from `5` to `500`
5. **Counter Reset / Decrement Attack**: `update` changing `totalVisits` from `5` to `0` or `4`
6. **Value Poisoning (String/Type Mismatch)**: `update` setting `totalVisits` to `"1000"` or `true`
7. **Client Timestamp Forgery on Create**: `create` with client-supplied `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`
8. **Immutable `createdAt` Tampering on Update**: `update` modifying `createdAt` while incrementing `totalVisits`
9. **ID Poisoning (Arbitrary Document ID)**: `create` at `/siteStats/custom_doc` or `/siteStats/<1500-char-junk>`
10. **Collection Enumeration (`list`)**: `getDocs(collection(db, 'siteStats'))`
11. **Destructive Delete Attempt**: `deleteDoc(doc(db, 'siteStats', 'visits'))`
12. **Unprotected Catch-All Collection Write**: `setDoc(doc(db, 'unknownCollection', 'x'), { foo: 'bar' })`
