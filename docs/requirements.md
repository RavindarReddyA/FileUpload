# Requirements

## Goal

A small team can upload files from a browser to private cloud storage, then
find, download and delete them later.

## Assumptions

These are working defaults, not confirmed facts. Each lists what would make us
revisit it.

| # | Assumption | Why this default | Revisit if |
|---|---|---|---|
| A1 | Users are a small, known team (under 100) | Needs real access control, but not public-scale abuse protection | Anyone can sign up |
| A2 | Documents and images, up to 100 MB each | Covers common files with a single upload request | Large video, or unreliable connections: add chunked, resumable uploads |
| A3 | The cloud location is object storage (S3, Azure Blob, Google Cloud Storage) | Built for application files; supports direct browser uploads | It is Google Drive, OneDrive or SharePoint: sign-in and upload flow change |
| A4 | A learning project, built to internal-tool quality | Sound basics without enterprise overhead | It will be sold, or hold regulated data |

A3 is the most expensive to get wrong, so confirm it before milestone 2.

## Functional requirements

| # | Requirement | Done when |
|---|---|---|
| F1 | Upload one or more files by picker or drag and drop | Each file appears in the list after upload |
| F2 | Show progress and errors | Each file has its own progress; a failed file can be retried alone |
| F3 | List files | Shows name, size, type and upload date, newest first |
| F4 | Download a file | The original file is returned unchanged |
| F5 | Delete a file | It leaves the list, and its contents leave storage |
| F6 | Sign in | A user can never see or change another user's files |

## Non-functional requirements

| # | Quality | Target |
|---|---|---|
| N1 | Security | Storage is private; upload and download links expire within 15 minutes |
| N2 | Validation | Size and type limits are enforced on the server, not only in the browser |
| N3 | Portability | Changing storage provider touches one module |
| N4 | Reliability | An interrupted upload never appears as a complete file |
| N5 | Local development | Runs on a laptop with no cloud account |

## Not in version 1

Folders, sharing, versions, previews, resumable uploads, virus scanning, mobile
app. Virus scanning becomes necessary if users can share files or the public
can upload.
