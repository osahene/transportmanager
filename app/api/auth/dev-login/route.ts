import { NextRequest } from "next/server";
import { json, signIn } from "@/app/lib/bff/server";

/** LOCAL TESTING ONLY - disabled unless NEXT_PUBLIC_DEV_LOGIN=true (and the backend allows it). */
export async function POST(req: NextRequest) {
  if (process.env.NEXT_PUBLIC_DEV_LOGIN !== "true") return json({ detail: "Not found." }, 404);
  const { email } = await req.json().catch(() => ({}));
  if (!email) return json({ detail: "Enter a staff e-mail." }, 400);
  return signIn(req, "/account/dev-login/", { email });
}
