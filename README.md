# ApplyDraft

ApplyDraft turns a screenshot of a hiring post into a ready-to-send job application in your Gmail Drafts.

You upload a screenshot of a LinkedIn hiring post (or paste the text). ApplyDraft reads it with OCR, finds the contact email, company and role, writes a short email from your own profile and resume with Gemini, and saves it to your Gmail Drafts with your resume attached. You review it and press Send yourself. ApplyDraft never sends an email for you.

Built with the MERN stack as a take-home assignment for Frigga Cloud Labs, using the Code0 (CodeZero) VS Code extension.

> **Live demo:** https://applydraft.vercel.app
> (API: https://applydraft-api.vercel.app)
>
> Save to Gmail works only for Google accounts added as test users, because the Google OAuth app is in testing mode.

---

## Contents

- [Screenshots](#screenshots)
- [Features](#features)
- [Tech stack](#tech-stack)
- [Architecture](#architecture)
- [API](#api)
- [Setup](#setup)
- [How to run](#how-to-run)
- [Deployment (Vercel)](#deployment-vercel)
- [Testing](#testing)
- [Security](#security)
- [AI development experience (Code0)](#ai-development-experience-code0)
- [Known limitations](#known-limitations)
- [Project status](#project-status)

---

## Screenshots

All screenshots use a demo account (Asha Rao) with made-up data.

| Home | Log in |
|---|---|
| ![Home page](docs/screenshots/home.png) | ![Log in page](docs/screenshots/login.png) |

| Dashboard | Profile, resume and Gmail |
|---|---|
| ![Dashboard](docs/screenshots/dashboard.png) | ![Profile page](docs/screenshots/profile.png) |

<img src="docs/screenshots/mobile-home.png" alt="Home page on mobile" width="260" />

Screenshots of the Code0 sessions (plans, task runs, reviews) are in [docs/code0](docs/code0).

---

## Features

**Account**
- Sign up and log in with email and password (bcrypt hash, JWT valid for 7 days)
- Protected pages and API routes

**Profile and resume**
- Headline, skills (up to 20), portfolio, LinkedIn and GitHub links, bio and projects
- Resume upload: PDF only, up to 2 MB, checked by its real `%PDF` bytes and not just the file name. The PDF is stored in MongoDB, so it survives restarts and works on serverless hosts
- Setup checklist on the dashboard (profile, resume, Gmail)

**Job post extraction**
- Upload a PNG, JPG or WEBP screenshot (up to 4 MB) or paste the post text
- OCR with tesseract.js, then a parser picks out the contact emails, company and role
- If the company is not written in the post, it is taken from the email domain
- If the role can't be found safely it is left empty, so the user fills it in rather than getting a wrong guess
- Screenshots are read in memory and never saved to disk

**Email draft with Gemini**
- Writes a short, plain email (under 180 words) from the post, your profile and your resume
- The prompt forbids claiming skills or experience that are not in your resume, and blocks stock lines like "I am writing to express my interest"
- Every draft is saved to your history, and the subject and body can be edited
- Rate limit: 5 drafts a minute and 30 a day per user

**Save to Gmail Drafts**
- Connect Gmail once with Google OAuth. Only the `gmail.compose` scope is requested: ApplyDraft can create drafts but can't read your inbox
- The draft goes to Gmail with your resume PDF attached
- The Google refresh token is encrypted (AES-256-GCM) and never sent to the browser
- Disconnect at any time from the profile page

---

## Tech stack

| Layer | Tools |
|---|---|
| Frontend | React 19, Vite 8, Tailwind CSS 4, React Router 7, Axios, lucide-react icons |
| Backend | Node.js, Express 5, Mongoose 9 |
| Database | MongoDB Atlas |
| Auth | JSON Web Tokens, bcryptjs |
| File uploads | multer, in memory (resume saved to MongoDB, screenshots never saved) |
| OCR | tesseract.js 7 |
| AI | Google Gemini (`@google/genai`, model `gemini-2.5-flash`) |
| Email | Gmail API with Google OAuth 2.0 (`gmail.compose`) |
| Rate limiting | express-rate-limit |
| Tests | Node's built-in test runner (`node:test`) |
| Lint | oxlint |
| AI coding tool | Code0 (CodeZero) VS Code extension |

---

## Architecture

```
 React (Vite)  ──/api──►  Express API  ──►  MongoDB Atlas
 localhost:5173            localhost:5000     users, profiles (with resume PDF), applications
                               │
                               ├──► tesseract.js   (screenshot → text, runs on the server)
                               ├──► Gemini API     (post + profile + resume PDF → email)
                               └──► Gmail API      (email + resume → draft in the user's Gmail)
```

**Flow of one application**

1. `POST /api/job-posts/extract`: the screenshot is checked (type, size, real image bytes), read by OCR in memory, and parsed into emails, company and role.
2. The user checks and edits those fields.
3. `POST /api/applications/generate`: the server sends the post, the profile and the resume PDF to Gemini, which returns a subject and body as JSON. The draft is saved in MongoDB.
4. `POST /api/applications/:id/gmail-draft`: the server builds a MIME email with the resume attached and creates a draft in the user's Gmail.
5. The user opens Gmail, reviews the draft and sends it.

**Folder structure**

```
backend/
  app.js, server.js       Express app, routes, error handler
  config/                 MongoDB connection, multer upload rules
  controllers/            auth, profile, jobPost, application, gmail
  middleware/             JWT protect, rate limits
  models/                 User, Profile, Application
  services/               ocr.js, gemini.js, gmail.js
  utils/                  jobPostParser.js, tokenCrypto.js
  tests/                  node:test suites (200 tests)
frontend/
  src/pages/              Home, Login, Signup, Dashboard, Profile
  src/components/         layout, UI kit, profile cards, app mockup
  src/context/            auth state
  src/api/                Axios instance with the token
docs/
  code0/                  Code0 plans and session screenshots
  testing/                manual test reports against the real database and APIs
  screenshots/            README screenshots
```

---

## API

All routes except signup, login and the Google callback need `Authorization: Bearer <token>`.

| Method | Route | What it does |
|---|---|---|
| POST | `/api/auth/signup` | Create an account |
| POST | `/api/auth/login` | Log in, returns a JWT |
| GET | `/api/auth/me` | Current user |
| GET | `/api/profile` | Get the profile (created empty on first call) |
| PUT | `/api/profile` | Update the profile |
| POST | `/api/profile/resume` | Upload or replace the resume PDF |
| GET | `/api/profile/resume` | Download the resume |
| POST | `/api/job-posts/extract` | Screenshot or text → emails, company, role |
| POST | `/api/applications/generate` | Write an email draft with Gemini |
| GET | `/api/applications` | List my applications |
| GET | `/api/applications/:id` | One application |
| PUT | `/api/applications/:id` | Edit the subject or body |
| DELETE | `/api/applications/:id` | Delete an application |
| POST | `/api/applications/:id/gmail-draft` | Save it to Gmail Drafts with the resume |
| GET | `/api/gmail/connect` | Start Google OAuth |
| GET | `/api/gmail/callback` | Google redirects here |
| GET | `/api/gmail/status` | Is Gmail connected? |
| DELETE | `/api/gmail/disconnect` | Remove the stored Google token |

Errors always come back as `{ "success": false, "message": "..." }` with a matching status code (400, 401, 404, 409, 429, 500). A 500 never shows internal details.

---

## Setup

### Requirements

- Node.js 20.19 or newer (built with Node 24)
- A MongoDB database (MongoDB Atlas free tier works)
- A Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey)
- A Google Cloud project for Gmail (only needed for "Save to Gmail")

### 1. Clone and install

```bash
git clone https://github.com/dharmikpuri/applydraft.git
cd applydraft

cd backend && npm install
cd ../frontend && npm install
```

### 2. Environment variables

Copy the example file and fill it in:

```bash
cd backend
cp .env.example .env
```

| Variable | What to put |
|---|---|
| `PORT` | `5000` |
| `MONGO_URI` | Your MongoDB connection string |
| `JWT_SECRET` | Any long random string |
| `CLIENT_URL` | `http://localhost:5173` |
| `GEMINI_API_KEY` | Your Gemini key |
| `GEMINI_MODEL` | `gemini-2.5-flash` |
| `GOOGLE_CLIENT_ID` | From Google Cloud (step 3) |
| `GOOGLE_CLIENT_SECRET` | From Google Cloud (step 3) |
| `GOOGLE_REDIRECT_URI` | `http://localhost:5000/api/gmail/callback` |
| `TOKEN_ENCRYPTION_KEY` | 64 hex characters: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |

`.env` is git-ignored. Never commit it.

### 3. Google Cloud (for Save to Gmail)

1. Create a project in [Google Cloud Console](https://console.cloud.google.com/).
2. Enable the **Gmail API**.
3. Set up the **OAuth consent screen**: External, add the scope `https://www.googleapis.com/auth/gmail.compose`, and add your Gmail address as a test user.
4. Create an **OAuth client ID** of type Web application, with the redirect URI `http://localhost:5000/api/gmail/callback`.
5. Put the client ID and secret in `backend/.env`.

---

## How to run

Two terminals:

```bash
# terminal 1
cd backend
npm run dev        # or: npm start
```

```bash
# terminal 2
cd frontend
npm run dev
```

Open http://localhost:5173. Vite forwards `/api` calls to the backend on port 5000.

Then:

1. Sign up.
2. Open **Profile & setup**, fill in your profile and upload your resume PDF.
3. Click **Connect Gmail** and allow drafts access.
4. Start a new application from a job post screenshot.

The first OCR request takes about 15 seconds because tesseract.js downloads its English model once. It is cached in `backend/.tesseract-cache` (git-ignored), and later requests take 1–2 seconds.

---

## Deployment (Vercel)

Frontend and backend are two Vercel projects from this one repo.

**Backend** (Root Directory `backend`, preset Express, project name `applydraft-api`)

- Add every variable from `backend/.env` in the project settings, with these two changed:
  - `CLIENT_URL` = the frontend URL, for example `https://applydraft.vercel.app`
  - `GOOGLE_REDIRECT_URI` = `<frontend URL>/api/gmail/callback`
- In MongoDB Atlas → Network Access, allow `0.0.0.0/0`, because Vercel has no fixed IP.
- Vercel runs `app.js` as a function. When the `VERCEL` variable is set, the app connects to MongoDB on the first request, trusts Vercel's proxy, and keeps the OCR model in `/tmp`.

**Frontend** (Root Directory `frontend`, preset Vite)

- [frontend/vercel.json](frontend/vercel.json) sends `/api/*` to the backend project and every other path to `index.html`. If your backend URL is not `https://applydraft-api.vercel.app`, change it there.
- The browser only ever talks to the frontend domain, so the API and the Gmail OAuth cookie share one origin.

**Google Cloud:** add `<frontend URL>/api/gmail/callback` to the OAuth client's authorized redirect URIs.

Screenshots are limited to 4 MB because Vercel accepts request bodies up to 4.5 MB.

---

## Testing

### Automated

```bash
cd backend
npm test
```

**200 tests, 200 passing.** They cover the job post parser, the OCR queue and timeouts, upload checks, the application controller with Gemini mocked, and the whole Gmail flow (OAuth state, token encryption, MIME building) with Google mocked. No API key or database is needed to run them.

```bash
cd frontend
npm run lint
npm run build
```

### Manual tests against the real database and APIs

Each feature was also tested by hand against MongoDB Atlas, the real Gemini API and real LinkedIn screenshots. Test users and files were deleted afterwards.

| Report | Result |
|---|---|
| [Auth](docs/testing/auth-tests.md) | 14 / 14 |
| [Profile and resume](docs/testing/profile-tests.md) | 22 / 22 |
| [OCR extraction](docs/testing/ocr-tests.md) | correct on 2 real posts after fixes, all input checks pass |
| [Gemini drafts](docs/testing/gemini-tests.md) | 20 / 20, including the rate limit and "no invented skills" |
| [Resume in MongoDB](docs/testing/resume-storage-tests.md) | 13 / 13, plus the Gemini run repeated (20 / 20) |

The real LinkedIn screenshots used for testing are not in the repo because they contain real people's names and emails.

---

## Security

- Passwords hashed with bcrypt; login errors don't say whether the email exists.
- JWT on every private route. Tokens with an audience (like the Gmail OAuth state) are rejected as login tokens.
- Uploads are checked by their real bytes (`%PDF` for resumes, image signatures for screenshots), with size limits and a single file part per request.
- Screenshots are processed in memory and never written to disk.
- Gmail OAuth: the `state` is a short-lived signed token tied to a one-time HttpOnly cookie, so a different person can't link their Google account to your ApplyDraft account.
- Google refresh tokens are encrypted with AES-256-GCM and never returned to the browser.
- Only the `gmail.compose` scope is used. ApplyDraft creates drafts. It can't read or send your email.
- Every application, resume and draft is scoped to its owner; another user gets a 404.
- Rate limits on the expensive routes (Gemini and Gmail).
- 500 errors return "Server error" and never the internal message.

**Privacy note:** to write the email, your profile and resume are sent to the Gemini API.

---

## AI development experience (Code0)

I built the backend features with the **Code0 (CodeZero)** VS Code extension, one feature per Code0 session and one git branch per feature. For each feature I wrote the request, read Code0's plan before approving it, let it run its tasks, and then tested the result myself against the real database and APIs before merging. The plans are saved in [docs/code0](docs/code0) and Code0's commits carry a `Co-authored-by: Code-Zero` line, so its work can be told apart from mine in the history.

### Task 1: JWT authentication

- **Asked for:** signup, login and `/me` with bcrypt and JWT, plus validation and clear error messages.
- **Code0:** wrote a plan ([auth-plan.md](docs/code0/auth-plan.md)) with an approach, risks and a verification step, then ran it as four tasks on `feature/auth`.
- **What I checked:** 14 manual API tests against Atlas, including duplicate email in a different case, short passwords and wrong passwords ([report](docs/testing/auth-tests.md)).
- Screenshots: [01](docs/code0/01-auth-plan-approach.png) to [08](docs/code0/08-auth-tasks-done.png).

### Task 2: Profile and resume upload, plus a catch by the Security Reviewer

- **Asked for:** a profile model with links, skills and projects, and a PDF resume upload.
- **My change to the plan:** Code0's plan only checked the file's MIME type, which the client controls. I asked it to also check the file's first bytes for `%PDF` before approving ([13](docs/code0/13-profile-plan-pdf-check.png)).
- **Code0's Security Reviewer** then found that extra multipart fields could be sent with the file, and the upload was locked to a single file part.
- **What I checked:** 22 manual tests, including a text file renamed to `.pdf`, a 2 MB+ file, two files at once and a `../../evil.pdf` file name ([report](docs/testing/profile-tests.md)).

### Task 3: OCR extraction, fixed with real screenshots

- **Asked for:** an endpoint that reads a screenshot or pasted text and returns the contact emails, company and role.
- **What went wrong:** on two real LinkedIn posts, the first version picked the role `#React` from a hashtag line, the role `again` from "we are hiring again!", and the company `Propertyflowltd`.
- **Follow-up to Code0:** I gave it these three exact misses. It changed the parser to skip hashtag lines, refuse weak role matches (return nothing instead of a wrong guess) and clean up company names taken from email domains. Both posts then came out correct ([report](docs/testing/ocr-tests.md)).
- Screenshots: [15](docs/code0/15-ocr-plan.png) to [17](docs/code0/17-ocr-tasks-done.png).

### Task 4: Gemini email drafts, tone and layout

- **Asked for:** generate an email from the post, profile and resume, and keep a history.
- **What went wrong:** the first real email had the facts right but came back as one long line, with stock phrases like "I am writing to express my interest".
- **Follow-up to Code0:** fix the layout (greeting, short paragraphs and sign-off on separate lines), ban stock phrases, and add a per-user rate limit since every call costs money.
- **What I checked:** a real post asking for Redux, Ant Design and Mapbox, with a resume that has none of them. The email did not claim any of them. The 6th call in a minute returned 429 ([report](docs/testing/gemini-tests.md)).

### Task 5: Save to Gmail Drafts, hardened by the security review

- **Asked for:** Google OAuth with the `gmail.compose` scope and a route that saves the email as a draft with the resume attached ([gmail-plan.md](docs/code0/gmail-plan.md)).
- **Code0's security review task** found two real problems in its own first version:
  - account-linking CSRF: someone could send you their OAuth link and connect *their* Gmail to *your* account. Fixed with a one-time HttpOnly nonce cookie bound to the state;
  - the login middleware would have accepted the OAuth state token as a login token. Fixed by rejecting any token that has an audience.

### Where I stepped in myself

- **Wrong branch:** in the frontend session, Code0 committed onto an old branch whose `.gitignore` was out of date, and a 10 MB tesseract model file got committed. I moved the commits to the right branch and removed the file from the commit before anything was pushed.
- **Approved change missing:** I had asked for the OCR model cache folder to be git-ignored in a plan; it wasn't in the result, so I added it.
- **Error handler:** the global error handler returned the raw error message on a 500, which can leak internals. I changed it to return "Server error" for 5xx and a clear message for bad JSON (commit `c138455`).
- **UI:** the first frontend (login, signup, profile) came from Code0. I later redesigned the look (home page, dashboard, theme) with Claude, outside Code0.

### What I learned

Code0 was fastest when the request was narrow and I gave it exact failing cases, like the three OCR misses or the one-line email, rather than "make it better". Reading the plan before approving was where I caught the most, and testing against real data found problems that the unit tests could not.

---

## Known limitations

- OCR can misread a letter (for example `ltd` read as `td`). That's why the extracted fields are always shown for review before a draft is written.
- The Google OAuth app is in testing mode, so only added test users can connect Gmail, and Google asks them to reconnect every 7 days.
- Rate limits are counted in memory, so on Vercel each running instance keeps its own count. A shared store such as Redis would make them exact.
- On Vercel, the first OCR request on a new instance downloads the English model again (about 10 MB), so it is slower.
- Screenshots of posts with heavy images or unusual fonts can produce poor OCR text. Pasting the text works as a fallback.

---

## Project status

| Part | Status |
|---|---|
| Backend: auth, profile, OCR, Gemini drafts, history, Gmail drafts | Done and tested |
| Frontend: home, login, signup, dashboard, profile (resume and Gmail connect) | Done |
| Frontend: New application page (screenshot → fields → draft → Save to Gmail) and History page | In progress. The API for both is done and tested |
| Deployment | Live on Vercel: [applydraft.vercel.app](https://applydraft.vercel.app) |

---

Made by Dharmik Puri Goswami.
