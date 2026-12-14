# Resume stored in MongoDB (for Vercel)

Vercel functions have no lasting disk, so the resume PDF moved from `backend/uploads` into the profile document in MongoDB (`resume.data`, left out of normal reads). Run on 14 Dec 2026 against the real MongoDB Atlas database with two throwaway users, deleted afterwards.

| # | Test | Got | Result |
|---|------|-----|--------|
| 1 | Download before any upload | 404 | PASS |
| 2 | Upload a PDF | 200 | PASS |
| 3 | Download returns the same bytes | 200, 51 200 bytes, identical | PASS |
| 4 | Download headers | `application/pdf`, `attachment; filename="My Resume.pdf"` | PASS |
| 5 | Download not cacheable | `Cache-Control: no-store` | PASS |
| 6 | Replace the resume, download gives the new PDF | identical | PASS |
| 7 | Text file renamed to `.pdf` | 400 "Only PDF files are allowed" | PASS |
| 8 | PDF over 2 MB | 400 "File too large. Maximum size is 2 MB" | PASS |
| 9 | Failed uploads keep the last good PDF | unchanged | PASS |
| 10 | `GET /api/profile` shows only the file name and date, never the PDF | 384-character response | PASS |
| 11 | Another user asks for their own (missing) resume | 404 | PASS |
| 12 | Nothing written to `backend/uploads` | 0 files before and after | PASS |
| 13 | PDF stored in MongoDB | 81 920 bytes, matches the `size` field | PASS |

The real Gemini run from [gemini-tests.md](gemini-tests.md) was repeated after the change: **20 / 20 pass**. Gemini received the resume from MongoDB and wrote a 51-word email that claimed no skills outside the resume.

`npm test`: **200 / 200 pass** (fixtures now hold the PDF bytes instead of writing files).
