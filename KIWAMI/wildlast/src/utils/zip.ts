/** Minimal store-only ZIP writer (PNG data is already compressed). */
const table = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (d: Uint8Array) => {
  let c = 0xffffffff;
  for (const b of d) c = table[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

export function zip(files: { name: string; data: Uint8Array }[]): Blob {
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  const record = (size: number, fill: (v: DataView) => void) => {
    const buf = new Uint8Array(size);
    fill(new DataView(buf.buffer));
    return buf;
  };
  for (const f of files) {
    const name = new TextEncoder().encode(f.name);
    const sum = crc32(f.data);
    const local = record(30, (v) => {
      v.setUint32(0, 0x04034b50, true); v.setUint16(4, 20, true); v.setUint16(12, 33, true);
      v.setUint32(14, sum, true); v.setUint32(18, f.data.length, true); v.setUint32(22, f.data.length, true);
      v.setUint16(26, name.length, true);
    });
    central.push(record(46, (v) => {
      v.setUint32(0, 0x02014b50, true); v.setUint16(4, 20, true); v.setUint16(6, 20, true); v.setUint16(14, 33, true);
      v.setUint32(16, sum, true); v.setUint32(20, f.data.length, true); v.setUint32(24, f.data.length, true);
      v.setUint16(28, name.length, true); v.setUint32(42, offset, true);
    }), name);
    parts.push(local, name, f.data);
    offset += 30 + name.length + f.data.length;
  }
  const size = central.reduce((n, p) => n + p.length, 0);
  const end = record(22, (v) => {
    v.setUint32(0, 0x06054b50, true); v.setUint16(8, files.length, true); v.setUint16(10, files.length, true);
    v.setUint32(12, size, true); v.setUint32(16, offset, true);
  });
  return new Blob([...parts, ...central, end] as BlobPart[], { type: "application/zip" });
}
