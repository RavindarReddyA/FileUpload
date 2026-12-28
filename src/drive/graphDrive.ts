import { putBlob } from "./putBlob";
import type { Drive, DriveFile, UploadOptions } from "./types";

const GRAPH = "https://graph.microsoft.com/v1.0";

/** OneDrive requires a multiple of 320 KiB, below 60 MiB. This is 10 MiB. */
export const CHUNK_SIZE = 32 * 320 * 1024;
const MAX_ATTEMPTS = 5;

interface GraphItem {
  id: string;
  name: string;
  size: number;
  createdDateTime: string;
  file?: object;
}

interface GraphPage {
  value: GraphItem[];
  "@odata.nextLink"?: string;
}

export interface GraphDriveOptions {
  getToken(): Promise<string>;
  /** Path of an existing folder; empty means the app's own folder. */
  folder: string;
  /** Delay before the first retry; doubles each time. */
  retryDelayMs?: number;
}

export class GraphDrive implements Drive {
  private readonly getToken: () => Promise<string>;
  private readonly segments: string[];
  private readonly retryDelayMs: number;

  constructor({ getToken, folder, retryDelayMs = 1000 }: GraphDriveOptions) {
    this.getToken = getToken;
    this.segments = folder.split("/").filter(Boolean).map(encodeURIComponent);
    this.retryDelayMs = retryDelayMs;
  }

  async list(): Promise<DriveFile[]> {
    const folder = this.segments.length
      ? `/me/drive/root:/${this.segments.join("/")}:`
      : "/me/drive/special/approot";
    let next: string | undefined =
      `${GRAPH}${folder}/children?$select=id,name,size,createdDateTime,file&$top=200`;
    const files: DriveFile[] = [];
    while (next) {
      const page: GraphPage = await (await this.request(next)).json();
      for (const item of page.value) {
        if (!item.file) continue;
        files.push({
          id: item.id,
          name: item.name,
          size: item.size,
          createdAt: item.createdDateTime,
        });
      }
      next = page["@odata.nextLink"];
    }
    return files.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async upload(file: File, { signal, onProgress }: UploadOptions): Promise<void> {
    const target = `${GRAPH}${this.filePath(file.name)}`;

    // An upload session needs at least one byte.
    if (file.size === 0) {
      await this.request(`${target}/content?@microsoft.graph.conflictBehavior=rename`, {
        method: "PUT",
        body: file,
        signal,
      });
      return;
    }

    const response = await this.request(`${target}/createUploadSession`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ item: { "@microsoft.graph.conflictBehavior": "rename" } }),
      signal,
    });
    const { uploadUrl } = (await response.json()) as { uploadUrl: string };

    try {
      await this.sendChunks(uploadUrl, file, signal, onProgress);
    } catch (error) {
      // Best effort: OneDrive also discards abandoned sessions by itself.
      void fetch(uploadUrl, { method: "DELETE" }).catch(() => {});
      throw error;
    }
  }

  async downloadUrl(id: string): Promise<string> {
    const response = await this.request(
      `${GRAPH}/me/drive/items/${encodeURIComponent(id)}?$select=id,@microsoft.graph.downloadUrl`,
    );
    const item = (await response.json()) as { "@microsoft.graph.downloadUrl"?: string };
    const url = item["@microsoft.graph.downloadUrl"];
    if (!url) throw new Error("OneDrive did not provide a download link.");
    return url;
  }

  async remove(id: string): Promise<void> {
    await this.request(`${GRAPH}/me/drive/items/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  }

  private filePath(name: string): string {
    const path = [...this.segments, encodeURIComponent(name)].join("/");
    return this.segments.length
      ? `/me/drive/root:/${path}:`
      : `/me/drive/special/approot:/${path}:`;
  }

  /** Sends chunks in order. After a failure, asks OneDrive where to resume. */
  private async sendChunks(
    uploadUrl: string,
    file: File,
    signal: AbortSignal,
    onProgress: (bytesSent: number) => void,
  ): Promise<void> {
    let offset = 0;
    let failures = 0;

    for (;;) {
      signal.throwIfAborted();
      const end = Math.min(offset + CHUNK_SIZE, file.size);
      const { status, body } = await putBlob(uploadUrl, file.slice(offset, end), {
        contentRange: `bytes ${offset}-${end - 1}/${file.size}`,
        signal,
        onProgress: (sent) => onProgress(offset + sent),
      });

      // Only 200 and 201 mean OneDrive has created the finished file.
      if (status === 200 || status === 201) {
        onProgress(file.size);
        return;
      }
      if (status === 202) {
        offset = nextOffset(body) ?? end;
        failures = 0;
        continue;
      }

      const retryable = status === 0 || status === 416 || status === 429 || status >= 500;
      if (!retryable || status === 507) throw new Error(describe(status, body));
      failures += 1;
      if (failures >= MAX_ATTEMPTS) throw new Error(describe(status, body));
      await sleep(this.retryDelayMs * 2 ** (failures - 1), signal);
      offset = (await resumeOffset(uploadUrl, signal)) ?? offset;
      onProgress(offset);
    }
  }

  private async request(url: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${await this.getToken()}`);
    let response: Response;
    try {
      response = await fetch(url, { ...init, headers });
    } catch (error) {
      init.signal?.throwIfAborted();
      throw new Error("Could not reach OneDrive. Check your connection.", { cause: error });
    }
    if (!response.ok) throw new Error(describe(response.status, await response.text()));
    return response;
  }
}

function nextOffset(body: string): number | undefined {
  try {
    const start = Number.parseInt(JSON.parse(body).nextExpectedRanges[0], 10);
    return Number.isNaN(start) ? undefined : start;
  } catch {
    return undefined;
  }
}

async function resumeOffset(
  uploadUrl: string,
  signal: AbortSignal,
): Promise<number | undefined> {
  try {
    const response = await fetch(uploadUrl, { signal });
    return response.ok ? nextOffset(await response.text()) : undefined;
  } catch {
    signal.throwIfAborted();
    return undefined;
  }
}

function describe(status: number, body: string): string {
  if (status === 0) return "Connection lost. Check your network and retry.";
  if (status === 401) return "OneDrive rejected the sign-in. Sign out, then sign in again.";
  if (status === 404) return "Not found in OneDrive. The file, folder or upload may be gone.";
  if (status === 429) return "OneDrive is busy. Wait a moment and retry.";
  if (status === 507) return "Your OneDrive is full.";
  let detail = "";
  try {
    detail = JSON.parse(body).error.message;
  } catch {
    // Not a Graph error body; the status is all we have.
  }
  return `OneDrive error ${status}${detail ? `: ${detail}` : ""}`;
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}
