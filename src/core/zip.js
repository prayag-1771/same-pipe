// Puts files into one .zip, without compressing them, so that a visitor's browser can hand over a whole
// website and no server has to make it.
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  return c >>> 0;
});

export function crc32(bytes) {
  let c = 0xffffffff;
  for (const byte of bytes) {
    c = TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

/** `files` is [{name, bytes}], with "/" between folders. Gives the parts of the .zip, in order. */
export function zip(files, when = new Date()) {
  const text = new TextEncoder();
  const time = (when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1);
  const date = ((when.getFullYear() - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate();
  const parts = [];
  const list = [];
  let at = 0;
  const record = (length, name, fields) => {
    const bytes = new Uint8Array(length + name.length);
    const view = new DataView(bytes.buffer);
    fields.forEach(([place, size, value]) => (size === 4 ? view.setUint32(place, value, true) : view.setUint16(place, value, true)));
    bytes.set(name, length);
    return bytes;
  };
  for (const { name, bytes } of files) {
    const path = text.encode(name);
    const shared = (from) => [[from, 2, 20], [from + 2, 2, 0x0800], [from + 4, 2, 0], [from + 6, 2, time], [from + 8, 2, date], [from + 10, 4, crc32(bytes)], [from + 14, 4, bytes.length], [from + 18, 4, bytes.length], [from + 22, 2, path.length]];
    const head = record(30, path, [[0, 4, 0x04034b50], ...shared(4)]);
    list.push(record(46, path, [[0, 4, 0x02014b50], [4, 2, 20], ...shared(6), [42, 4, at]]));
    parts.push(head, bytes);
    at += head.length + bytes.length;
  }
  const size = list.reduce((sum, entry) => sum + entry.length, 0);
  const end = record(22, new Uint8Array(), [[0, 4, 0x06054b50], [8, 2, files.length], [10, 2, files.length], [12, 4, size], [16, 4, at]]);
  return [...parts, ...list, end];
}
