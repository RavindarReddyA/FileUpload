import { useCallback, useEffect, useRef, useState } from "react";
import type { Drive } from "./drive/types";

const MAX_PARALLEL = 3;

export interface Upload {
  id: string;
  file: File;
  status: "waiting" | "uploading" | "done" | "failed" | "cancelled";
  sent: number;
  error?: string;
}

/** Upload queue: a few files at a time, each failing or retrying on its own. */
export function useUploads(drive: Drive, onUploaded: () => void) {
  const [uploads, setUploads] = useState<Upload[]>([]);
  const running = useRef(new Map<string, AbortController>());

  const update = useCallback((id: string, change: Partial<Upload>) => {
    setUploads((all) => all.map((u) => (u.id === id ? { ...u, ...change } : u)));
  }, []);

  useEffect(() => {
    for (const upload of uploads) {
      if (running.current.size >= MAX_PARALLEL) break;
      if (upload.status !== "waiting" || running.current.has(upload.id)) continue;

      const { id, file } = upload;
      const controller = new AbortController();
      running.current.set(id, controller);
      update(id, { status: "uploading" });
      drive
        .upload(file, {
          signal: controller.signal,
          onProgress: (sent) => update(id, { sent }),
        })
        .then(
          (): Partial<Upload> => ({ status: "done", sent: file.size }),
          (error: unknown): Partial<Upload> =>
            controller.signal.aborted
              ? { status: "cancelled" }
              : {
                  status: "failed",
                  error: error instanceof Error ? error.message : String(error),
                },
        )
        .then((change) => {
          // Free the slot first: the state change is what starts the next file.
          running.current.delete(id);
          update(id, change);
          if (change.status === "done") onUploaded();
        });
    }
  }, [uploads, drive, onUploaded, update]);

  const active = uploads.some((u) => u.status === "waiting" || u.status === "uploading");

  // Closing the tab stops uploads, so ask first.
  useEffect(() => {
    if (!active) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [active]);

  return {
    uploads,
    add: (files: File[]) =>
      setUploads((all) => [
        ...all,
        ...files.map(
          (file): Upload => ({ id: crypto.randomUUID(), file, status: "waiting", sent: 0 }),
        ),
      ]),
    cancel: (id: string) => {
      const controller = running.current.get(id);
      if (controller) controller.abort();
      else update(id, { status: "cancelled" });
    },
    retry: (id: string) => update(id, { status: "waiting", sent: 0, error: undefined }),
    clearFinished: () =>
      setUploads((all) =>
        all.filter((u) => u.status === "waiting" || u.status === "uploading"),
      ),
  };
}
