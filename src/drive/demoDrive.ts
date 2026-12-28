import type { Drive, DriveFile, UploadOptions } from "./types";

/** Keeps files in this tab's memory so the UI can run without an account. */
export class DemoDrive implements Drive {
  private readonly files = new Map<string, { info: DriveFile; content: File }>();

  async list(): Promise<DriveFile[]> {
    return [...this.files.values()].map((entry) => entry.info).reverse();
  }

  async upload(file: File, { signal, onProgress }: UploadOptions): Promise<void> {
    for (let step = 1; step <= 10; step += 1) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      signal.throwIfAborted();
      onProgress((file.size * step) / 10);
    }
    const id = crypto.randomUUID();
    this.files.set(id, {
      info: { id, name: file.name, size: file.size, createdAt: new Date().toISOString() },
      content: file,
    });
  }

  async downloadUrl(id: string): Promise<string> {
    const entry = this.files.get(id);
    if (!entry) throw new Error("File not found.");
    return URL.createObjectURL(entry.content);
  }

  async remove(id: string): Promise<void> {
    this.files.delete(id);
  }
}
