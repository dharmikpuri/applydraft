# User profile with resume upload (backend)

## Context

ApplyDraft users need a profile (headline, skills, links, bio, projects) and a stored PDF resume
that later features can draft applications from. This adds the model, upload config, controller and
routes exactly as requested, in the style of `authController.js` (CommonJS, async/await + try/catch,
JSON `{ success, message }`). `multer` ^2.5.0 is already in `backend/package.json`; `backend/uploads/*`
is already git-ignored. Out of scope: frontend, resume parsing, deleting a resume.

## Approach

Files, in order:

1. **`backend/models/Profile.js`** (new) — `user` (ObjectId, ref `User`, required, unique), `headline`
   (trim), `skills` [String], `portfolioUrl`, `linkedinUrl`, `githubUrl` (trim), `bio` (maxlength 1000),
   `projects` [{ name, description, link }] (sub-docs, `_id: false`), `resume` { fileName, path,
   uploadedAt }. `timestamps: true`, same layout as `User.js`.

2. **`backend/config/multer.js`** (new) — `diskStorage` into `backend/uploads/resumes` (resolved from
   `__dirname`, created with `fs.mkdirSync(..., { recursive: true })` at load since only `.gitkeep`
   exists). File name `<userId>-<timestamp>-<random hex>.pdf` — the client's original name is never
   used on disk (no path traversal), only kept as `resume.fileName`. `fileFilter` accepts only
   `application/pdf`, otherwise rejects with an error flagged as a bad request. `limits.fileSize`
   = 2 MB, `files: 1`. Exports `uploadResume` (`upload.single("resume")`) wrapped in a small middleware
   that turns errors into **400** JSON:
   - `LIMIT_FILE_SIZE` → "File too large. Maximum size is 2 MB"
   - wrong type → "Only PDF files are allowed"
   - other `MulterError` (e.g. unexpected field) → "Upload error: <multer message>"
   Non-multer errors fall through to the global error handler.

3. **`backend/controllers/profileController.js`** (new)
   - `toPublicProfile` helper, mirroring `toPublicUser`: returns profile fields and
     `resume: { fileName, uploadedAt }` — the on-disk `path` never leaves the server.
   - `getProfile` — `findOneAndUpdate({ user }, { $setOnInsert: { user } }, { upsert, new })`, so an
     empty profile is created on first call without racing the unique index.
   - `updateProfile` — whitelists the editable fields (ignores `user`, `resume`). Validates:
     URL fields and project `link`s are empty or a valid `http(s)` URL (via `new URL()`); `skills` is an
     array of strings, trimmed, blanks removed, case-insensitive duplicates removed, max **20**;
     `bio` ≤ 1000 chars; `projects` is an array of objects each with a non-empty `name`. Each failure is
     a 400 with a specific message. Saves with `runValidators`, upsert.
   - `uploadResume` — 400 "Please upload a PDF file" if no file. Then reads the first 4 bytes of the
     saved file (`fs.promises.open` + `read`, not the whole file); if they are not `%PDF`, the file is
     deleted from disk and the response is 400 "Only PDF files are allowed" (same message as the
     mimetype check), and the profile is not touched. Otherwise stores `{ fileName: originalname,
     path: <relative path under backend>, uploadedAt: now }`, then deletes the previous file from disk
     (ignoring `ENOENT`). If the DB write fails, the just-uploaded file is deleted so no orphan is left.
   - `downloadResume` — 404 "No resume uploaded" if none; 404 "Resume file not found" if the record
     exists but the file is gone; otherwise `res.download(absPath, fileName)`.

4. **`backend/routes/profileRoutes.js`** (new) — `router.use(protect)`, then
   `GET /`, `PUT /`, `POST /resume` (upload middleware → `uploadResume`), `GET /resume`.

5. **`backend/app.js`** — `require` and mount `app.use("/api/profile", profileRoutes)` after auth routes.

## Decisions

- `mimetype` comes from the client, so on its own a renamed non-PDF would pass. Asked and agreed: also
  check the `%PDF` magic bytes after upload; on mismatch delete the file and return 400 "Only PDF files
  are allowed".

## Risks

- Files live on local disk; fine for development, not for multiple servers or ephemeral hosting.
- After building, Security Reviewer checks the upload/download path handling.
- Undo: delete the four new files and the two lines in `app.js`.

## Verification

The backend has no test script, and a running server needs MongoDB, so:
- `node --check` on each new file and `node -e "require('./app')"` from `backend/` — the app must
  load without errors.
- By hand (server running, Bearer token from `/api/auth/login`): GET profile creates an empty one;
  PUT with a bad URL / 21 skills / 1001-char bio → 400; POST a PDF → 200 and file in
  `uploads/resumes`; POST again → old file removed; POST a `.png` → 400 "Only PDF files are allowed";
  POST a text file renamed `.pdf` and sent as `application/pdf` → 400 "Only PDF files are allowed"
  and no file left in `uploads/resumes`; POST a > 2 MB PDF → 400 "File too large…"; GET resume downloads with the original name; any route
  without a token → 401.
