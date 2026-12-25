(() => {
  "use strict";

  // Small ZIP reader/writer for datasets. Files are stored uncompressed (pictures are already
  // compressed); reading also accepts the normal "deflate" ZIPs made by Windows or macOS.
  const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
    for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n;
  });

  function crc32(bytes) {
    let crc = -1;
    for (const b of bytes) crc = CRC_TABLE[(crc ^ b) & 255] ^ (crc >>> 8);
    return (crc ^ -1) >>> 0;
  }

  // Each field is [size in bytes, value]
  function record(...fields) {
    const view = new DataView(new ArrayBuffer(fields.reduce((sum, [size]) => sum + size, 0)));
    let at = 0;
    for (const [size, value] of fields) {
      if (size === 4) view.setUint32(at, value, true);
      else view.setUint16(at, value, true);
      at += size;
    }
    return view.buffer;
  }

  // files: [{ name, content: string | Blob }]
  async function write(files) {
    const now = new Date();
    const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    const body = [];
    const directory = [];
    let offset = 0;
    let directorySize = 0;
    for (const file of files) {
      const name = new TextEncoder().encode(file.name);
      const data = new Uint8Array(await new Blob([file.content]).arrayBuffer());
      // version, flags (UTF-8 names), method (stored), time, date, crc, sizes, name length, extra length
      const shared = [[2, 20], [2, 0x800], [2, 0], [2, time], [2, date], [4, crc32(data)], [4, data.length], [4, data.length], [2, name.length], [2, 0]];
      body.push(record([4, 0x04034b50], ...shared), name, data);
      directory.push(record([4, 0x02014b50], [2, 20], ...shared, [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]), name);
      offset += 30 + name.length + data.length;
      directorySize += 46 + name.length;
    }
    const end = record([4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, directorySize], [4, offset], [2, 0]);
    return new Blob([...body, ...directory, end], { type: "application/zip" });
  }

  // Returns Map(name -> Blob)
  async function read(blob) {
    const buffer = await blob.arrayBuffer();
    const view = new DataView(buffer);
    let end = buffer.byteLength - 22;
    while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
    if (end < 0) throw new Error("not a valid ZIP file");
    const count = view.getUint16(end + 10, true);
    let at = view.getUint32(end + 16, true);
    if (at === 0xffffffff || count === 0xffff) throw new Error("this ZIP is too large");
    const files = new Map();
    for (let i = 0; i < count; i++) {
      if (view.getUint32(at, true) !== 0x02014b50) throw new Error("this ZIP is damaged");
      const flags = view.getUint16(at + 8, true);
      const method = view.getUint16(at + 10, true);
      const size = view.getUint32(at + 20, true);
      const nameLength = view.getUint16(at + 28, true);
      const start = view.getUint32(at + 42, true);
      const name = new TextDecoder().decode(new Uint8Array(buffer, at + 46, nameLength));
      at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
      if (name.endsWith("/") || name.startsWith("__MACOSX/")) continue;
      if (flags & 1) throw new Error("this ZIP has a password");
      if (method !== 0 && method !== 8) throw new Error("this ZIP uses an unsupported compression");
      const from = start + 30 + view.getUint16(start + 26, true) + view.getUint16(start + 28, true);
      const data = new Blob([new Uint8Array(buffer, from, size)]);
      files.set(name, method === 0 ? data : await new Response(data.stream().pipeThrough(new DecompressionStream("deflate-raw"))).blob());
    }
    return files;
  }

  window.ISearchZip = { write, read };
})();
