export interface PutResult {
  /** 0 when the request never completed. */
  status: number;
  body: string;
}

/**
 * PUT with upload progress, which fetch does not report. Sends no Authorization
 * header: upload links are pre-authorised and OneDrive may reject one.
 */
export function putBlob(
  url: string,
  blob: Blob,
  options: {
    contentRange: string;
    signal: AbortSignal;
    onProgress(sent: number): void;
  },
): Promise<PutResult> {
  const { contentRange, signal, onProgress } = options;
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const abort = () => xhr.abort();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Range", contentRange);
    xhr.upload.onprogress = (event) => onProgress(event.loaded);
    xhr.onabort = () => reject(signal.reason);
    xhr.onloadend = () => {
      signal.removeEventListener("abort", abort);
      resolve({ status: xhr.status, body: xhr.responseText });
    };
    signal.addEventListener("abort", abort, { once: true });
    xhr.send(blob);
  });
}
