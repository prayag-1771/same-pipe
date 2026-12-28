// A notification on the secretary's phone, also while the page is closed. It goes through the push service of the
// phone's own browser, which costs nothing and needs no account (web push: RFC 8291 for the letter, RFC 8292 for the
// stamp). Node's own crypto is enough, so a real building's parcel stays without packages.
import { createCipheriv, createECDH, createPrivateKey, hkdfSync, randomBytes, sign } from "node:crypto";

const CURVE = "prime256v1";
const text64 = (bytes) => Buffer.from(bytes).toString("base64url");
const bytes64 = (text) => Buffer.from(String(text), "base64url");
const TTL = 3600;
const WAIT_MS = 6000;
/** The push services of the browsers. A subscription may name no other address: our server would call it. */
const SERVICES = /(^|\.)(fcm\.googleapis\.com|google\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/;

/** The pair of keys a building's server signs its notifications with. The public one goes to the browser. */
export function newKeys() {
  const pair = createECDH(CURVE);
  pair.generateKeys();
  return { publicKey: text64(pair.getPublicKey()), privateKey: text64(pair.getPrivateKey()) };
}

/** Keep the parts of a browser's subscription that make sense, or null. */
export function checkedSubscription(raw) {
  try {
    const url = new URL(raw.endpoint);
    const { p256dh, auth } = raw.keys;
    const whole = bytes64(p256dh).length === 65 && bytes64(auth).length === 16;
    return url.protocol === "https:" && !url.port && SERVICES.test(url.hostname) && url.href.length < 1000 && whole ? { endpoint: url.href, keys: { p256dh, auth } } : null;
  } catch {
    return null;
  }
}

/** The words, locked so that only the browser that gave `keys` can read them. */
export function sealed(words, { p256dh, auth }, { salt = randomBytes(16), sender = newKeys() } = {}) {
  const theirs = bytes64(p256dh);
  const pair = createECDH(CURVE);
  pair.setPrivateKey(bytes64(sender.privateKey));
  const ours = pair.getPublicKey();
  const secret = hkdfSync("sha256", pair.computeSecret(theirs), bytes64(auth), Buffer.concat([Buffer.from("WebPush: info\0"), theirs, ours]), 32);
  const part = (name, length) => Buffer.from(hkdfSync("sha256", secret, salt, Buffer.from(`Content-Encoding: ${name}\0`), length));
  const lock = createCipheriv("aes-128-gcm", part("aes128gcm", 16), part("nonce", 12));
  const size = Buffer.alloc(5);
  size.writeUInt32BE(4096);
  size[4] = ours.length;
  return Buffer.concat([salt, size, ours, lock.update(Buffer.concat([Buffer.from(words), Buffer.from([2])])), lock.final(), lock.getAuthTag()]);
}

/** The stamp that says which server sends it: a token signed with its key, for this one push service. */
export function stamp(endpoint, { publicKey, privateKey }, { now = Date.now(), contact }) {
  const point = bytes64(publicKey);
  const key = createPrivateKey({ format: "jwk", key: { kty: "EC", crv: "P-256", x: text64(point.subarray(1, 33)), y: text64(point.subarray(33)), d: privateKey } });
  const token = [{ typ: "JWT", alg: "ES256" }, { aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: contact }].map((part) => text64(JSON.stringify(part))).join(".");
  return `vapid t=${token}.${text64(sign("sha256", Buffer.from(token), { key, dsaEncoding: "ieee-p1363" }))}, k=${publicKey}`;
}

/** Send one notification. Gives "sent", "gone" when that browser does not want any more, or "failed". */
export async function notify(subscription, message, keys, { contact, fetch = globalThis.fetch } = {}) {
  try {
    const { status } = await fetch(subscription.endpoint, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(WAIT_MS), body: sealed(JSON.stringify(message), subscription.keys),
      headers: { authorization: stamp(subscription.endpoint, keys, { contact }), "content-encoding": "aes128gcm", "content-type": "application/octet-stream", ttl: String(TTL), urgency: "high" },
    });
    return status < 300 ? "sent" : status === 404 || status === 410 ? "gone" : "failed";
  } catch {
    return "failed";
  }
}
