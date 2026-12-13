const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const {
  detectImageType,
  readImageSize,
  extractEmails,
  extractCompanyName,
  companyFromEmailDomain,
  extractJobRole,
  parseJobPost,
} = require("../utils/jobPostParser");

describe("detectImageType", () => {
  it("recognises PNG", () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
    assert.equal(detectImageType(png), "image/png");
  });

  it("recognises JPEG", () => {
    assert.equal(detectImageType(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0])), "image/jpeg");
  });

  it("recognises WEBP", () => {
    const webp = Buffer.concat([
      Buffer.from("RIFF", "latin1"),
      Buffer.from([0x24, 0, 0, 0]),
      Buffer.from("WEBPVP8 ", "latin1"),
    ]);
    assert.equal(detectImageType(webp), "image/webp");
  });

  it("rejects text renamed as an image", () => {
    assert.equal(detectImageType(Buffer.from("hello, this is not an image")), null);
  });

  it("rejects a RIFF file that is not WEBP (e.g. WAV)", () => {
    const wav = Buffer.concat([
      Buffer.from("RIFF", "latin1"),
      Buffer.from([0x24, 0, 0, 0]),
      Buffer.from("WAVEfmt ", "latin1"),
    ]);
    assert.equal(detectImageType(wav), null);
  });

  it("rejects empty and non-buffer input", () => {
    assert.equal(detectImageType(Buffer.alloc(0)), null);
    assert.equal(detectImageType("not a buffer"), null);
    assert.equal(detectImageType(undefined), null);
  });
});

// Minimal headers: enough bytes for the size to be read, nothing more
const pngHeader = (width, height) => {
  const buf = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf);
  buf.writeUInt32BE(13, 8);
  buf.write("IHDR", 12, "latin1");
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  return buf;
};

const jpegHeader = (width, height) =>
  Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    // APP0 segment (length 16) that must be skipped
    Buffer.from([0xff, 0xe0, 0x00, 0x10]),
    Buffer.alloc(14),
    // SOF0: length 17, precision 8, height, width
    Buffer.from([0xff, 0xc0, 0x00, 0x11, 0x08]),
    Buffer.from([height >> 8, height & 0xff, width >> 8, width & 0xff]),
    Buffer.alloc(10),
  ]);

const webpHeader = (chunk, body) => {
  const buf = Buffer.alloc(40);
  buf.write("RIFF", 0, "latin1");
  buf.write("WEBP", 8, "latin1");
  buf.write(chunk, 12, "latin1");
  Buffer.from(body).copy(buf, 20);
  return buf;
};

describe("readImageSize", () => {
  it("reads PNG IHDR", () => {
    assert.deepEqual(readImageSize(pngHeader(1080, 2400), "image/png"), {
      width: 1080,
      height: 2400,
    });
  });

  it("reads a decompression-bomb PNG's declared size", () => {
    assert.deepEqual(readImageSize(pngHeader(50000, 50000), "image/png"), {
      width: 50000,
      height: 50000,
    });
  });

  it("reads JPEG SOF after skipping other segments", () => {
    assert.deepEqual(readImageSize(jpegHeader(1920, 1080), "image/jpeg"), {
      width: 1920,
      height: 1080,
    });
  });

  it("reads lossy WEBP (VP8)", () => {
    // frame tag (3 bytes), start code, width 800, height 600
    const body = [0, 0, 0, 0x9d, 0x01, 0x2a, 800 & 0xff, 800 >> 8, 600 & 0xff, 600 >> 8];
    assert.deepEqual(readImageSize(webpHeader("VP8 ", body), "image/webp"), {
      width: 800,
      height: 600,
    });
  });

  it("reads lossless WEBP (VP8L)", () => {
    // width-1 = 99, height-1 = 49 packed into 14-bit fields
    const w = 99;
    const h = 49;
    const body = [0x2f, w & 0xff, ((w >> 8) & 0x3f) | ((h & 0x03) << 6), (h >> 2) & 0xff, (h >> 10) & 0x0f];
    assert.deepEqual(readImageSize(webpHeader("VP8L", body), "image/webp"), {
      width: 100,
      height: 50,
    });
  });

  it("reads extended WEBP (VP8X)", () => {
    // 4 flag bytes, then 24-bit width-1 (2999) and height-1 (1999)
    const body = [0, 0, 0, 0, 0xb7, 0x0b, 0x00, 0xcf, 0x07, 0x00];
    assert.deepEqual(readImageSize(webpHeader("VP8X", body), "image/webp"), {
      width: 3000,
      height: 2000,
    });
  });

  it("returns null for truncated or junk data", () => {
    const pngSignatureOnly = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2]);
    assert.equal(readImageSize(pngSignatureOnly, "image/png"), null);
    assert.equal(readImageSize(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]), "image/jpeg"), null);
    assert.equal(readImageSize(webpHeader("JUNK", []), "image/webp"), null);
    assert.equal(readImageSize("nope", "image/png"), null);
  });
});

describe("extractEmails", () => {
  it("returns every email in order, lowercased and de-duplicated", () => {
    const text = "Send CV to HR@Acme.com or jobs@acme.com. Questions: hr@acme.com";
    assert.deepEqual(extractEmails(text), ["hr@acme.com", "jobs@acme.com"]);
  });

  it("drops trailing punctuation", () => {
    assert.deepEqual(extractEmails("Email: careers@acme.io."), ["careers@acme.io"]);
    assert.deepEqual(extractEmails("(talent@acme.co.in)"), ["talent@acme.co.in"]);
  });

  it("repairs OCR spacing around @ and dots", () => {
    assert.deepEqual(extractEmails("Mail hr @ acme . com today"), ["hr@acme.com"]);
  });

  it("repairs [at] / (dot) obfuscation", () => {
    assert.deepEqual(extractEmails("hr[at]acme[dot]com"), ["hr@acme.com"]);
    assert.deepEqual(extractEmails("jobs (at) acme (dot) co (dot) uk"), ["jobs@acme.co.uk"]);
  });

  it("does not join ordinary sentences into an email", () => {
    assert.deepEqual(extractEmails("Apply now. Remote friendly. Great team."), []);
  });

  it("returns an empty list for empty input", () => {
    assert.deepEqual(extractEmails(""), []);
    assert.deepEqual(extractEmails(undefined), []);
  });
});

describe("extractCompanyName", () => {
  it("prefers a labelled line", () => {
    assert.equal(extractCompanyName("Company: Acme Labs Pvt. Ltd.\nRole: Dev"), "Acme Labs Pvt. Ltd");
    assert.equal(extractCompanyName("Organisation - Globex"), "Globex");
  });

  it("cuts a location or separator off the label", () => {
    assert.equal(extractCompanyName("Company: Initech | Bangalore"), "Initech");
    assert.equal(extractCompanyName("Company: Initech - Remote"), "Initech");
  });

  it("finds 'X is hiring'", () => {
    assert.equal(extractCompanyName("Globex Corporation is hiring!"), "Globex Corporation");
  });

  it("finds 'Join X'", () => {
    assert.equal(extractCompanyName("Join Umbrella Health and build the future"), "Umbrella Health");
  });

  it("finds 'role at X'", () => {
    assert.equal(
      extractCompanyName("Exciting opening for a backend engineer at Hooli. Apply today"),
      "Hooli"
    );
  });

  it("ignores lowercase words after 'at'", () => {
    assert.equal(extractCompanyName("A great opportunity at a fast-growing startup"), null);
  });

  it("does not treat 'Join us' as a company", () => {
    assert.equal(extractCompanyName("Join Us\nWe build things"), null);
  });

  it("returns null when nothing is written", () => {
    assert.equal(extractCompanyName("We are hiring a designer. Mail hr@acme.com"), null);
  });
});

describe("companyFromEmailDomain", () => {
  it("turns the domain into a name", () => {
    assert.equal(companyFromEmailDomain("hr@acme.com"), "Acme");
    assert.equal(companyFromEmailDomain("hr@acme-labs.io"), "Acme Labs");
  });

  it("skips subdomains and country second-level labels", () => {
    assert.equal(companyFromEmailDomain("jobs@careers.acme-labs.co.in"), "Acme Labs");
    assert.equal(companyFromEmailDomain("hr@initech.com.au"), "Initech");
  });

  it("drops legal-form suffixes (regression for 'Propertyflowltd')", () => {
    assert.equal(companyFromEmailDomain("info@propertyflowltd.co.uk"), "Propertyflow");
    assert.equal(companyFromEmailDomain("hr@acme-ltd.com"), "Acme");
    assert.equal(companyFromEmailDomain("hr@initechinc.com"), "Initech");
    assert.equal(companyFromEmailDomain("hr@globexllc.io"), "Globex");
    assert.equal(companyFromEmailDomain("hr@acmepvt.in"), "Acme");
    assert.equal(companyFromEmailDomain("hr@umbrella-limited.co.uk"), "Umbrella");
  });

  it("keeps short names that merely end in a suffix", () => {
    assert.equal(companyFromEmailDomain("hr@zinc.com"), "Zinc");
  });

  it("gives no guess for free-mail providers", () => {
    assert.equal(companyFromEmailDomain("someone@gmail.com"), null);
    assert.equal(companyFromEmailDomain("someone@yahoo.co.in"), null);
    assert.equal(companyFromEmailDomain("someone@outlook.com"), null);
  });

  it("handles bad input", () => {
    assert.equal(companyFromEmailDomain("not-an-email"), null);
    assert.equal(companyFromEmailDomain(null), null);
  });
});

describe("extractJobRole", () => {
  it("prefers a labelled line", () => {
    assert.equal(extractJobRole("Position: Backend Developer (Remote)"), "Backend Developer");
    assert.equal(extractJobRole("Job Title - Front-End Engineer"), "Front-End Engineer");
  });

  it("finds 'hiring a X' and drops the tail", () => {
    assert.equal(
      extractJobRole("We are hiring a Senior React Developer at Acme."),
      "Senior React Developer"
    );
    assert.equal(extractJobRole("Hiring: Data Analyst"), "Data Analyst");
  });

  it("finds 'looking for an X'", () => {
    assert.equal(
      extractJobRole("We're looking for an Android Engineer to join our team"),
      "Android Engineer"
    );
  });

  it("reads the role from the line after a 'WE ARE HIRING' heading", () => {
    assert.equal(extractJobRole("WE ARE HIRING!\nUI/UX Designer\nApply now"), "UI/UX Designer");
  });

  it("ignores 'hiring manager' / 'hiring process'", () => {
    assert.equal(extractJobRole("The hiring manager will contact you."), null);
  });

  it("reads 'Hiring | X', 'Hiring: X' and 'Hiring - X'", () => {
    assert.equal(extractJobRole("Hiring | Frontend Developer (ReactJS)"), "Frontend Developer");
    assert.equal(extractJobRole("Hiring: Product Designer"), "Product Designer");
    assert.equal(extractJobRole("Hiring - DevOps Engineer"), "DevOps Engineer");
    assert.equal(extractJobRole("Hiring – QA Lead"), "QA Lead");
  });

  it("ignores hashtag lines (LinkedIn post, regression for '#React')", () => {
    const post = [
      "Hiring | Frontend Developer (ReactJS)",
      "We build mapping software for landscapers.",
      "#Hiring #React #FrontendJobs",
    ].join("\n");
    assert.equal(extractJobRole(post), "Frontend Developer");
    assert.equal(extractJobRole("#Hiring #React\n#Remote"), null);
    assert.equal(extractCompanyName("#Hiring #Acme\n#Remote"), null);
  });

  it("does not take 'again' as the role (regression for 'hiring again!')", () => {
    assert.equal(
      extractJobRole("Yes, we are hiring again!\nThis time, a full-stack engineer for our team"),
      null
    );
  });

  it("skips filler words after 'hiring' when a role follows", () => {
    assert.equal(
      extractJobRole("We are hiring again for a React Developer"),
      "React Developer"
    );
    assert.equal(extractJobRole("Hiring now: Data Engineer"), "Data Engineer");
  });

  it("rejects filler words on their own", () => {
    for (const word of ["now", "again", "soon", "for", "urgently"]) {
      assert.equal(extractJobRole(`We are hiring ${word}!`), null, word);
    }
  });

  it("returns null when there is no role", () => {
    assert.equal(extractJobRole("Send your CV to hr@acme.com"), null);
  });
});

describe("parseJobPost", () => {
  it("returns all emails, the first as primary, and text values", () => {
    const text = [
      "Acme Labs is hiring!",
      "Role: Full Stack Developer",
      "Send your resume to hr@acme.com or cc talent@acme.com",
    ].join("\n");

    assert.deepEqual(parseJobPost(text), {
      emails: ["hr@acme.com", "talent@acme.com"],
      primaryEmail: "hr@acme.com",
      companyName: "Acme Labs",
      companyNameSource: "text",
      jobRole: "Full Stack Developer",
    });
  });

  it("guesses the company from the email domain when not written", () => {
    const result = parseJobPost("We are hiring a QA Engineer.\nMail: jobs@globex-corp.com");
    assert.equal(result.companyName, "Globex Corp");
    assert.equal(result.companyNameSource, "email-domain");
    assert.equal(result.jobRole, "QA Engineer");
  });

  it("uses the first company-domain email when the primary is free-mail", () => {
    const result = parseJobPost("Contact recruiter@gmail.com or hr@initech.com");
    assert.equal(result.primaryEmail, "recruiter@gmail.com");
    assert.equal(result.companyName, "Initech");
    assert.equal(result.companyNameSource, "email-domain");
  });

  it("returns nulls when nothing can be found", () => {
    assert.deepEqual(parseJobPost("lorem ipsum"), {
      emails: [],
      primaryEmail: null,
      companyName: null,
      companyNameSource: null,
      jobRole: null,
    });
  });

  it("handles Windows line endings", () => {
    const result = parseJobPost("Company: Hooli\r\nPosition: SRE\r\nhr@hooli.com");
    assert.equal(result.companyName, "Hooli");
    assert.equal(result.jobRole, "SRE");
  });
});
