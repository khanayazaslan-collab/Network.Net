import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { storagePut, storageRead } from "../server/storage";

describe("yerel disk depolama (Forge yokken)", () => {
  let dir = "";
  const previous = process.env.LOCAL_STORAGE_DIR;

  beforeAll(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "network-storage-"));
    process.env.LOCAL_STORAGE_DIR = dir;
  });

  afterAll(async () => {
    if (previous === undefined) delete process.env.LOCAL_STORAGE_DIR;
    else process.env.LOCAL_STORAGE_DIR = previous;
    await rm(dir, { recursive: true, force: true });
  });

  it("yazdığı baytları aynen geri okur", async () => {
    const payload = Buffer.from([1, 2, 3, 4, 5, 250]);
    const stored = await storagePut("network/media/1/test.encrypted", payload);
    const read = await storageRead(stored.key);
    expect(Buffer.compare(read, payload)).toBe(0);
  });

  it("depolama dizini dışına çıkan anahtarları reddeder", async () => {
    await expect(storageRead("../../etc/passwd")).rejects.toThrow(
      "Invalid storage key",
    );
  });
});
