# Auth API tests

Run on 12 Dec 2026 against the real MongoDB Atlas database. Test users were deleted afterwards.

| # | Test | Expected | Got | Result |
|---|------|----------|-----|--------|
| 1 | Signup with valid data | 201 + token + user | 201 | PASS |
| 2 | Signup with the same email again (uppercase) | 409 | 409 | PASS |
| 3 | Signup with missing name | 400 | 400 | PASS |
| 4 | Signup with invalid email | 400 | 400 | PASS |
| 5 | Signup with 5-character password | 400 | 400 | PASS |
| 6 | Signup with empty body | 400 | 400 | PASS |
| 7 | Login with correct details | 200 + token | 200 | PASS |
| 8 | Login with wrong password | 401 "Invalid email or password" | 401 | PASS |
| 9 | Login with unknown email | 401 "Invalid email or password" | 401 | PASS |
| 10 | Login with missing password | 400 | 400 | PASS |
| 11 | GET /me with a valid token | 200 + user | 200 | PASS |
| 12 | GET /me without a token | 401 | 401 | PASS |
| 13 | GET /me with a tampered token | 401 | 401 | PASS |
| 14 | Password stored in MongoDB | bcrypt hash, not plain text | `$2b$...` | PASS |

No response contained a `password` field.
