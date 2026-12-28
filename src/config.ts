export const clientId = (import.meta.env.VITE_MS_CLIENT_ID ?? "").trim();
export const tenant = (import.meta.env.VITE_MS_TENANT ?? "").trim() || "common";

/** Path of an existing OneDrive folder; empty means the app's own folder. */
export const folder = (import.meta.env.VITE_ONEDRIVE_FOLDER ?? "").trim();

/** Ask only for what the chosen folder needs. */
export const scopes = [folder ? "Files.ReadWrite" : "Files.ReadWrite.AppFolder"];
