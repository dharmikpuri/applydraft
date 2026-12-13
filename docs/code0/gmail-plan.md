# Save to Gmail Drafts (Google OAuth, gmail.compose)

## Context

Users generate application emails in ApplyDraft but still copy them into Gmail by hand. This adds a
one-time Google connection (scope `https://www.googleapis.com/auth/gmail.compose` only) and a button
endpoint that puts the email — with the user's resume PDF attached — straight into their Gmail Drafts.
The `saved_to_gmail` status already exists on Application; nothing set it until now.

## Defaults I chose (the request did not say; easy to change)

- **No new dependency.** Google's OAuth and Gmail REST endpoints are called with Node's global `fetch`
  (as `services/gemini.js` effectively does through its SDK). Tests mock `globalThis.fetch`, same as the
  Gemini tests. `googleapis` would add ~100 MB of packages for four HTTP calls.
- **State** is a JWT signed with `JWT_SECRET`, `aud: "gmail-oauth"`, `sub: <userId>`, random `nonce`,
  10-minute expiry. The callback is a browser redirect with no bearer token, so the state is what ties
  the code to the user; a login token can't be replayed as a state (different audience) and vice versa.
- Consent URL uses `access_type=offline` and `prompt=consent` so Google always returns a refresh token.
  A callback without one redirects to `?gmail=error`.
- Saving a draft again for the same application creates a new Gmail draft and overwrites `gmailDraftId`.
- If Google says the refresh token is dead (`invalid_grant`), the stored token is cleared and the user
  gets **400 "Gmail is not connected"** so the UI shows "connect" again.
- Disconnect clears the stored token even if Google's revoke call fails (logged), and returns 200.

## Approach

1. **`utils/tokenCrypto.js`** — `encrypt(plain)` / `decrypt(stored)` with AES-256-GCM, random 12-byte IV,
   stored as `iv:authTag:ciphertext` (base64). Key from `TOKEN_ENCRYPTION_KEY`, 32 bytes as 64 hex chars;
   missing/wrong length throws a clear config error (→ 500 at connect/callback, 502 never leaks it).
2. **`models/User.js`** — add `gmail: { refreshToken: { type: String, select: false }, connectedAt: Date }`.
   `select: false` like `password`, so the encrypted token is only loaded where explicitly asked for.
   `toPublicUser` in authController is already an allow-list, so nothing leaks there.
3. **`models/Application.js`** — add `gmailDraftId: { type: String, default: "" }`; `toPublicApplication`
   adds `gmailDraftId` (an id, not a token).
4. **`services/gmail.js`** — `GmailError` class (like `GeminiError`), `isConfigured()`,
   `buildConsentUrl(state)`, `exchangeCode(code)` → refresh token, `getAccessToken(refreshToken)`,
   `revokeToken(token)`, `buildMimeMessage({ to, subject, body, attachment })` and `createDraft(accessToken, raw)`.
   MIME: `multipart/mixed`, text/plain UTF-8 part (base64), PDF part (base64, 76-char lines), subject as
   RFC 2047 `=?UTF-8?B?…?=`, CR/LF stripped from header values, filename sanitised; `raw` is base64url.
   Timeouts via `AbortSignal.timeout`. Any non-2xx / network failure → `GmailError` (with `invalidGrant` flag).
5. **`controllers/gmailController.js`** — same shape as profileController (try/catch, `{ success, message }`,
   `console.error("X Error:")`, generic 500):
   - `connect` → `{ success, url }`; 500 "Gmail is not configured" if env vars missing.
   - `callback` → verifies state (aud, expiry, user still exists), exchanges code, saves encrypted token +
     `connectedAt`, redirects `CLIENT_URL/profile?gmail=connected`; any problem (bad/expired state, `error=`
     from Google, failed exchange) redirects `?gmail=error`. Never JSON, never echoes the token.
   - `status` → `{ success, connected, connectedAt }`.
   - `disconnect` → decrypt, revoke, `$unset gmail`; 200 "Gmail disconnected" (also when already disconnected).
6. **`createGmailDraft`** in applicationController (POST `/api/applications/:id/gmail-draft`):
   invalid id / not the user's → 404; no stored token → 400 "Please connect Gmail first";
   no `jobPost.primaryEmail` → 400 "This application has no recipient email"; no resume (reuses
   `readResume`, same resumes-folder guard) → 400 "Please upload your resume first"; Gmail failure → 502
   "Could not save the draft to Gmail, please try again"; success → sets `gmailDraftId` and
   `status: "saved_to_gmail"`, returns `toPublicApplication`. Shares the per-user rate limiter style:
   a small limiter (10/min) since each call hits Google.
7. **Routes** — `routes/gmailRoutes.js`: `/connect`, `/status`, `/disconnect` behind `protect`; `/callback`
   public (state-authenticated). Mounted at `/api/gmail` in `app.js`. Add the draft route to applicationRoutes.
8. **`.env.example`** — `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`,
   `GOOGLE_REDIRECT_URI=http://localhost:5000/api/gmail/callback`, `TOKEN_ENCRYPTION_KEY=` with a comment
   on generating it (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`).
9. **Tests** (`tests/gmail.test.js`, node:test, `mock.method` on models, `globalThis.fetch` mocked, no DB, no Google):
   - tokenCrypto: round-trip, tampered ciphertext/tag fails, bad key rejected, two encryptions differ.
   - MIME: headers, base64 parts, CRLF injection in subject is neutralised, attachment present, base64url raw.
   - consent URL: only the gmail.compose scope, offline + consent, state included.
   - state: valid accepted; expired, wrong audience (a login JWT), tampered, other secret rejected.
   - callback: connected redirect + encrypted (not plain) token saved; error redirects for bad state,
     Google `error=`, failed exchange, no refresh token.
   - status / disconnect (revoke called with the token; cleared even if revoke fails).
   - gmail-draft: 404, 400 ×3, 502 (and invalid_grant clears token → 400), success sets id + status;
     no response body anywhere contains the refresh or access token.

## Risks

- A leaked `TOKEN_ENCRYPTION_KEY` plus DB access exposes Gmail compose access; changing the key makes stored
  tokens undecryptable (users must reconnect — handled as "not connected"). No key rotation in scope.
- Google OAuth apps in "testing" mode only allow listed test users; refresh tokens there expire after 7 days.
  That is Google Cloud console setup, out of scope.
- No frontend changes: the profile page reading `?gmail=` and the "Save to Gmail" button are not in this plan.
- Undo: revert the commits; the new User/Application fields are additive and ignored by old code.

## Verification

`npm --prefix backend test` — all existing 130+ tests plus the new Gmail tests pass. Security Reviewer
looks over the OAuth/crypto code after the build.
