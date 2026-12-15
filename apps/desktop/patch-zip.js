// Reuse electron-updater's content-defined block plan, but validate every
// single-range response. GitHub release assets don't support multipart ranges.
const fs = require("node:fs/promises");
const path = require("node:path");
const { createReadStream } = require("node:fs");
const { createHash } = require("node:crypto");
const gunzip = require("node:util").promisify(require("node:zlib").gunzip);
const {
  computeOperations,
  OperationKind,
} = require("electron-updater/out/differentialDownloader/downloadPlanBuilder");

async function digest(file) {
  const hash = createHash("sha512");
  for await (const chunk of createReadStream(file, {
    highWaterMark: 1024 * 1024,
  }))
    hash.update(chunk);
  return hash.digest("base64");
}

async function decode(data, size) {
  const map = JSON.parse(
    await gunzip(data, { maxOutputLength: 16 * 1024 * 1024 }),
  );
  const file = map.files?.[0];
  if (
    map.files?.length !== 1 ||
    file.name !== "file" ||
    file.offset !== 0 ||
    !Array.isArray(file.sizes) ||
    !Array.isArray(file.checksums) ||
    file.sizes.length !== file.checksums.length ||
    file.sizes.length > 200000 ||
    file.sizes.some((n) => !Number.isSafeInteger(n) || n <= 0) ||
    file.sizes.reduce((a, b) => a + b, 0) !== size
  )
    throw Error("Invalid update metadata");
  return map;
}

async function readBody(response, limit) {
  const chunks = [];
  let length = 0;
  for await (const chunk of response.body) {
    length += chunk.byteLength;
    if (length > limit) throw Error("Update response too large");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, length);
}

async function rebuild({
  cacheDir,
  destination,
  url,
  info,
  fetch,
  progress,
  signal,
}) {
  if (!Number.isSafeInteger(info.size) || info.size <= 0 || !info.sha512)
    throw Error("Invalid update metadata");
  const zip = path.join(cacheDir, "update.zip");
  const stat = await fs.stat(zip);
  const mapResponse = await fetch(url + ".blockmap", {
    signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
    cache: "no-store",
  });
  if (!mapResponse.ok) throw Error("Blockmap HTTP " + mapResponse.status);
  const raw = await readBody(mapResponse, 4 * 1024 * 1024);
  const old = await decode(
    await fs.readFile(path.join(cacheDir, "current.blockmap")),
    stat.size,
  );
  const next = await decode(raw, info.size);
  if (old.version !== next.version) throw Error("Incompatible blockmap");
  const ops = computeOperations(old, next, { info() {}, warn() {} });
  let offset = 0,
    total = 0,
    transferred = 0;
  const ranges = [],
    copies = [];
  for (const op of ops) {
    const length = op.end - op.start;
    if (op.kind === OperationKind.DOWNLOAD) {
      if (op.start !== offset) throw Error("Invalid block offset");
      for (let pos = offset; pos < op.end; pos += 4 * 1024 * 1024)
        ranges.push([pos, Math.min(op.end, pos + 4 * 1024 * 1024)]);
      total += length;
    } else copies.push([op.start, offset, length]);
    offset += length;
  }
  if (offset !== info.size || total === info.size)
    throw Error("No matching update blocks");
  const notify = () =>
    progress({
      transferred,
      total,
      percent: total ? (100 * transferred) / total : 0,
    });
  notify();
  const output = await fs.open(destination, "w", 0o600);
  const cancel = new AbortController();
  const abort = AbortSignal.any([signal, cancel.signal]);
  async function write(data, position) {
    let n = 0;
    while (n < data.length) {
      const { bytesWritten } = await output.write(
        data,
        n,
        data.length - n,
        position + n,
      );
      if (!bytesWritten) throw Error("Incomplete ZIP write");
      n += bytesWritten;
    }
  }
  async function copyLocal() {
    const input = await fs.open(zip, "r");
    try {
      const buffer = Buffer.allocUnsafe(1024 * 1024);
      for (const [start, target, len] of copies) {
        let n = 0;
        while (n < len) {
          abort.throwIfAborted();
          const { bytesRead } = await input.read(
            buffer,
            0,
            Math.min(buffer.length, len - n),
            start + n,
          );
          if (!bytesRead) throw Error("Incomplete cached ZIP");
          await write(buffer.subarray(0, bytesRead), target + n);
          n += bytesRead;
        }
      }
    } finally {
      await input.close();
    }
  }
  let index = 0,
    asset = url,
    last = 0;
  async function download() {
    while (index < ranges.length) {
      const [start, end] = ranges[index++];
      for (let attempt = 0; ; attempt++) {
        abort.throwIfAborted();
        try {
          const res = await fetch(asset, {
            headers: { Range: "bytes=" + start + "-" + (end - 1) },
            cache: "no-store",
            signal: AbortSignal.any([abort, AbortSignal.timeout(30000)]),
          });
          if (
            res.status !== 206 ||
            res.headers.get("content-range") !==
              "bytes " + start + "-" + (end - 1) + "/" + info.size
          ) {
            await res.body?.cancel();
            throw Error("Invalid range HTTP " + res.status);
          }
          if (res.url?.startsWith("https://")) asset = res.url;
          const part = await readBody(res, end - start);
          if (part.length !== end - start) throw Error("Incomplete range");
          await write(part, start);
          transferred += part.length;
          if (Date.now() - last > 150 || transferred === total) {
            notify();
            last = Date.now();
          }
          break;
        } catch (error) {
          if (
            attempt >= 1 ||
            /Invalid range HTTP 200|ENOSPC/.test(error.message)
          )
            throw error;
          asset = url;
        }
      }
    }
  }
  const tasks = [copyLocal(), ...Array.from({ length: 4 }, download)];
  try {
    await Promise.all(tasks);
  } finally {
    cancel.abort();
    await Promise.allSettled(tasks);
    await output.close();
  }
  if ((await digest(destination)) !== info.sha512)
    throw Error("ZIP sha512 checksum mismatch");
  await fs.writeFile(
    path.join(path.dirname(destination), "current.blockmap"),
    raw,
  );
  return { transferred, total, size: info.size };
}
module.exports = { rebuild, digest };
