# API Contract — Vendor Store Settings

This file lists the endpoints the vendor settings area uses today, and the
endpoints later phases will need. Planned endpoints are marked **NOT BUILT**.
Do not assume they exist.

All existing routes are scoped by the session (`req.user.storeId`). The client
never sends a store id for authorization.

## Existing endpoints (used now)

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/stores/my-store` | Load the vendor's store. |
| PUT | `/api/stores/my-store` | Save the whole settings object. |
| POST | `/api/stores/onboarding-link` | Start Stripe Connect onboarding. |
| GET | `/api/auth/me` | Restore the session and role. |

Notes:

- `PUT /api/stores/my-store` accepts `name`, `description`, `logo`,
  `coverImage`, `location`, `contactInfo`, `bankDetails`, `cancellationPolicy`,
  `responseWindowHours`, and `paymentWindowHours`.
- The server regenerates `slug` when `name` changes.
- There is no settings version, ETag, or 409 conflict response today.
- There are no per-section endpoints and no field-level 422 mapping in the
  current response shape.

## Planned endpoints (NOT BUILT — backend work required)

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/vendor/store/settings` | Load all sections plus a version. |
| PATCH | `/api/vendor/store/profile` | Save profile fields and return a new version. |
| PUT | `/api/vendor/store/visuals` | Save logo, cover, and gallery. |
| PATCH | `/api/vendor/store/contact` | Save contact and address. |
| PUT | `/api/vendor/store/hours` | Save opening hours and closures. |
| POST / PATCH / DELETE | `/api/vendor/store/locations/:id` | Pickup and return locations. |
| PATCH | `/api/vendor/store/booking-rules` | Save booking rules. |
| GET / PUT | `/api/vendor/store/payout-method` | Read and save a masked payout method. |
| POST | `/api/vendor/store/payout-method/otp` | Send the bank change OTP. |
| POST | `/api/vendor/store/payout-method/verify` | Verify the OTP. |
| GET | `/api/vendor/store/audit` | Sensitive change history. |
| POST | `/api/uploads/sign` | Signed upload URL. |
| GET | `/api/vendor/store/slug-availability` | Check a requested store name. |

## Needed response changes

- Add `version` to the settings payload and require it on updates.
- Return `409` when the sent version is older than the stored version.
- Return `422` with `{ errors: [{ path, msg }] }` for field errors.
- Keep `slug` stable on name change, or return the new slug with a clear notice.
- Never return a full bank account number. Return a masked value only.
