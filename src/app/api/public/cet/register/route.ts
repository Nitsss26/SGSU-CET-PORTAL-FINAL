import { handler, json, parseBody } from "@/lib/api";
import { clientIp, throttle } from "@/lib/auth";
import { registrationSchema } from "@/lib/validation/cet";
import { createRegistration } from "@/services/cet.service";

export const POST = handler(async (req) => {
  await throttle(`cet-register:${await clientIp()}`, 20, 15 * 60);
  return json(await createRegistration(await parseBody(req, registrationSchema)), 201);
});
