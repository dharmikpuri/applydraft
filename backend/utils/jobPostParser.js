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

const NOT_A_ROLE = new Set(["now", "immediately", "urgently", "urgent", "!", "us"]);

// A run of up to five capitalised words, e.g. "Acme Labs" or "Smith & Sons Pvt. Ltd."
const NAME = String.raw`[A-Z0-9][\w&.'-]*(?:[ \t]+(?:&[ \t]+)?[A-Z0-9][\w&.'-]*){0,4}`;

const COMPANY_LABEL = /^[ \t]*(?:company(?:[ \t]+name)?|organi[sz]ation|employer|client)[ \t]*[:\-–][ \t]*(.+)$/im;
const COMPANY_PHRASES = [
  new RegExp(String.raw`\bJoin[ \t]+(?:us[ \t]+at[ \t]+)?(${NAME})`),
  new RegExp(String.raw`(${NAME})[ \t]+is[ \t]+(?:now[ \t]+)?hiring\b`),
  // No "i" flag: NAME must stay capitalised so "at a startup" is not picked up
  new RegExp(
    String.raw`\b(?:[Hh]iring|[Oo]pening|[Rr]ole|[Pp]osition|[Oo]pportunity|[Vv]acancy|[Jj]ob)s?\b[^\n]{0,60}?\b[Aa]t[ \t]+(${NAME})`
  ),
];

const ROLE_LABEL = /^[ \t]*(?:job[ \t]+title|job[ \t]+role|role|position|designation|opening|title)[ \t]*[:\-–][ \t]*(.+)$/im;
const ROLE_PHRASES = [
  /\bhiring(?![ \t]+(?:manager|process|team|partner)s?\b)[ \t]*:?[ \t]*(?:for[ \t]+)?(?:an?[ \t]+|the[ \t]+)?(?:position[ \t]+of[ \t]+)?([^\n.,!;:()|]{2,})/i,
  /\blooking[ \t]+for[ \t]+(?:an?[ \t]+|the[ \t]+)?([^\n.,!;:()|]{2,})/i,
  // "WE ARE HIRING" on one line, the role on the next
  /\bhiring[ \t]*[!:]*[ \t]*\n[ \t]*([^\n]{2,})/i,
];

// Words that end a role phrase: "Backend Developer at Acme" → "Backend Developer"
const ROLE_TAIL = /[ \t]+(?:at|in|with|for|to|who|from|on|based)[ \t]+.*$/i;

const normaliseText = (text) => String(text || "").replace(/\r\n?/g, "\n");

const cleanValue = (value) => {
  if (typeof value !== "string") return null;

  const cleaned = value
    .replace(/\s+/g, " ")
    .replace(/^[\s\-–•*·"'“”]+/, "")
    .replace(/[\s.,;:!|\-–"'“”]+$/, "")
    .trim();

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

// ─── Emails ───────────────────────────────────────────────────
// Undoes the usual OCR / anti-spam mangling: "hr @ acme . com", "hr[at]acme[dot]com"
const normaliseEmailText = (text) => {
  let result = text
    .replace(/[ \t]*[[(][ \t]*at[ \t]*[\])][ \t]*/gi, "@")
    .replace(/[ \t]*[[(][ \t]*dot[ \t]*[\])][ \t]*/gi, ".")
    .replace(/([\w.+-])[ \t]*@[ \t]*([\w-])/g, "$1@$2");

  // Close spaced-out dots ("acme . com"), only inside the domain part after an "@".
  // A space is required before the dot so "acme.com. Questions" stays two words.
  const spacedDot = /(@[\w-]+(?:\.[\w-]+)*)[ \t]+\.[ \t]*([a-z]{2,})\b/gi;
  let previous;
  do {
    previous = result;
    result = result.replace(spacedDot, "$1.$2");
  } while (result !== previous);

  return result;
};

const EMAIL = /[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/gi;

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
  Boolean(name) && !NOT_A_COMPANY.has(name.toLowerCase());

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
  cleanValue(cutAtSentenceEnd(String(value).split(/[ \t]+[-–|][ \t]+|[|,(]/)[0]));

const extractCompanyName = (text) => {
  const source = normaliseText(text);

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

  return registrable
    .split(/[-_]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
};

// ─── Role ─────────────────────────────────────────────────────
const isUsableRole = (role) => Boolean(role) && !NOT_A_ROLE.has(role.toLowerCase());

const extractJobRole = (text) => {
  const source = normaliseText(text);

  const labelled = source.match(ROLE_LABEL);
  if (labelled) {
    const role = cleanValue(labelled[1].split(/[ \t]*[|–(][ \t]*|[ \t]+-[ \t]+/)[0]);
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
  extractEmails,
  extractCompanyName,
  companyFromEmailDomain,
  extractJobRole,
  parseJobPost,
};
