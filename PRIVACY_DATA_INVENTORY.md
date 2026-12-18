# Roomora Privacy Data Inventory

Use this inventory when completing Google Play Data Safety and Apple App Privacy. Re-check it against the final production backend and every added SDK before submission.

## Collected Data

| Data | Required | Linked to user | Purpose |
| --- | --- | --- | --- |
| Name and email | Yes | Yes | Account creation, login, invitations, shared-home identity |
| Internal user ID | Yes | Yes | Authentication, authorization, record ownership |
| Phone number | Optional | Yes | Profile and roommate contact convenience |
| IBAN | Optional | Yes | Let roommates send money outside Roomora |
| Profile photo | Optional | Yes | Profile personalization |
| House membership and invitations | Feature dependent | Yes | Shared-home collaboration |
| Expenses, bills, balances, payments | Feature dependent | Yes | Core expense-sharing service |
| Receipt/invoice images and extracted text | Optional | Yes | Receipt scan and expense creation |
| House notes and user-entered descriptions | Optional | Yes | Shared-home organization |
| Food preferences, dietary choices, and selected allergens | Optional | Yes | Personal and shared meal planning |
| Precise or approximate location selected for nearby market prices | Optional | Yes when saved in preferences/plans | Find nearby stores and estimate grocery prices |
| Authentication and limited security logs | Yes | Yes or pseudonymous | Account security, abuse prevention, troubleshooting |

## Third Parties

- Apple and Google receive authentication data only when the user chooses their login method.
- A configured OCR provider may receive a receipt image for text/amount extraction when the user starts receipt scanning.
- Market Fiyatı receives coordinates rounded to two decimal places and a search radius to find nearby markets and prices. Location may be stored with saved meal preferences or plans.
- No advertising SDK, cross-app tracking SDK, or data broker integration is currently included.
- Data is not sold and is not used for targeted advertising.

## Permissions

- Camera: optional; receipt capture or taking a profile photo.
- Photo library: optional; selecting a receipt or profile photo.
- Location: optional foreground access for nearby market prices and address selection; no background location.
- No contacts, microphone, Bluetooth, device health, or background tracking permission is required.

## Retention And Deletion

- Account/profile data is retained while the account is active.
- In-app deletion is at Settings -> Delete My Account.
- External deletion requests are available at `/account-deletion.html`.
- Deletion removes profile/contact data, profile image, verification codes, invitations, active memberships, food preferences, and personal meal plans.
- Previously shared financial records may remain linked to an anonymized inactive user to preserve other household members' balances and record integrity. This is disclosed in the privacy policy.

## Store Form Guidance

- Google Play: declare personal info, financial info, photos, app activity/user content, account identifiers, optional location, and user-entered allergy information as applicable. Mark optional fields and optional receipt scanning accurately.
- Apple: declare the same data types as linked to the user's identity when stored with the Roomora account. Do not declare tracking unless the implementation changes.
- Both stores: include SDK-side collection, even if Roomora does not read that data directly.
- Production transport must use HTTPS; do not claim encryption in transit until the public TLS endpoint is working.
