const MESSAGES: Record<string, string> = {
  "invalid-state": "That GitHub sign-in link expired or didn't match this browser. Please try again.",
  "access-denied": "GitHub sign-in was cancelled before it finished.",
  "exchange-failed": "GitHub sign-in could not be completed. Please try again.",
  "no-verified-email": "Manabi needs a primary verified email on your GitHub account to sign you in.",
  "email-exists": "This email already has a Manabi account. Sign in with your existing method, then connect GitHub under Goal.",
  "link-failed": "Use a GitHub account with the same email as your Manabi account. It must not already be connected to another account.",
  "session-changed": "Your Manabi session changed. Sign in again before connecting GitHub.",
};

export function oauthErrorMessage(code: string | null): string {
  return code && Object.hasOwn(MESSAGES, code) ? MESSAGES[code] : "GitHub sign-in failed. Please try again.";
}
