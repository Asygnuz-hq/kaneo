import { Hono } from "hono";
import { getCookie } from "hono/cookie";
import { HTTPException } from "hono/http-exception";
import { z } from "../openapi";
import { readClientIp } from "../utils/client-ip";
import { verifyTurnstile } from "../utils/verify-turnstile";
import acceptClientInvite from "./controllers/accept-invite";
import getClientAccountById from "./controllers/get-me";
import loginClient from "./controllers/login";
import logoutClient from "./controllers/logout";
import {
  CLIENT_SESSION_COOKIE_NAME,
  clearClientSessionCookie,
  setClientSessionCookie,
} from "./cookie";
import { createClientSession } from "./create-session";
import { type ClientAuthVariables, clientAuthMiddleware } from "./middleware";
import { rateLimitClientLogin } from "./rate-limit";

// ASYGNUZ: Service Desk client portal auth. Deliberately NOT built on the
// apiRouter()/createRoute() OpenAPI pattern the rest of the API uses --
// that pattern requires BaseVariables (userId/user/session, better-auth's
// shape), and a portal client is a different kind of caller entirely, with
// its own session mechanism (see client-auth/middleware.ts). Kept as a
// plain Hono router with manual zod validation instead of stretching
// BaseVariables to cover both.

const loginBody = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  turnstileToken: z.string().optional(),
});

const acceptInviteBody = z.object({
  token: z.string().min(1),
  password: z.string().min(8, "La contraseña debe tener al menos 8 caracteres"),
  name: z.string().trim().min(1).max(120).optional(),
});

function requestMeta(c: {
  req: { header: (name: string) => string | undefined; raw: Request };
}) {
  return {
    // Resolved by clientIpMiddleware (trusted proxies only), never the raw header.
    ipAddress: readClientIp(c.req.raw.headers),
    userAgent: c.req.header("user-agent") ?? null,
  };
}

async function parseJsonBody<T extends z.ZodType>(
  c: { req: { json: () => Promise<unknown> } },
  schema: T,
): Promise<z.infer<T>> {
  const raw = await c.req.json().catch(() => null);
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new HTTPException(400, {
      message: issue ? issue.message : "Solicitud inválida",
    });
  }
  return parsed.data;
}

const clientAuth = new Hono<ClientAuthVariables>();

clientAuth.post("/login", rateLimitClientLogin, async (c) => {
  const { email, password, turnstileToken } = await parseJsonBody(c, loginBody);
  // ASYGNUZ: mismo helper que usa el sign-in interno (auth.ts) -- se
  // vuelve un no-op si TURNSTILE_SECRET_KEY no está configurado, así que
  // esto no rompe nada mientras no se active la key.
  const captcha = await verifyTurnstile(turnstileToken);
  if (!captcha.ok) {
    throw new HTTPException(403, { message: captcha.reason });
  }
  const account = await loginClient(email, password);
  const token = await createClientSession(account.id, requestMeta(c));
  setClientSessionCookie(c, token);
  return c.json({ id: account.id, email: account.email, name: account.name });
});

clientAuth.post("/accept-invite", async (c) => {
  const { token, password, name } = await parseJsonBody(c, acceptInviteBody);
  const account = await acceptClientInvite(token, password, name);
  const sessionToken = await createClientSession(account.id, requestMeta(c));
  setClientSessionCookie(c, sessionToken);
  return c.json({ id: account.id, email: account.email, name: account.name });
});

clientAuth.post("/logout", async (c) => {
  const token = getCookie(c, CLIENT_SESSION_COOKIE_NAME);
  if (token) {
    await logoutClient(token);
  }
  clearClientSessionCookie(c);
  return c.json({ ok: true });
});

clientAuth.get("/me", clientAuthMiddleware, async (c) => {
  const account = await getClientAccountById(c.get("clientAccountId"));
  if (!account) {
    throw new HTTPException(401, { message: "Not signed in" });
  }
  return c.json(account);
});

export default clientAuth;
