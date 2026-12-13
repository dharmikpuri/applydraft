const crypto = require("crypto");

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const KEY_PATTERN = /^[0-9a-fA-F]{64}$/;

// Missing or malformed key; the controllers treat it as a server misconfiguration
class TokenCryptoError extends Error {
  constructor(message, options) {
    super(message, options);
    this.name = "TokenCryptoError";
  }
}

// TOKEN_ENCRYPTION_KEY is 32 bytes written as 64 hex characters
const getKey = () => {
  const hex = process.env.TOKEN_ENCRYPTION_KEY || "";
  if (!KEY_PATTERN.test(hex)) {
    throw new TokenCryptoError("TOKEN_ENCRYPTION_KEY must be 64 hex characters (32 bytes)");
  }
  return Buffer.from(hex, "hex");
};

const isKeyConfigured = () => KEY_PATTERN.test(process.env.TOKEN_ENCRYPTION_KEY || "");

// `context` (the owner's user id) is authenticated but not stored, so a value copied onto
// another user won't decrypt
const contextBytes = (context) => {
  if (typeof context !== "string" || !context) {
    throw new TokenCryptoError("Encryption context is required");
  }
  return Buffer.from(context, "utf8");
};

// Returns "iv:authTag:ciphertext", each part base64; a fresh IV every time
const encrypt = (plainText, context) => {
  const aad = contextBytes(context);
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, getKey(), iv, {
    authTagLength: TAG_LENGTH,
  });
  cipher.setAAD(aad);
  const cipherText = Buffer.concat([cipher.update(String(plainText), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv, tag, cipherText].map((part) => part.toString("base64")).join(":");
};

// Throws TokenCryptoError if the value was tampered with, the key changed, or the context differs
const decrypt = (stored, context) => {
  const key = getKey();
  const aad = contextBytes(context);
  const parts = typeof stored === "string" ? stored.split(":") : [];
  if (parts.length !== 3) {
    throw new TokenCryptoError("Encrypted token is malformed");
  }

  const [iv, tag, cipherText] = parts.map((part) => Buffer.from(part, "base64"));
  if (iv.length !== IV_LENGTH || tag.length !== TAG_LENGTH) {
    throw new TokenCryptoError("Encrypted token is malformed");
  }

  try {
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv, {
      authTagLength: TAG_LENGTH,
    });
    decipher.setAAD(aad);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(cipherText), decipher.final()]).toString("utf8");
  } catch (error) {
    throw new TokenCryptoError("Encrypted token could not be decrypted", { cause: error });
  }
};

module.exports = { encrypt, decrypt, isKeyConfigured, TokenCryptoError };
