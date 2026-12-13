# Job post extraction endpoint (screenshot OCR or pasted text)

## Context

Users want to drop in a screenshot of a job post (or paste its text) and get back the
contact email(s), company name and job role, so ApplyDraft can prefill an application.
OCR is done locally with tesseract.js. The image is never written to disk.

## Approach

New protected route `POST /api/job-posts/extract`, built the same way as the profile feature
(`router.use(protect)`, controller returns `{ success, message, ... }`, 400 for bad input,
generic "Server error" on 500).

1. **Dependency** — `npm --prefix backend install tesseract.js`.

2. **`backend/config/multer.js`** — add `uploadJobPostImage`:
   - `multer.memoryStorage()` — the file only ever lives in a Buffer, so nothing reaches disk
     and there is nothing to clean up.
   - `fileFilter` allows `image/png`, `image/jpeg`, `image/webp`; anything else → 400
     "Only PNG, JPG or WEBP images are allowed".
   - `limits: { fileSize: 5 MB, files: 1, fields: 0, parts: 1 }` (same single-part rule as
     the resume upload). `LIMIT_FILE_SIZE` → 400 "File too large. Maximum size is 5 MB".
   - Field name: `image`. The middleware only runs for `multipart/form-data` requests, so a
     JSON request passes straight through to the controller.

3. **`backend/services/ocr.js`** — one lazily created, reused tesseract.js worker (English),
   `recognizeImage(buffer) → text`. If the worker errors it is discarded and recreated on the
   next call. Reusing it avoids reloading the language model on every request.

4. **`backend/utils/jobPostParser.js`** — pure functions, no I/O:
   - `detectImageType(buffer)` — magic bytes: PNG `89 50 4E 47 0D 0A 1A 0A`,
     JPEG `FF D8 FF`, WEBP `RIFF....WEBP`. Must also match the declared mimetype.
   - `extractEmails(text)` — regex, lowercased, de-duplicated, in order of appearance;
     also handles common OCR noise (spaces around `@`/`.`, trailing punctuation).
   - `extractCompanyName(text)` — labelled lines first (`Company:`, `Organization:`,
     `Employer:`), then phrases like "Join X", "X is hiring", "at X".
   - `companyFromEmailDomain(email)` — e.g. `hr@acme-labs.co.in` → "Acme Labs".
     **Default:** free-mail domains (gmail, yahoo, outlook, hotmail, icloud, proton, etc.)
     give no guess, since "Gmail" is never the company.
   - `extractJobRole(text)` — labelled lines (`Role:`, `Position:`, `Job Title:`,
     `Designation:`, `Opening:`), then "hiring (a/an) X", "looking for (a/an) X".
   - `parseJobPost(text)` → the result object below.

5. **`backend/controllers/jobPostController.js`** — `extractJobPost`:
   - If `req.file`: check signature with `detectImageType`, mismatch → 400 "Only PNG, JPG or
     WEBP images are allowed"; OCR the buffer; drop the buffer reference afterwards.
   - Else if `req.body.text` is a non-empty string (max 20,000 chars) → use it directly.
   - Else → 400 "Please upload a job post image or paste its text".
   - OCR returned no text → 422 "Could not read any text from the image".
   - Response:
     ```json
     {
       "success": true,
       "message": "Job post extracted successfully",
       "jobPost": {
         "source": "image" | "text",
         "emails": ["hr@acme.com", "jobs@acme.com"],
         "primaryEmail": "hr@acme.com",
         "companyName": "Acme",
         "companyNameSource": "text" | "email-domain" | null,
         "jobRole": "Backend Developer" | null,
         "text": "<the raw OCR / pasted text>"
       }
     }
     ```
     Nothing is saved to the database — that wasn't asked for.

6. **`backend/routes/jobPostRoutes.js`** + register `app.use("/api/job-posts", ...)` in `app.js`.

7. **`backend/tests/jobPostParser.test.js`** — Node's built-in `node:test` (no new test
   dependency): multiple emails + primary, OCR-noisy emails, labelled vs. phrase company/role,
   domain fallback, free-mail domain gives null, signature detection for each type and a
   mismatched one.

## Risks

- **Language data download:** by default tesseract.js fetches `eng.traineddata` (~10 MB) from
  its CDN on first use and caches it. The server needs outbound internet the first time; if
  that's a problem in deployment, the data can be bundled later.
- **OCR is CPU-heavy** (~1–3 s per image). One shared worker means requests queue rather than
  run in parallel. Fine for now; a scheduler with more workers can come later.
- **Extraction is heuristic.** Company and role will be wrong or null for unusual layouts;
  the raw text is returned so the frontend can let the user correct it.
- Security Reviewer will look at the upload path (signature check, size limits, no disk writes).

## Undo

Remove the route registration in `app.js` and the new files; uninstall tesseract.js.

## Verification

- `npm --prefix backend install tesseract.js` — installs cleanly.
- `node --test backend/tests/` — all parser tests pass.
- By hand (needs the server and a JWT): `POST /api/job-posts/extract` with a PNG screenshot
  → emails/company/role; with `{ "text": "..." }` → same; with a renamed `.txt` as `image/png`
  → 400; with a 6 MB image → 400; no token → 401; `backend/uploads` gains no new files.
