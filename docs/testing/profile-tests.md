# Profile API tests

Run against the real MongoDB Atlas database with two throwaway users. All test users, profiles and uploaded files were deleted afterwards.

| # | Test | Expected | Got | Result | Message |
|---|------|----------|-----|--------|---------|
| 1 | GET profile without token | 401 | 401 | PASS | Not authorized, no token |
| 2 | GET profile first time (auto-created, empty) | 200 | 200 | PASS | Profile fetched successfully |
| 3 | PUT valid profile (trims, removes duplicate skills) | 200 | 200 | PASS | skills: React, Node.js, MongoDB |
| 4 | PUT `javascript:` URL | 400 | 400 | PASS | Portfolio URL must be a valid http(s) URL |
| 5 | PUT `ftp://` URL | 400 | 400 | PASS | LinkedIn URL must be a valid http(s) URL |
| 6 | PUT 21 skills | 400 | 400 | PASS | You can add at most 20 skills |
| 7 | PUT bio of 1001 characters | 400 | 400 | PASS | Bio cannot exceed 1000 characters |
| 8 | PUT skills as a string | 400 | 400 | PASS | Skills must be an array of strings |
| 9 | PUT project without name | 400 | 400 | PASS | Project 1 needs a name |
| 10 | Bad updates did not change the saved profile | 200 | 200 | PASS | still 3 skills |
| 11 | Download before any upload | 404 | 404 | PASS | No resume uploaded |
| 12 | Upload without token | 401 | 401 | PASS | Not authorized, no token |
| 13 | Upload with no file | 400 | 400 | PASS | Please upload a PDF file |
| 14 | Upload a real PDF | 200 | 200 | PASS | 1 file on disk |
| 15 | Text file renamed to `.pdf` and sent as `application/pdf` | 400 | 400 | PASS | Only PDF files are allowed (file removed) |
| 16 | PNG image | 400 | 400 | PASS | Only PDF files are allowed |
| 17 | PDF over 2 MB | 400 | 400 | PASS | File too large. Maximum size is 2 MB |
| 18 | Extra text field sent with the file | 400 | 400 | PASS | Upload error: Too many fields |
| 19 | Two files at once | 400 | 400 | PASS | Upload error: Too many files |
| 20 | Replace resume, original name `../../evil.pdf` | 200 | 200 | PASS | old file deleted, nothing written outside `uploads/resumes` |
| 21 | Download resume | 200 | 200 | PASS | newest file, starts with `%PDF` |
| 22 | Another user asks for their own (missing) resume | 404 | 404 | PASS | cannot reach the first user's file |

Every response was also checked to make sure it never contains the server file path or a password.

Tests 15, 18 and 19 cover the two extra checks added during the Code0 session: the `%PDF` signature check (my request on the plan) and the single-file-part limit (found by the Code0 Security Reviewer).
