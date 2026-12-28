export interface DriveFile {
  id: string;
  name: string;
  size: number;
  createdAt: string;
}

export interface UploadOptions {
  signal: AbortSignal;
  onProgress(bytesSent: number): void;
}

/** Everything the UI needs from a storage location. */
export interface Drive {
  list(): Promise<DriveFile[]>;
  upload(file: File, options: UploadOptions): Promise<void>;
  downloadUrl(id: string): Promise<string>;
  remove(id: string): Promise<void>;
}
