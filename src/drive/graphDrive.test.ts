import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CHUNK_SIZE, GraphDrive } from "./graphDrive";
import { putBlob } from "./putBlob";

vi.mock("./putBlob", () => ({ putBlob: vi.fn() }));

const put = vi.mocked(putBlob);
const fetchMock = vi.fn<typeof fetch>();
const UPLOAD_URL = "https://upload.example/session";
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

const drive = (folder = "") =>
  new GraphDrive({ getToken: async () => "token", folder, retryDelayMs: 0 });
const options = () => ({ signal: new AbortController().signal, onProgress: vi.fn() });
const file = (size: number, name = "a.bin") => new File([new Uint8Array(size)], name);
const ranges = () => put.mock.calls.map(([, , o]) => o.contentRange);

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation(async (_url, init) =>
    init?.method === "POST" ? json({ uploadUrl: UPLOAD_URL }) : new Response(null, { status: 204 }),
  );
});
afterEach(() => {
  fetchMock.mockReset();
  put.mockReset();
});

describe("upload", () => {
  it("uses a chunk size OneDrive accepts", () => {
    expect(CHUNK_SIZE % (320 * 1024)).toBe(0);
    expect(CHUNK_SIZE).toBeLessThan(60 * 1024 * 1024);
  });

  it("sends chunks in order and covers every byte", async () => {
    const size = CHUNK_SIZE + 5;
    put
      .mockResolvedValueOnce({ status: 202, body: `{"nextExpectedRanges":["${CHUNK_SIZE}-"]}` })
      .mockResolvedValueOnce({ status: 201, body: "{}" });
    await drive().upload(file(size), options());
    expect(ranges()).toEqual([
      `bytes 0-${CHUNK_SIZE - 1}/${size}`,
      `bytes ${CHUNK_SIZE}-${size - 1}/${size}`,
    ]);
  });

  it("resumes from the position OneDrive reports after a dropped connection", async () => {
    const size = CHUNK_SIZE * 2;
    put
      .mockResolvedValueOnce({ status: 0, body: "" })
      .mockResolvedValueOnce({ status: 201, body: "{}" });
    fetchMock.mockImplementation(async (_url, init) =>
      init?.method === "POST"
        ? json({ uploadUrl: UPLOAD_URL })
        : json({ nextExpectedRanges: [`${CHUNK_SIZE}-`] }),
    );
    await drive().upload(file(size), options());
    expect(ranges()[1]).toBe(`bytes ${CHUNK_SIZE}-${size - 1}/${size}`);
  });

  it("gives up after repeated failures and discards the session", async () => {
    put.mockResolvedValue({ status: 503, body: "" });
    await expect(drive().upload(file(5), options())).rejects.toThrow("503");
    expect(put).toHaveBeenCalledTimes(5);
    expect(fetchMock).toHaveBeenLastCalledWith(UPLOAD_URL, { method: "DELETE" });
  });

  it("does not retry when OneDrive is full", async () => {
    put.mockResolvedValue({ status: 507, body: "" });
    await expect(drive().upload(file(5), options())).rejects.toThrow("full");
    expect(put).toHaveBeenCalledTimes(1);
  });

  it("stops when cancelled", async () => {
    const controller = new AbortController();
    put.mockImplementation(async () => {
      controller.abort();
      return { status: 202, body: "" };
    });
    await expect(
      drive().upload(file(CHUNK_SIZE * 2), { signal: controller.signal, onProgress: vi.fn() }),
    ).rejects.toThrow();
    expect(put).toHaveBeenCalledTimes(1);
  });

  it("uploads an empty file without a session", async () => {
    await drive().upload(file(0), options());
    expect(put).not.toHaveBeenCalled();
    expect(String(fetchMock.mock.calls[0][0])).toContain("/content?");
  });

  it("escapes names and targets the configured folder", async () => {
    put.mockResolvedValue({ status: 201, body: "{}" });
    await drive("/My Docs/In/").upload(file(1, "50% #1.txt"), options());
    expect(String(fetchMock.mock.calls[0][0])).toContain(
      "/me/drive/root:/My%20Docs/In/50%25%20%231.txt:/createUploadSession",
    );
  });
});

describe("list", () => {
  it("follows pages, skips folders and sorts newest first", async () => {
    fetchMock
      .mockResolvedValueOnce(
        json({
          value: [
            { id: "1", name: "old", size: 1, createdDateTime: "2026-01-01T00:00:00Z", file: {} },
            { id: "2", name: "folder", size: 0, createdDateTime: "2026-01-02T00:00:00Z" },
          ],
          "@odata.nextLink": "https://graph.microsoft.com/next",
        }),
      )
      .mockResolvedValueOnce(
        json({
          value: [
            { id: "3", name: "new", size: 1, createdDateTime: "2026-02-01T00:00:00Z", file: {} },
          ],
        }),
      );
    expect((await drive().list()).map((f) => f.name)).toEqual(["new", "old"]);
  });
});
