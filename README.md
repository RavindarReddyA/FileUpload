# FileUpload

A web app for uploading files to your OneDrive. It runs entirely in the browser:
there is no server or database to operate.

- [Requirements](docs/requirements.md): what we are building, and what we are assuming
- [Architecture](docs/architecture.md): how it works, and why

## Try it without an account

Needs Node.js 22 or later.

```sh
npm install
npm run dev
```

Open http://localhost:5173/. With no client ID set, the app runs in demo mode:
files stay in the tab and nothing is uploaded.

## Connect your OneDrive

Microsoft needs to know about the app before anyone can sign in to it.

1. In the [Microsoft Entra admin center](https://entra.microsoft.com), open
   **App registrations** and choose **New registration**. A personal account may
   first need an Entra directory, which comes with an Azure account.
2. Name it, for example `FileUpload`. The name becomes the OneDrive folder name.
3. Choose the supported account types. For personal OneDrive, the choice must
   include personal Microsoft accounts.
4. Add a redirect URI: platform **Single-page application**, address
   `http://localhost:5173/`, including the final slash.
5. Copy the **Application (client) ID**. Do not create a client secret; this app
   does not use one.
6. Copy `.env.example` to `.env.local`, set `VITE_MS_CLIENT_ID`, and restart
   `npm run dev`. If you allowed only your organisation, also set
   `VITE_MS_TENANT` to your directory (tenant) ID.

Files go to `Apps/<app name>` in OneDrive, and the app can reach only that
folder. To use an existing folder, set `VITE_ONEDRIVE_FOLDER`; the app must then
ask for access to all your files. A work or school account may need an
administrator to approve the app.

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Run locally |
| `npm test` | Run the tests |
| `npm run build` | Check types and build static files into `dist/` |
