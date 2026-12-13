# Email draft generation tests (Gemini)

## Automated tests

`cd backend && npm test` runs **138 / 138** passing. Gemini and the database are mocked, so the suite needs no API key or MongoDB.

## Real Gemini run

A throwaway user with a small test resume (React, Node.js, Express, MongoDB, Tailwind CSS, one project) generated an email for a real LinkedIn post (Frontend Developer, ReactJS). The post also asked for Redux, Ant Design, Mapbox and 3–5 years of experience, which the test resume does not have. All test data was deleted afterwards.

### First run (straight after the Code0 build)

Correct facts and no invented skills, but:

- the whole email came back as **one long line**;
- it used stock phrases such as "I am writing to express my interest" and "I am confident in my ability".

### After asking Code0 to fix layout and tone, and add a rate limit

```
Subject: Frontend Developer application - Riya Test

Hi Peeyusha,

I am applying for the Frontend Developer position at SiteRecon.

I build web interfaces using React. In my project CollabDoc, I created a real-time collaborative document editor using React and Socket.io. My resume is attached.

Best,
Riya Test
```

| Test | Expected | Got |
|------|----------|-----|
| Generate before uploading a resume | 400 | 400 ✅ |
| Generate with real Gemini | 201 | 201 ✅ (about 4–5 s) |
| Body under 180 words | yes | 40 words ✅ |
| No markdown | none | none ✅ |
| Skills not in the resume (Redux, Ant Design, Mapbox, "years of experience") | not claimed | not claimed ✅ |
| Stock AI phrases | none | none ✅ |
| Greeting, paragraphs and sign-off on separate lines | yes | yes ✅ |
| Subject has role and candidate name | yes | yes ✅ |
| Saved to history as `draft` | yes | yes ✅ |
| Edit subject | 200 | 200 ✅ |
| Change status through the edit route | 400 | 400 ✅ |
| Another user opens or deletes the draft | 404 | 404 ✅ |
| Malformed id | 404 | 404 ✅ |
| Empty job post text | 400 | 400 ✅ |
| 6th generate call in a minute | 429 | 429 ✅ |
| A different user at the same time | not blocked | not blocked ✅ |

**Privacy note:** the resume and profile are sent to the Gemini API to write the email.
