# Frontend part 1: auth, navbar, profile (resume + Gmail)

## Context

The backend already has auth, profile, resume and Gmail endpoints; the frontend in `frontend/` is still a
single placeholder page. Part 1 lets a user sign up, log in and fill in their profile, upload a resume and
connect Gmail. Vite + React 19 + Tailwind v4 + react-router-dom 7 are set up; `src/api/axios.js` already
sends `Authorization: Bearer <localStorage.token>`. No new dependencies.

## Defaults I chose (the request did not say; easy to change)

- **New Application and History** are only placeholder pages in part 1 ("Coming soon" card) so the
  navbar links work. `/` redirects to `/new` when logged in. The old `pages/Home.jsx` is removed.
- **Resume download** can't be a plain `<a href>`: `GET /api/profile/resume` needs the Bearer header. The
  "Download" link fetches it with axios as a blob and saves it under the stored file name.
- **Start-up `/api/auth/me`**: a 401 clears the token (logged out). Any other failure (server down) shows a
  full-page "Couldn't reach the server" with a Retry button instead of logging the user out.
- **Profile save**: one "Save profile" button sends headline, skills, URLs, bio and projects in a single
  `PUT /api/profile`. Resume and Gmail are separate cards with their own actions.
- **Skills**: type and press Enter (or comma) to add a chip; empty and case-insensitive duplicates are
  ignored; the input is disabled at 20 skills, with a "n/20" counter.
- **Client-side checks mirror the backend**: URLs must be empty or `http(s)://…`; bio ≤ 1000 chars; each
  project needs a name, and its link must be empty or http(s). Server messages are still shown as they are.
- `?gmail=connected|error` shows a green or red message on the Profile page. The parameter is then
  removed from the URL (replace), so a refresh doesn't show it again.

## Approach

Style throughout: `bg-slate-50` page, white cards `rounded-xl border border-slate-200`, slate text, indigo-600
for primary buttons, links and focus rings; no gradients, no emojis. A small set of shared bits keeps pages
readable without a UI library.

1. **`src/api/errors.js`** has `getErrorMessage(error, fallback)`. It returns `error.response.data.message`
   when there is one. Otherwise it says "Can't reach the server" for network errors, or uses the fallback.
2. **`src/context/AuthContext.jsx`** has `AuthProvider` and `useAuth()`. It holds `{ user, token, status:
   "loading" | "ready" | "error" }`. On mount, if there is a token, it calls `GET /auth/me` (handling 401 and
   other errors as above). `login(email, password)` and `signup(name, email, password)` call the endpoints,
   store `token` in localStorage and set the user. They throw, so the page can show the server message.
   `logout()` clears the token and the user. `retry()` re-runs the start-up check.
3. **`src/components/ProtectedRoute.jsx`**: while loading, a centered "Loading…"; on start-up error, the
   Retry screen; with no user, `<Navigate to="/login" state={{ from }} replace />`; otherwise `<Outlet />`.
   A **`GuestRoute`** in the same file sends logged-in users away from /login and /signup.
4. **`src/components/Navbar.jsx`**: the "ApplyDraft" brand on the left, and NavLinks New Application /
   History / Profile with an indigo active state. On the right, the user's name and a Logout button.
   **`src/components/Layout.jsx`** holds the Navbar and a `max-w-4xl` main `<Outlet />`.
5. **Small UI pieces** in `src/components/ui.jsx`: `Card` (with an optional title), `Button` (primary and
   secondary, `loading` disables it and shows "Saving…"-style text), `Input`/`Textarea` with label and error
   text, and `Alert` (error, success or info).
6. **`src/pages/Login.jsx` and `src/pages/Signup.jsx`** are centered cards. Fields are validated on
   submit, with the same rules as the backend: all fields required, and on signup the email must match
   `/^[^\s@]+@[^\s@]+\.[^\s@]+$/` and the password must have at least 6 characters. Errors show per field.
   The button is disabled while the request runs, and the server message appears in an `Alert`. Each page
   links to the other. After success, the user goes to `from`, or `/new` by default.
7. **`src/pages/Profile.jsx`** loads `GET /profile` (loading, error with Retry), then shows three cards:
   - **Profile form**: headline, skills chips (`SkillsInput` component), portfolio/LinkedIn/GitHub URLs,
     bio with a live "n/1000" counter (red when over), and a projects list (name, description, link;
     "Add project" / "Remove"). Save shows a success or error alert.
   - **Resume** (`ResumeCard`): the current file name and upload date, or "No resume uploaded", plus a
     Download link. The file picker takes `accept="application/pdf"`. Before uploading, it checks for a PDF
     and a size of 2 MB or less. Then `POST /profile/resume` sends FormData field `resume`. Uploading and
     error states are shown, and the card updates from the response.
   - **Gmail** (`GmailCard`): loads `GET /gmail/status` and shows "Connected since <date>" or "Not
     connected". **Connect Gmail** calls `api.get("/gmail/connect", { withCredentials: true })`, then
     `window.location.assign(data.url)`. **Disconnect** calls `DELETE /gmail/disconnect` and reloads the
     status. Each action has its own loading and error state.
8. **`src/pages/Placeholder.jsx`** is used for New Application (`/new`) and History (`/history`).
9. **`src/App.jsx`** wraps everything in `AuthProvider` + `BrowserRouter`. The guest routes are /login and
   /signup. The protected routes sit under Layout: `/new`, `/history`, `/profile`. `/` and `*` lead to `/new`.

## Risks

- **Gmail cookie**: in dev, the Vite proxy makes `/api` same-origin, so the nonce cookie is set and later
  sent on Google's redirect to `/api/gmail/callback`. Google's redirect URI must therefore point at the
  proxied origin (`http://localhost:5173/api/gmail/callback`) or the API host, consistently with
  `GOOGLE_REDIRECT_URI`. That's backend config, not part of this change.
- The token stays in localStorage, as the request asks; any XSS could read it. There is no
  `dangerouslySetInnerHTML` anywhere.
- No frontend test runner is set up, so the checks are the build, the linter and a manual run-through.
- Undo: everything is new files under `frontend/src` plus `App.jsx`; revert the commit.

## Verification

- `npm run build --prefix frontend` builds without errors.
- `npm run lint --prefix frontend` reports no errors.
- By hand, with backend + `npm run dev`:
  - signup validation messages appear, and a duplicate email shows "Email already registered";
  - logging in, refreshing and staying logged in all work; deleting the token logs you out;
  - profile save works, including the bad-URL message, the 21st skill being blocked and the bio counter;
  - a resume upload rejects a non-PDF or a file over 2 MB on the client, and Download works;
  - Gmail connect goes to Google and comes back with `?gmail=connected`, and the status updates;
    Disconnect works.
