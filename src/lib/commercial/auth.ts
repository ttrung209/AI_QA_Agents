import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { audit, CommercialError, get, id, now, transaction, write } from "./db";

const derive = promisify(scrypt);
export const cookieName = "qa_commercial_session";
export const sessionSeconds = 60 * 60 * 12;
const emailPattern = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export interface Actor { id: string; email: string; role: "admin" | "customer" }
type User = Actor & { password: string };

const secret = () => randomBytes(32).toString("base64url");
export const digest = (value: string) => createHash("sha256").update(value).digest("hex");

function credentials(email: string, password: string) {
  if (email.length > 254 || !emailPattern.test(email) || password.length < 12 || password.length > 256) {
    throw new CommercialError(400, "Use a valid email address and a password with 12 to 256 characters.");
  }
}

async function hashPassword(password: string, salt = randomBytes(16).toString("hex")) {
  return `${salt}:${((await derive(password, salt, 64)) as Buffer).toString("hex")}`;
}
export async function bootstrapAdmin(email: string, password: string) {
  email = email.trim().toLowerCase();
  credentials(email, password);
  const hashed = await hashPassword(password);
  transaction(() => {
    if (get("SELECT id FROM users WHERE role='admin'")) return;
    write("INSERT INTO users VALUES (?,?,?,'admin')", id(), email, hashed);
  });
}

export function sessionToken(request: Request) {
  return (request.headers.get("cookie") || "").match(/(?:^|;\s*)qa_commercial_session=([A-Za-z0-9_-]{43})(?:;|$)/)?.[1];
}

export function actorFor(request: Request) {
  const token = sessionToken(request);
  if (!token) throw new CommercialError(401, "Sign in to the commercial workspace.");
  const actor = get<Actor>(`SELECT u.id,u.email,u.role FROM sessions s JOIN users u ON u.id=s.user_id
    WHERE s.hash=? AND s.expires>?`, digest(token), now());
  if (!actor) throw new CommercialError(401, "Your session has expired.");
  return actor;
}
export function requireAdmin(actor: Actor) {
  if (actor.role !== "admin") throw new CommercialError(403, "Administrator access is required.");
}

export function throttle(bucket: string, limit: number, interval: number) {
  transaction(() => {
    write("DELETE FROM auth_attempts WHERE expires<=?", now());
    const row = get<{ count: number }>("SELECT count FROM auth_attempts WHERE bucket=?", bucket);
    if (row && row.count >= limit) throw new CommercialError(429, "Too many attempts. Try again shortly.");
    write(`INSERT INTO auth_attempts VALUES (?,?,?) ON CONFLICT(bucket)
      DO UPDATE SET count=count+1`, bucket, 1, now() + interval);
  });
}

function newSession(userId: string) {
  const token = secret();
  write("DELETE FROM sessions WHERE expires<=?", now());
  write("INSERT INTO sessions VALUES (?,?,?)", digest(token), userId, now() + sessionSeconds * 1000);
  return token;
}

export async function login(email: string, password: string) {
  email = email.trim().toLowerCase();
  throttle("login", 40, 60_000);
  throttle("login:" + digest(email), 8, 60_000);
  if (email.length > 254 || password.length > 256) throw new CommercialError(401,"Invalid credentials.");
  const user = get<User>("SELECT * FROM users WHERE email=?", email);
  const expected = user?.password || "00000000000000000000000000000000:" + "0".repeat(128);
  const actual = await hashPassword(password, expected.split(":")[0]);
  if (!timingSafeEqual(Buffer.from(actual), Buffer.from(expected)) || !user) {
    throw new CommercialError(401, "Invalid credentials.");
  }
  return newSession(user.id);
}

export function makeInvite(projectId: string, email: string) {
  email = email.trim().toLowerCase();
  if (email.length > 254 || !emailPattern.test(email)) throw new CommercialError(400, "Use a valid email address.");
  const token = secret();
  write("INSERT INTO invitations VALUES (?,?,?,?)", digest(token), projectId, email, now() + 86_400_000);
  return token;
}

export async function acceptInvite(token: string, password: string, actor?: Actor) {
  throttle("invite", 30, 60_000);
  const hash = digest(token);
  const invitation = get<{ email: string; project_id: string }>(`SELECT i.email,i.project_id FROM invitations i
    JOIN projects p ON p.id=i.project_id JOIN customers c ON c.id=p.customer_id
    WHERE i.hash=? AND i.expires>? AND p.status!='archived' AND c.status!='inactive'`, hash, now());
  if (!invitation) throw new CommercialError(400, "This invitation has expired or was used.");
  const existing = get<User>("SELECT * FROM users WHERE email=?", invitation.email);
  if (existing && (existing.id !== actor?.id || actor.role !== "customer")) {
    throw new CommercialError(403, "Sign in with the invited customer account first.");
  }
  let userId = existing?.id;
  if (!userId) credentials(invitation.email, password);
  const hashed = userId ? "" : await hashPassword(password);
  const accountId = transaction(() => {
    if (!write("DELETE FROM invitations WHERE hash=? AND expires>?", hash, now()).changes) {
      throw new CommercialError(400, "This invitation has expired or was used.");
    }
    if (!userId) {
      userId = id();
      write("INSERT INTO users VALUES (?,?,?,'customer')", userId, invitation.email, hashed);
    }
    write("INSERT OR IGNORE INTO memberships VALUES (?,?)", invitation.project_id, userId);
    audit(userId, "invitation.accepted", invitation.project_id);
    return userId;
  });
  return newSession(accountId);
}
