import { useCallback, useEffect, useRef, useState, type DragEvent } from "react";
import type { Drive, DriveFile } from "./drive/types";
import { formatSize } from "./format";
import { useUploads } from "./useUploads";

interface Props {
  drive: Drive;
  location: string;
  demo: boolean;
  userName?: string;
  onSignOut?: () => void;
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function App({ drive, location, demo, userName, onSignOut }: Props) {
  const [files, setFiles] = useState<DriveFile[] | null>(null);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const latestRefresh = useRef(0);

  const refresh = useCallback(async () => {
    const mine = ++latestRefresh.current;
    try {
      const result = await drive.list();
      // Ignore a slow response that a newer refresh has overtaken.
      if (mine !== latestRefresh.current) return;
      setFiles(result);
      setError("");
    } catch (e) {
      if (mine === latestRefresh.current) setError(message(e));
    }
  }, [drive]);

  useEffect(() => void refresh(), [refresh]);

  const { uploads, add, cancel, retry, clearFinished } = useUploads(drive, refresh);

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    // Skip folders, which browsers list alongside files but cannot read as one.
    const dropped = [...event.dataTransfer.items]
      .filter((item) => item.kind === "file" && !item.webkitGetAsEntry()?.isDirectory)
      .map((item) => item.getAsFile())
      .filter((file) => file !== null);
    add(dropped);
  };

  const download = async (file: DriveFile) => {
    try {
      const link = document.createElement("a");
      link.href = await drive.downloadUrl(file.id);
      link.download = file.name;
      // Navigating this tab would trigger the "uploads in progress" warning.
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.click();
    } catch (e) {
      setError(message(e));
    }
  };

  const remove = async (file: DriveFile) => {
    if (!window.confirm(`Delete "${file.name}"?`)) return;
    try {
      await drive.remove(file.id);
      await refresh();
    } catch (e) {
      setError(message(e));
    }
  };

  return (
    <main>
      <header>
        <div>
          <h1>FileUpload</h1>
          <p className="muted">Saving to {location}</p>
        </div>
        {onSignOut && (
          <div className="account">
            <span className="muted">{userName}</span>
            <button onClick={onSignOut}>Sign out</button>
          </div>
        )}
      </header>

      {demo && (
        <p className="notice">
          <strong>Demo mode.</strong> Files stay in this tab and are not sent to OneDrive.
          See the README to connect your account.
        </p>
      )}
      {error && (
        <p className="error" role="alert">
          {error} <button onClick={() => void refresh()}>Reload files</button>
        </p>
      )}

      <label
        className={dragging ? "dropzone dragging" : "dropzone"}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <input
          type="file"
          multiple
          onChange={(event) => {
            add([...(event.target.files ?? [])]);
            // Lets the same file be chosen again.
            event.target.value = "";
          }}
        />
        <strong>Choose files</strong> or drop them here
      </label>

      {uploads.length > 0 && (
        <section aria-label="Uploads">
          <div className="section-title">
            <h2>Uploads</h2>
            <button onClick={clearFinished}>Clear finished</button>
          </div>
          <ul>
            {uploads.map((u) => (
              <li key={u.id}>
                <div className="grow">
                  <span className="name">{u.file.name}</span>
                  {u.status === "uploading" && (
                    <progress
                      aria-label={`Uploading ${u.file.name}`}
                      max={u.file.size || 1}
                      value={u.sent}
                    />
                  )}
                  <span className={u.status === "failed" ? "failed" : "muted"}>
                    {u.status === "uploading"
                      ? `${formatSize(u.sent)} of ${formatSize(u.file.size)}`
                      : u.status === "failed"
                        ? `Failed: ${u.error}`
                        : u.status[0].toUpperCase() + u.status.slice(1)}
                  </span>
                </div>
                {(u.status === "waiting" || u.status === "uploading") && (
                  <button aria-label={`Cancel ${u.file.name}`} onClick={() => cancel(u.id)}>
                    Cancel
                  </button>
                )}
                {(u.status === "failed" || u.status === "cancelled") && (
                  <button aria-label={`Retry ${u.file.name}`} onClick={() => retry(u.id)}>
                    Retry
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-label="Files">
        <div className="section-title">
          <h2>Files</h2>
          <button onClick={() => void refresh()}>Refresh</button>
        </div>
        {files === null && !error && <p className="muted">Loading…</p>}
        {files?.length === 0 && <p className="muted">No files yet.</p>}
        <ul>
          {files?.map((file) => (
            <li key={file.id}>
              <div className="grow">
                <span className="name">{file.name}</span>
                <span className="muted">
                  {formatSize(file.size)} · {new Date(file.createdAt).toLocaleString()}
                </span>
              </div>
              <button aria-label={`Download ${file.name}`} onClick={() => void download(file)}>
                Download
              </button>
              <button aria-label={`Delete ${file.name}`} onClick={() => void remove(file)}>
                Delete
              </button>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
