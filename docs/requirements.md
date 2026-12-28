# Requirements

## Goal

A person can upload files from a browser to their own OneDrive, then find,
download and delete them.

## Confirmed

- The storage location is OneDrive. This replaced the original assumption of
  object storage; see [architecture.md](architecture.md) for what changed.

## Assumptions

| # | Assumption | Why this default | Revisit if |
|---|---|---|---|
| A1 | Each user signs in and uploads to **their own** OneDrive | Microsoft handles identity and access; no server needed | Other people must upload into one person's OneDrive: that needs a server |
| A2 | The account may be personal, work or school | Not yet known | Only one kind is wanted: restrict it with `VITE_MS_TENANT` |
| A3 | A learning project, built to internal-tool quality | Sound basics without enterprise overhead | It will be sold, or hold regulated data |

A1 is the most expensive to get wrong.

## Functional requirements

| # | Requirement | Done when |
|---|---|---|
| F1 | Upload one or more files by picker or drag and drop | Each file appears in the list after upload |
| F2 | Show progress and errors | Each file has its own progress, and can be cancelled or retried alone |
| F3 | List files | Shows name, size and upload date, newest first |
| F4 | Download a file | The original file is returned unchanged |
| F5 | Delete a file | It leaves the list after confirmation |
| F6 | Sign in | The app shows only the signed-in user's files |

## Non-functional requirements

| # | Quality | Target |
|---|---|---|
| N1 | Security | Ask for the least OneDrive access possible; store no secrets in the app |
| N2 | Reliability | A short connection loss resumes; an interrupted upload never appears as a complete file |
| N3 | Large files | Memory use does not grow with file size |
| N4 | Local development | The interface runs without a Microsoft account |

The server-enforced size and type limits from the first draft were dropped.
People are writing to their own storage, so OneDrive's own limits apply.

## Not in version 1

Folder upload, sharing, previews, continuing an upload after the tab closes,
mobile app.
