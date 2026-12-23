import { Database } from "bun:sqlite";
import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { z } from "zod";

type Deliver = (address: string, code: string) => Promise<void>;
const minute = 60_000;
const email = z.email().max(254);
export function recipient(value: unknown) {
  if (typeof value !== "string" || value.length > 260 || /[\r\n]/.test(value)) return;
  const address = value.trim().toLowerCase();
  if (!email.safeParse(address).success) return;
  const [user, domain] = address.split("@");
  if (domain === "mail.ustc.edu.cn" && user && user.length <= 64 && !user.includes("+"))
    return address;
}

export function registration(db: Database, send: Deliver, clock = Date.now) {
  db.run(
    "CREATE TABLE IF NOT EXISTS registered (digest TEXT PRIMARY KEY, account TEXT UNIQUE NOT NULL)",
  );
  db.run("CREATE TABLE IF NOT EXISTS local_secret (id INTEGER PRIMARY KEY, seed BLOB NOT NULL)");
  db.run("INSERT OR IGNORE INTO local_secret VALUES(1,?)", [randomBytes(32)]);
  const { seed } = db
    .query<{ seed: Uint8Array }, []>("SELECT seed FROM local_secret WHERE id=1")
    .get()!;
  const tag = (s: string) => createHmac("sha256", seed).update(s).digest();
  const pending = new Map<string, { hash: Buffer; expires: number; remaining: number }>();
  const buckets = new Map<string, { end: number; used: number }>();
  function allow(key: string, max: number, window: number, now: number) {
    let row = buckets.get(key);
    if (!row || now >= row.end) {
      if (buckets.size >= 4096) return false;
      row = { end: now + window, used: 0 };
      buckets.set(key, row);
    }
    return ++row.used <= max;
  }
  function request(raw: unknown, ip: string) {
    const now = clock();
    for (const [k, b] of buckets) if (b.end <= now) buckets.delete(k);
    for (const [k, b] of pending) if (b.expires <= now) pending.delete(k);
    if (!allow("request/" + ip, 12, 10 * minute, now)) return;
    const address = recipient(raw);
    if (!address) return;
    const id = tag(address).toString("hex");
    if (
      !allow("resend/" + id, 1, minute, now) ||
      !allow("mail/" + id, 5, 60 * minute, now) ||
      !allow("total/hour", 30, 60 * minute, now) ||
      !allow("total/day", 100, 1440 * minute, now)
    )
      return;
    const code = String(randomInt(1_000_000)).padStart(6, "0");
    const record = { hash: tag(id + ":" + code), expires: now + 5 * minute, remaining: 5 };
    pending.set(id, record);
    setImmediate(() => {
      void send(address, code).catch(() => {
        if (pending.get(id) === record) pending.delete(id);
        console.warn("Trial email delivery failed");
      });
    });
  }
  function verify(raw: unknown, code: unknown, ip: string) {
    const now = clock();
    if (!allow("verify/" + ip, 30, 5 * minute, now)) return;
    const address = recipient(raw);
    if (!address || typeof code !== "string" || !/^\d{6}$/.test(code)) return;
    const id = tag(address).toString("hex"),
      record = pending.get(id);
    const matches = timingSafeEqual(tag(id + ":" + code), record?.hash ?? Buffer.alloc(32));
    if (!record || record.expires <= now) return;
    if (--record.remaining <= 0 || matches) pending.delete(id);
    if (!matches) return;
    db.run("INSERT OR IGNORE INTO registered VALUES (?,?)", [
      id,
      "mail-" + randomBytes(16).toString("hex"),
    ]);
    fillSeats.run();
    return db
      .query<{ account: string }, [string]>("SELECT account FROM registered WHERE digest=?")
      .get(id)!.account;
  }
  // The registration ledger is append-only. A repeated sign-in never inserts
  // another row. Record the first five seats once, including pre-existing users.
  db.run("CREATE TABLE IF NOT EXISTS early_accounts (account TEXT PRIMARY KEY)");
  const fillSeats = db.query(`INSERT OR IGNORE INTO early_accounts(account)
    SELECT account FROM registered WHERE account NOT IN (SELECT account FROM early_accounts)
    ORDER BY rowid LIMIT (SELECT max(0,5-count(*)) FROM early_accounts)`);
  fillSeats.run();
  const hasSeat = db.query("SELECT 1 FROM early_accounts WHERE account=?");
  return { request, verify, unlimited: (account: string) => !!hasSeat.get(account) };
}
