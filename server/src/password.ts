import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

// Node 기본값(N=2^14)보다 무겁게. 한 번에 32MB를 쓴다
const COST = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };

const derive = (password: string, salt: Buffer) =>
  new Promise<Buffer>((resolve, reject) => scrypt(password, salt, 32, COST, (e, key) => (e ? reject(e) : resolve(key))));

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${(await derive(password, salt)).toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [salt, key] = stored.split(":");
  return timingSafeEqual(await derive(password, Buffer.from(salt!, "hex")), Buffer.from(key!, "hex"));
}
