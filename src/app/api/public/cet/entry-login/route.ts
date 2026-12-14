import { handler, json, parseBody } from "@/lib/api";
import { clearThrottle, clientIp, createSession, throttle } from "@/lib/auth";
import { examLoginSchema } from "@/lib/validation/cet";
import { verifyEntryLogin } from "@/services/cet.service";

/** "Verify & Continue": registered name + Login ID + password, checked against the booking on the server. */
export const POST = handler(async (req) => {
  const input = await parseBody(req, examLoginSchema);
  const key = `cet-entry:${input.loginId.toLowerCase()}:${await clientIp()}`;
  await throttle(key, 8, 15 * 60);
  const r = await verifyEntryLogin(input);
  await clearThrottle(key);
  await createSession(String(r.user._id), req.headers.get("user-agent") ?? "");
  return json({ status: r.status, examPath: r.examPath, redirect: r.redirect, mustChangePassword: r.mustChangePassword });
});
