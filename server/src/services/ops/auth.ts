/**
 * @file Operator login: one shared password, exchanged for a signed token that
 * expires. Enough for a pilot demo, not for production.
 *
 * Connected to: used by `routes/opsRoutes` and `realtime/socket`.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { sha256 } from "../../utils/crypto.js";

const TOKEN_LIFETIME_MS = 12 * 60 * 60 * 1000;

export class OperatorAuth {
  constructor(
    private readonly password: string,
    private readonly secret: string,
    private readonly now: () => number = Date.now,
  ) {}

  /** A token if the password is right, otherwise undefined. */
  login(password: string): string | undefined {
    if (!safeEqual(sha256(password), sha256(this.password))) return undefined;
    const expires = String(this.now() + TOKEN_LIFETIME_MS);
    return `${expires}.${this.sign(expires)}`;
  }

  /** True for an unexpired token that this server signed. */
  verify(token: string | undefined): boolean {
    const [expires, signature] = (token ?? "").split(".");
    if (!expires || !signature) return false;
    return safeEqual(signature, this.sign(expires)) && Number(expires) > this.now();
  }

  private sign(value: string): string {
    return createHmac("sha256", this.secret).update(value).digest("base64url");
  }
}

/** Comparison that takes the same time wherever the strings differ. */
function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
