# JWT authentication for the Express backend

## Context

The backend (`backend/`) has only a health route, a 404 handler and a global error handler. This adds email/password signup and login that issue a JWT, plus a protected "who am I" endpoint, so the frontend can authenticate users. `bcryptjs` (^3) and `jsonwebtoken` (^9) are already dependencies, and `JWT_SECRET` is already in `.env.example`, so no new packages or config are needed.

## Approach

Style throughout matches `config/db.js` and `app.js`: CommonJS, `async/await` with `try/catch`, JSON bodies shaped `{ success, message, ... }`.

1. **`backend/models/User.js`** — Mongoose schema: `name` (String, required, trimmed), `email` (String, required, unique, lowercase, trimmed), `password` (String, required, `select: false` so it is never loaded by default), with `timestamps: true`. An async `pre("save")` hook hashes the password with `bcrypt.hash(password, 10)` only when it is modified (Mongoose 9 style — async hook, no `next`). An instance method `comparePassword(candidate)` wraps `bcrypt.compare`.

2. **`backend/controllers/authController.js`**
   - Helpers: `generateToken(id)` → `jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: "7d" })`; `toPublicUser(user)` → `{ id, name, email, createdAt }` — every response goes through this, so the password can never leak.
   - `signup`: require `name`, `email`, `password` (400 "All fields are required"); email regex check (400 "Please provide a valid email"); password length ≥ 6 (400 "Password must be at least 6 characters"); `User.findOne` on the lowercased email → 409 "Email already registered". Create user, return 201 `{ success, message, token, user }`. Also catch Mongo duplicate-key error `11000` → 409, covering two signups racing past the `findOne`.
   - `login`: require `email` and `password` (400); `User.findOne({ email }).select("+password")`; if no user or `comparePassword` fails → 401 "Invalid email or password" (same message for both, so it doesn't reveal which emails exist). Return 200 `{ success, message, token, user }`.
   - `getMe`: return 200 `{ success, user: toPublicUser(req.user) }`.
   - Unexpected errors → 500 `{ success: false, message: "Server error" }`, logged with `console.error`.

3. **`backend/middleware/auth.js`** — `protect`: read `Authorization`, require the `Bearer <token>` form (else 401 "Not authorized, no token"); `jwt.verify` with `JWT_SECRET`; load `User.findById(decoded.id)` (password excluded by `select: false`); if the user no longer exists → 401; set `req.user` and call `next()`. Invalid or expired token → 401 "Not authorized, token invalid".

4. **`backend/routes/authRoutes.js`** — `express.Router()`: `POST /signup`, `POST /login`, `GET /me` with `protect`.

5. **`backend/app.js`** — `app.use("/api/auth", require("./routes/authRoutes"))` in the Routes section, before the 404 handler.

## Risks

- If `JWT_SECRET` is missing from `.env`, `jwt.sign` throws and signup/login return 500 — intended, fails loudly rather than signing with an empty secret.
- Out of scope: refresh tokens, logout/blacklisting, rate limiting, password reset, frontend changes.

## Verification

There is no test script in `backend/package.json`. The declared command only checks that the app and all new modules load and wire together:

- `node -e "require('./backend/app'); console.log('app loaded')"` → prints `app loaded`.

By hand, with MongoDB running and `npm run dev` in `backend/`:
- `POST /api/auth/signup` with valid body → 201, token, user without password; same email again → 409; missing field / bad email / 5-char password → 400.
- `POST /api/auth/login` correct → 200 + token; wrong email or wrong password → 401 "Invalid email or password".
- `GET /api/auth/me` with `Authorization: Bearer <token>` → 200 user; no token or tampered token → 401.
- No response anywhere contains `password`.
