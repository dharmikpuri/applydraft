const mongoose = require("mongoose");

// One shared connection. On Vercel the same instance serves many requests,
// so later calls reuse the open (or opening) connection.
let connecting = null;

const connectDB = () => {
  if (mongoose.connection.readyState === 1) return Promise.resolve();

  if (!connecting) {
    connecting = mongoose
      .connect(process.env.MONGO_URI)
      .then(() => console.log("MongoDB Connected"))
      .catch((error) => {
        // Let the next request try again instead of keeping the failure
        connecting = null;
        throw error;
      });
  }
  return connecting;
};

module.exports = connectDB;
