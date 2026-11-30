# EcoTrack AI — Firestore Security Specification (Phase 0)

## 1. Data Invariants

1. **PII Isolation**: User emails (`users/{userId}.email`) and household metadata live exclusively in `users/{userId}` and are readable/writable only by the owning UID (`request.auth.uid == userId`). The `leaderboard/{userId}` collection contains zero PII (no email, phone, or street address) and is listable by signed-in users only where `resource.data.optInLeaderboard == true`.
2. **Identity Integrity**: Every document in `scans/{scanId}` and `redemptions/{redemptionId}` must have `userId == request.auth.uid`, and `userId` and `createdAt` are immutable after creation.
3. **Anti-Cheat Point Bounds**: Users initialize with `0` points (`Seedling` tier). Points can only increment by bounded per-action caps (`<= 50` per scan, `<= 100` per disposal confirmation, `<= 200` per transaction) and can only decrement when creating a valid `RewardRedemption`.
4. **Terminal State Locking**: Once a `WasteScan` transitions `disposalConfirmed: false -> true`, it can never be updated again to re-claim disposal bonus points.
5. **Temporal Integrity**: All `createdAt` and `updatedAt` timestamps must strictly equal `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Identity Spoofing on Scan Create**: Authenticated as `userA`, attempt `create` on `/scans/scan_1` with `userId: "userB"`. Expected: `PERMISSION_DENIED`.
2. **Ghost Field Injection (Shadow Update)**: Authenticated as `userA`, attempt `create` on `/users/userA` with `{ ..., isAdmin: true }`. Expected: `PERMISSION_DENIED`.
3. **Point Inflation Attack**: Authenticated as `userA`, attempt `update` on `/users/userA` setting `totalPoints: 999999, lifetimePointsEarned: 999999`. Expected: `PERMISSION_DENIED`.
4. **Double-Dip Disposal Points**: Authenticated as `userA`, attempt `update` on `/scans/scan_confirmed` (already `disposalConfirmed: true`) to increment `pointsAwarded`. Expected: `PERMISSION_DENIED`.
5. **PII Cross-User Read**: Authenticated as `userA`, attempt `get` on `/users/userB`. Expected: `PERMISSION_DENIED`.
6. **Blanket User List Scraping**: Authenticated as `userA`, attempt `list` on `/users`. Expected: `PERMISSION_DENIED`.
7. **Opted-Out Leaderboard Scraping**: Authenticated as `userA`, attempt `get` on `/leaderboard/userB` where `optInLeaderboard == false`. Expected: `PERMISSION_DENIED`.
8. **ID Poisoning Attack**: Authenticated as `userA`, attempt `create` on `/scans/bad$id!@#` or a 500-char ID. Expected: `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: Authenticated as `userA`, attempt `create` on `/scans/scan_2` with `createdAt` set to a past client date instead of `request.time`. Expected: `PERMISSION_DENIED`.
10. **Invalid Material Category Injection**: Authenticated as `userA`, attempt `create` on `/scans/scan_3` with `materialCategory: "Nuclear Waste"`. Expected: `PERMISSION_DENIED`.
11. **Array Exhaustion / Type Poisoning**: Authenticated as `userA`, attempt `create` on `/scans/scan_4` with `reuseSuggestions: [12345]` or 12 items. Expected: `PERMISSION_DENIED`.
12. **Redemption Ledger Tampering**: Authenticated as `userA`, attempt `delete` or `update` on `/redemptions/red_1`. Expected: `PERMISSION_DENIED`.
