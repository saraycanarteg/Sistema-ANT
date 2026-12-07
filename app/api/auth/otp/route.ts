import { conErrores, ipDe, ok } from "@/lib/contracts/http";
import { solicitarOtp, SolicitarOtpSchema } from "@/lib/identity/service";

export const POST = conErrores(async (req) => {
  const body = await req.json().catch(() => null);
  const input = SolicitarOtpSchema.parse(body);
  const resultado = await solicitarOtp(input, { ip: ipDe(req) });
  return ok(resultado);
});
