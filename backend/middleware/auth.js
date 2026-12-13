const jwt = require("jsonwebtoken");
const User = require("../models/User");

// Verifies "Authorization: Bearer <token>" and attaches the user to req.user
const protect = async (req, res, next) => {
  const authHeader = req.headers.authorization || "";
  const [scheme, token] = authHeader.split(" ");

  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({
      success: false,
      message: "Not authorized, no token",
    });
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
    // Login tokens have no audience; anything with one (e.g. a Gmail OAuth state) is not a login
    if (decoded.aud !== undefined) throw new Error("not a login token");
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Not authorized, token invalid",
    });
  }

  try {
    const user = await User.findById(decoded.id);
    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Not authorized, user not found",
      });
    }

    req.user = user;
  } catch (error) {
    console.error("Auth Middleware Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }

  next();
};

module.exports = { protect };
