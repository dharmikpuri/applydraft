# Job post extraction tests (OCR)

## Automated tests

`cd backend && npm test` runs the parser, OCR queue and route tests with Node's built-in test runner: **81 / 81 pass**.

## Real screenshots

Two real LinkedIn hiring posts were sent to `POST /api/job-posts/extract` with a logged-in test user. The screenshots are not in the repo because they contain real people's names and emails.

### First run (straight after the Code0 build)

| Post | Emails | Company | Role |
|------|--------|---------|------|
| Frontend role, "Company: SiteRecon" written in the post | correct | SiteRecon ✅ | `#React` ❌ (picked from a hashtag line) |
| Full-stack role, two contact emails, company not written | both found, first is primary ✅ | `Propertyflowltd` ❌ | `again` ❌ (from "we are hiring again!") |

### After asking Code0 to fix the three misses

| Post | Emails | Company | Role | Time |
|------|--------|---------|------|------|
| SiteRecon post | peeyusha@… ✅ | SiteRecon (from text) ✅ | Frontend Developer ✅ | 1.9 s |
| PropertyFlow post | info@… (primary), simran@… ✅ | Propertyflow (from email domain) ✅ | null (no safe match, user fills it in) ✅ | 1.1 s |

The first OCR call takes about 15 s because tesseract.js downloads its English model once; it is cached in `backend/.tesseract-cache` (git-ignored).

**Known limitation:** OCR can misread a letter. In the second post it read `propertyflowltd` as `propertyflowtd` in the second email. The extracted fields are shown to the user for review before any email is drafted.

## Input checks

| Test | Expected | Got |
|------|----------|-----|
| Pasted text instead of an image | 200, fields extracted | 200 ✅ |
| Text file sent as `image/png` | 400 | 400 "Only PNG, JPG or WEBP images are allowed" ✅ |
| PDF instead of an image | 400 | 400 ✅ |
| 6 MB image | 400 | 400 "File too large. Maximum size is 5 MB" ✅ |
| No image and no text | 400 | 400 ✅ |
| No token | 401 | 401 ✅ |
| Image written to disk | never | `backend/uploads` unchanged ✅ |
