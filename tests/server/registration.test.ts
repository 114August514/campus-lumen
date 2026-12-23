import { Database } from "bun:sqlite";
import { expect, test } from "bun:test";
import { registration } from "../../src/server/registration";
const email = "example@mail.ustc.edu.cn";
const settle = () => new Promise((r) => setTimeout(r, 5));
function harness() {
  const db = new Database(":memory:");
  let now = Date.now();
  const inbox: string[] = [];
  const deliver = async (target: string, code: string) => {
    if (target === email) inbox.push(code);
    else inbox.push("other");
  };
  const svc = registration(db, deliver, () => now);
  return { db, inbox, svc, advance: (ms: number) => (now += ms), deliver };
}
test("unapproved recipients excluded including wrong suffix and aliases", async () => {
  const { svc, inbox } = harness();
  for (const x of [
    "a@ustc.edu.cn",
    "a@mail.ustc.edu.cn.example.com",
    "a@x.mail.ustc.edu.cn",
    "a@notmail.ustc.edu.cn",
    "a+b@mail.ustc.edu.cn",
    "x\r\ny@mail.ustc.edu.cn",
    "x@other.cn",
    null,
    {},
    email + ",x@other.cn",
  ])
    svc.request(x, "x");
  await settle();
  expect(inbox).toHaveLength(0);
});
test("registration only after success, no replay, stable identity on restart", async () => {
  const { svc, db, inbox, deliver } = harness();
  svc.request(email.toUpperCase(), "x");
  svc.request(email, "x");
  await settle();
  expect(inbox).toHaveLength(1);
  expect(db.query("select account from registered").all()).toHaveLength(0);
  expect(svc.verify("another@mail.ustc.edu.cn", inbox[0], "x")).toBeUndefined();
  const id = svc.verify(email, inbox[0], "x");
  expect(id).toMatch(/^mail-[a-f0-9]{32}$/);
  expect(svc.verify(email, inbox[0], "x")).toBeUndefined();
  const other = registration(db, deliver);
  other.request(email, "y");
  await settle();
  expect(other.verify(email, inbox[1], "z")).toBe(id);
  expect(db.query("select account from registered").all()).toHaveLength(1);
});
test("expiry, retry ceiling, resend invalidation", async () => {
  const { svc, advance, inbox } = harness();
  svc.request(email, "x");
  await settle();
  for (let i = 0; i < 5; i++) svc.verify(email, inbox[0] === "000000" ? "111111" : "000000", "x");
  expect(svc.verify(email, inbox[0], "x")).toBeUndefined();
  advance(61000);
  svc.request(email, "x");
  await settle();
  advance(300000);
  expect(svc.verify(email, inbox[1], "x")).toBeUndefined();
  svc.request(email, "x");
  await settle();
  advance(61000);
  svc.request(email, "x");
  await settle();
  if (inbox[2] !== inbox[3]) expect(svc.verify(email, inbox[2], "x")).toBeUndefined();
  expect(svc.verify(email, inbox[3], "x")).toBeTruthy();
});
test("requests per IP limited, mailbox limit holds across IPs", async () => {
  const { svc, inbox, advance } = harness();
  for (let i = 0; i < 15; i++) svc.request("user" + i + "@mail.ustc.edu.cn", "x");
  await settle();
  expect(inbox).toHaveLength(12);
  for (let i = 0; i < 8; i++) {
    advance(61000);
    svc.request(email, "p" + i);
  }
  await settle();
  expect(inbox).toHaveLength(17);
});

test("the first five verified registrations keep their seats across restart, not invitations or failed attempts", async () => {
  const db = new Database(":memory:");
  db.run("CREATE TABLE registered (digest TEXT PRIMARY KEY, account TEXT UNIQUE NOT NULL)");
  for (const id of ["z", "m", "a"]) db.run("INSERT INTO registered VALUES(?,?)", [id, id]);
  let code = "";
  const svc = registration(db, async (_, value) => {
    code = value;
  });
  expect(["z", "m", "a", "invited"].map(svc.unlimited)).toEqual([true, true, true, false]);
  svc.request("pending@mail.ustc.edu.cn", "x");
  await settle();
  const ids = [];
  for (const n of [4, 5, 6]) {
    const address = "fixture" + n + "@mail.ustc.edu.cn";
    svc.request(address, "x");
    await settle();
    const id = svc.verify(address, code, "x")!;
    expect(id).toBeTruthy();
    ids.push(id);
  }
  expect(ids.map(svc.unlimited)).toEqual([true, true, false]);
  const restart = registration(db, async () => {});
  expect(ids.map(restart.unlimited)).toEqual([true, true, false]);
  expect(db.query("select count(*) from early_accounts").values()[0]).toEqual([5]);
  db.close();
});
