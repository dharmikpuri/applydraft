// Pulls contact emails, company name and job role out of a job post's text.
// Everything here is heuristic and pure: no I/O, so it is easy to test.

const MAX_FIELD_LENGTH = 80;

// Personal mailbox providers: their domain says nothing about the employer
const FREE_MAIL_PROVIDERS = new Set([
  "gmail",
  "googlemail",
  "yahoo",
  "ymail",
  "rocketmail",
  "outlook",
  "hotmail",
  "live",
  "msn",
  "icloud",
  "me",
  "mac",
  "aol",
  "proton",
  "protonmail",
  "pm",
  "gmx",
  "mail",
  "yandex",
  "rediffmail",
  "zoho",
  "fastmail",
  "tutanota",
  "hey",
  "qq",
  "163",
]);

// Second-level labels used under country TLDs, e.g. acme.co.in / acme.com.au
const SECOND_LEVEL_LABELS = new Set(["co", "com", "org", "net", "ac", "gov", "edu", "ltd", "plc"]);

// Words a capitalised-phrase match can pick up that are never a company name
const NOT_A_COMPANY = new Set([
  "us",
  "our",
  "our team",
  "the team",
  "we",
  "hiring",
  "urgent",
  "urgently",
  "apply",
  "email",
  "contact",
  "now",
]);

// Words that follow "hiring" but are never the role: "we are hiring again!"
const NOT_A_ROLE = new Set([
  "now",
  "again",
  "soon",
  "for",
  "today",
  "immediately",
  "urgently",
  "urgent",
  "actively",
  "still",
  "too",
  "!",
  "us",
]);

// Legal-form suffixes glued onto a domain: "propertyflowltd" → "propertyflow"
const COMPANY_SUFFIXES = ["limited", "gmbh", "pvt", "ltd", "inc", "llc", "llp", "plc"];

// A run of up to five capitalised words, e.g. "Acme Labs" or "Smith & Sons Pvt. Ltd."
//
// Every regex below runs on untrusted text (up to 20,000 chars) on the event loop, so
// none may backtrack quadratically: a repeated run like [ \t]+ or [\w]+ that is not
// anchored by a literal gets a lookbehind so it can only start at the beginning of
// the run, and adjacent optional runs of the same characters are merged into one.
// tests/jobPostParserPerf.test.js holds the adversarial inputs.
const NAME = String.raw`[A-Z0-9][\w&.'-]*(?:[ \t]+(?:&[ \t]+)?[A-Z0-9][\w&.'-]*){0,4}`;

const COMPANY_LABEL = /^[ \t]*(?:company(?:[ \t]+name)?|organi[sz]ation|employer|client)[ \t]*[:\-–][ \t]*(.+)$/im;
const COMPANY_PHRASES = [
  new RegExp(String.raw`\bJoin[ \t]+(?:us[ \t]+at[ \t]+)?(${NAME})`),
  new RegExp(String.raw`(?<![\w&.'-])(${NAME})[ \t]+is[ \t]+(?:now[ \t]+)?hiring\b`),
  // No "i" flag: NAME must stay capitalised so "at a startup" is not picked up
  new RegExp(
    String.raw`\b(?:[Hh]iring|[Oo]pening|[Rr]ole|[Pp]osition|[Oo]pportunity|[Vv]acancy|[Jj]ob)s?\b[^\n]{0,60}?\b[Aa]t[ \t]+(${NAME})`
  ),
];

const ROLE_LABEL = /^[ \t]*(?:job[ \t]+title|job[ \t]+role|role|position|designation|opening|title)[ \t]*[:\-–][ \t]*(.+)$/im;
const ROLE_PHRASES = [
  // "Hiring: X", "Hiring | X", "Hiring - X", "hiring again for a X", "hiring a X"
  /\bhiring(?![ \t]+(?:manager|process|team|partner)s?\b)[ \t:|\-–]*(?:(?:again|now|soon|urgently|immediately|actively)[ \t:|\-–]+)?(?:for[ \t]+)?(?:an?[ \t]+|the[ \t]+)?(?:position[ \t]+of[ \t]+)?([^\n.,!;:()|]{2,})/i,
  /\blooking[ \t]+for[ \t]+(?:an?[ \t]+|the[ \t]+)?([^\n.,!;:()|]{2,})/i,
  // "WE ARE HIRING" on one line, the role on the next
  /\bhiring[ \t!:]*\n[ \t]*([^\n]{2,})/i,
];

// Words that end a role phrase: "Backend Developer at Acme" → "Backend Developer"
const ROLE_TAIL = /(?<![ \t])[ \t]+(?:at|in|with|for|to|who|from|on|based)[ \t]+.*$/i;

// Characters trimmed off the ends of an extracted value
const LEADING_JUNK = new Set([..." \t\n-–•*·\"'“”"]);
const TRAILING_JUNK = new Set([..." \t\n.,;:!|-–\"'“”"]);

// Plain loops rather than /[...]+$/, which backtracks quadratically on a long run
const trimJunk = (value) => {
  let start = 0;
  let end = value.length;
  while (start < end && LEADING_JUNK.has(value[start])) start++;
  while (end > start && TRAILING_JUNK.has(value[end - 1])) end--;
  return value.slice(start, end);
};

const normaliseText = (text) => String(text || "").replace(/\r\n?/g, "\n");

// A line made only of hashtags ("#Hiring #React #Remote")
const HASHTAG_LINE = /^[ \t]*#[\w-]+(?:[ \t]+#[\w-]+)*[ \t]*$/;

// Text for company/role matching: hashtag lines say nothing reliable about either
const withoutHashtagLines = (text) =>
  normaliseText(text)
    .split("\n")
    .filter((line) => !HASHTAG_LINE.test(line))
    .join("\n");

const cleanValue = (value) => {
  if (typeof value !== "string") return null;

  const cleaned = trimJunk(value.replace(/\s+/g, " "));

  if (!cleaned) return null;
  return cleaned.length > MAX_FIELD_LENGTH
    ? cleaned.slice(0, MAX_FIELD_LENGTH).trim()
    : cleaned;
};

// ─── File signatures ──────────────────────────────────────────
// Returns the real image type from the first bytes, or null
const detectImageType = (buffer) => {
  if (!Buffer.isBuffer(buffer)) return null;

  const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (buffer.length >= 8 && PNG.every((byte, i) => buffer[i] === byte)) {
    return "image/png";
  }

  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }

  if (
    buffer.length >= 12 &&
    buffer.toString("latin1", 0, 4) === "RIFF" &&
    buffer.toString("latin1", 8, 12) === "WEBP"
  ) {
    return "image/webp";
  }

  return null;
};

// ─── Image dimensions ─────────────────────────────────────────
// JPEG start-of-frame markers (C4, C8 and CC are not frames)
const JPEG_SOF_MARKERS = new Set([
  0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
]);

const readJpegSize = (buffer) => {
  let offset = 2;
  while (offset + 4 <= buffer.length) {
    if (buffer[offset] !== 0xff) return null;
    const marker = buffer[offset + 1];

    // Fill bytes and markers without a length field
    if (marker === 0xff) {
      offset += 1;
      continue;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      offset += 2;
      continue;
    }

    if (JPEG_SOF_MARKERS.has(marker)) {
      if (offset + 9 > buffer.length) return null;
      return {
        height: buffer.readUInt16BE(offset + 5),
        width: buffer.readUInt16BE(offset + 7),
      };
    }

    const length = buffer.readUInt16BE(offset + 2);
    if (length < 2) return null;
    offset += 2 + length;
  }
  return null;
};

const readWebpSize = (buffer) => {
  if (buffer.length < 30) return null;
  const chunk = buffer.toString("latin1", 12, 16);

  if (chunk === "VP8 ") {
    // Lossy: start code 9D 01 2A, then 14-bit width and height
    if (buffer[23] !== 0x9d || buffer[24] !== 0x01 || buffer[25] !== 0x2a) return null;
    return {
      width: buffer.readUInt16LE(26) & 0x3fff,
      height: buffer.readUInt16LE(28) & 0x3fff,
    };
  }

  if (chunk === "VP8L") {
    // Lossless: signature 0x2F, then width-1 and height-1 packed in 14 bits each
    if (buffer[20] !== 0x2f) return null;
    const b = buffer;
    return {
      width: 1 + (b[21] | ((b[22] & 0x3f) << 8)),
      height: 1 + ((b[22] >> 6) | (b[23] << 2) | ((b[24] & 0x0f) << 10)),
    };
  }

  if (chunk === "VP8X") {
    // Extended: 24-bit width-1 and height-1
    return {
      width: 1 + buffer.readUIntLE(24, 3),
      height: 1 + buffer.readUIntLE(27, 3),
    };
  }

  return null;
};

// Width and height from the image header, without decoding it; null if unreadable.
// Lets us refuse decompression bombs (a small file declaring a huge image) before OCR.
const readImageSize = (buffer, type) => {
  if (!Buffer.isBuffer(buffer)) return null;

  if (type === "image/png") {
    // IHDR is always the first chunk: width and height at bytes 16 and 20
    if (buffer.length < 24 || buffer.toString("latin1", 12, 16) !== "IHDR") return null;
    return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
  }
  if (type === "image/jpeg") return readJpegSize(buffer);
  if (type === "image/webp") return readWebpSize(buffer);
  return null;
};

// ─── Emails ───────────────────────────────────────────────────
// Undoes the usual OCR / anti-spam mangling: "hr @ acme . com", "hr[at]acme[dot]com"
const normaliseEmailText = (text) => {
  const result = text
    .replace(/(?<![ \t])[ \t]*[[(][ \t]*at[ \t]*[\])][ \t]*/gi, "@")
    .replace(/(?<![ \t])[ \t]*[[(][ \t]*dot[ \t]*[\])][ \t]*/gi, ".")
    .replace(/([\w.+-])[ \t]*@[ \t]*([\w-])/g, "$1@$2");

  // Close spaced-out dots ("acme . com"), only inside the domain part after an "@".
  // A space is required before the dot so "acme.com. Questions" stays two words.
  // One pass: the whole domain run is matched, then its spaced dots are closed.
  return result.replace(
    /@[\w-]+(?:[ \t]+\.[ \t]*[a-z]{2,}\b|\.[\w-]+)*/gi,
    (domain) => domain.replace(/[ \t]+\.[ \t]*/g, ".")
  );
};

const EMAIL = /(?<![a-z0-9._%+-])[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/gi;

// All distinct emails, lowercased, in the order they first appear
const extractEmails = (text) => {
  const matches = normaliseEmailText(normaliseText(text)).match(EMAIL) || [];
  const seen = new Set();
  const emails = [];

  for (const match of matches) {
    const email = match.toLowerCase().replace(/^[._%+-]+/, "");
    const [local] = email.split("@");
    if (!local || seen.has(email)) continue;
    seen.add(email);
    emails.push(email);
  }

  return emails;
};

// ─── Company ──────────────────────────────────────────────────
const isUsableCompany = (name) =>
  Boolean(name) && !name.startsWith("#") && !NOT_A_COMPANY.has(name.toLowerCase());

// Abbreviations whose dot does not end the name: "Acme Pvt. Ltd."
const COMPANY_ABBREVIATION = /\b(?:pvt|ltd|inc|co|corp|bros|llc|llp|pte|plc)$/i;

// Stops at the end of a sentence: "Hooli. Apply today" → "Hooli"
const cutAtSentenceEnd = (value) => {
  const parts = value.split(/\.(?=[ \t])/);
  let result = parts[0];
  for (let i = 1; i < parts.length && COMPANY_ABBREVIATION.test(result); i++) {
    result += `.${parts[i]}`;
  }
  return result;
};

// Cuts "Acme Labs - Bangalore" / "Acme | Remote" / "Acme, India" down to "Acme Labs"
const trimCompany = (value) =>
  cleanValue(cutAtSentenceEnd(String(value).split(/(?<![ \t])[ \t]+[-–|][ \t]+|[|,(]/)[0]));

const extractCompanyName = (text) => {
  const source = withoutHashtagLines(text);

  const labelled = source.match(COMPANY_LABEL);
  if (labelled) {
    const name = trimCompany(labelled[1]);
    if (isUsableCompany(name)) return name;
  }

  for (const pattern of COMPANY_PHRASES) {
    const match = source.match(pattern);
    if (!match) continue;
    const name = trimCompany(match[1]);
    if (isUsableCompany(name)) return name;
  }

  return null;
};

// "hr@careers.acme-labs.co.in" → "Acme Labs"; free-mail providers → null
const companyFromEmailDomain = (email) => {
  if (typeof email !== "string" || !email.includes("@")) return null;

  const labels = email.split("@").pop().toLowerCase().split(".").filter(Boolean);
  if (labels.length < 2) return null;

  labels.pop(); // TLD
  if (labels.length > 1 && SECOND_LEVEL_LABELS.has(labels[labels.length - 1])) {
    labels.pop();
  }

  const registrable = labels[labels.length - 1];
  if (!registrable || FREE_MAIL_PROVIDERS.has(registrable)) return null;

  const words = registrable.split(/[-_]+/).filter(Boolean);

  // "acme-ltd" → "acme"; "propertyflowltd" → "propertyflow". At least 3 letters
  // must remain, so a short name that merely ends in a suffix is left alone.
  const last = words[words.length - 1];
  if (words.length > 1 && COMPANY_SUFFIXES.includes(last)) {
    words.pop();
  } else {
    const suffix = COMPANY_SUFFIXES.find(
      (s) => last.endsWith(s) && last.length - s.length >= 3
    );
    if (suffix) words[words.length - 1] = last.slice(0, -suffix.length);
  }

  return words.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(" ");
};

// ─── Role ─────────────────────────────────────────────────────
const isUsableRole = (role) =>
  Boolean(role) && !role.startsWith("#") && !NOT_A_ROLE.has(role.toLowerCase());

const extractJobRole = (text) => {
  const source = withoutHashtagLines(text);

  const labelled = source.match(ROLE_LABEL);
  if (labelled) {
    const role = cleanValue(
      labelled[1].split(/(?<![ \t])[ \t]*[|–(][ \t]*|(?<![ \t])[ \t]+-[ \t]+/)[0]
    );
    if (isUsableRole(role)) return role;
  }

  for (const pattern of ROLE_PHRASES) {
    const match = source.match(pattern);
    if (!match) continue;
    const role = cleanValue(match[1].replace(ROLE_TAIL, ""));
    if (isUsableRole(role)) return role;
  }

  return null;
};

// ─── Everything together ──────────────────────────────────────
const parseJobPost = (text) => {
  const emails = extractEmails(text);
  const primaryEmail = emails[0] || null;

  let companyName = extractCompanyName(text);
  let companyNameSource = companyName ? "text" : null;

  // Not written in the post: guess from the first email on a company domain
  if (!companyName) {
    for (const email of emails) {
      const guess = companyFromEmailDomain(email);
      if (guess) {
        companyName = guess;
        companyNameSource = "email-domain";
        break;
      }
    }
  }

  return {
    emails,
    primaryEmail,
    companyName,
    companyNameSource,
    jobRole: extractJobRole(text),
  };
};

module.exports = {
  detectImageType,
  readImageSize,
  extractEmails,
  extractCompanyName,
  companyFromEmailDomain,
  extractJobRole,
  parseJobPost,
};
