import { connection } from "next/server";
import LoginClient from "./LoginForm";

/*
 * Server component: reads the Google client ID at request time, so it only needs to be set as
 * GOOGLE_CLIENT_ID in the host's environment (no NEXT_PUBLIC_ variable, no rebuild to change it).
 * A Google OAuth client ID is not a secret - Google shows it to every visitor of the sign-in button.
 */
export default async function LoginPage() {
  await connection();
  const clientId = process.env.GOOGLE_CLIENT_ID || process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "";
  return <LoginClient clientId={clientId} />;
}
