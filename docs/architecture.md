# Architecture

Based on [requirements.md](requirements.md).

## Components

```mermaid
flowchart LR
    B[Browser<br/>React app] -->|sign in| M[Microsoft identity]
    M -->|access token| B
    B -->|list, delete, start upload| G[Microsoft Graph API]
    B -->|file contents, upload link| O[(OneDrive)]
    G --- O
```

The app itself is static files. There is no server of ours in the picture.

## What changed when OneDrive was chosen

The first design assumed object storage and had an API, a database and a cleanup
job. Each existed for a reason, and OneDrive removes that reason:

| Removed | Why it was there | What does the job now |
|---|---|---|
| API server | Hold storage credentials, check access | Each user's own Microsoft sign-in |
| Database | File names, owners, status | OneDrive already stores these |
| Cleanup job | Remove abandoned uploads | OneDrive discards expired upload sessions |

The cost is dependence on Microsoft, and no place to run logic users cannot
bypass.

## Upload flow

```mermaid
sequenceDiagram
    participant B as Browser
    participant G as Microsoft Graph
    participant O as OneDrive upload link
    B->>G: Start upload session (file name)
    G-->>B: Temporary upload link
    loop Each 10 MiB chunk, in order
        B->>O: Send chunk
        O-->>B: Next position expected
    end
    O-->>B: File created
    B->>G: List files
```

If a chunk fails, the app waits, asks OneDrive which position it expects next,
and continues from there. It gives up after five failures in a row. The file
does not exist in OneDrive until the last chunk arrives.

## Decisions

### 1. No server

- **Alternative:** our own API between the browser and OneDrive.
- **Why:** nothing left for it to do, so it would only add cost and risk.
- **Revisit if:** others must upload into one shared OneDrive, uploads need rules
  that users cannot bypass, or work must continue after the tab closes.

### 2. Access to one folder only

- **Alternative:** access to all the user's files.
- **Why:** if the app is ever compromised, only its own folder is exposed.
- **Cost:** files live under `Apps/<app name>`. Choosing another folder is
  possible, but requires the broader permission.

### 3. Every upload uses a chunked session

- **Alternative:** a single request for small files, sessions for large ones.
- **Why:** one path to build and test. Empty files are the exception, because a
  session needs at least one byte.
- **Cost:** one extra request per small file.

### 4. A duplicate name is kept as a renamed copy

- **Alternative:** overwrite, or refuse.
- **Why:** an upload should never destroy an existing file.

### 5. TypeScript, React and Vite

- **Why:** produces static files that are cheap to host anywhere.
- The interface depends on a small `Drive` interface, with one implementation
  for OneDrive and one for demo mode.

## Known limits

- Sign-in tokens are held in the browser tab's session storage, so a malicious
  script in the page could use them. Before deployment, add a Content Security
  Policy.
- If the connection drops exactly as the last chunk completes, the app may report
  a failure although the file was saved. A retry then creates a renamed copy.

## Milestones

1. **Done:** upload, list, download, delete, retry and sign-in, tested against a
   simulated Microsoft service.
2. **Next:** connect a real Microsoft account and test with real files.
3. Deploy, with a Content Security Policy and the live address registered as a
   redirect URI.
