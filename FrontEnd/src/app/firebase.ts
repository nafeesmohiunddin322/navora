import { initializeApp } from "firebase/app";
import {
  getAuth, GoogleAuthProvider, FacebookAuthProvider, signInWithPopup, signOut, type Auth,
} from "firebase/auth";

/**
 * Google and Facebook sign-in, with Firebase doing only the popup.
 *
 * Firebase proves "this person owns that Google/Facebook account" and hands
 * back a signed ID token. The token goes straight to our backend, which
 * verifies it and signs the traveller in with Navora's own JWT — the same
 * session an email login creates. Firebase's own session is signed out
 * immediately, so there is only ever one session to reason about.
 *
 * The firebaseConfig values are public by design (every Firebase web app ships
 * them to the browser); security comes from the backend's verification.
 */
const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export type SocialProvider = "google" | "facebook";
const LABEL: Record<SocialProvider, string> = { google: "Google", facebook: "Facebook" };

export const socialSignInEnabled = Boolean(config.apiKey && config.authDomain && config.projectId && config.appId);

// Initialised on first use, so pages that never sign anyone in never start Firebase.
let auth: Auth | null = null;
const firebaseAuth = () => (auth ??= getAuth(initializeApp(config)));

function providerFor(which: SocialProvider) {
  if (which === "google") {
    const p = new GoogleAuthProvider();
    // Always show the account picker, so someone with several Google accounts
    // — or on a shared computer — chooses deliberately instead of being
    // signed in as whoever used the browser last.
    p.setCustomParameters({ prompt: "select_account" });
    return p;
  }
  const p = new FacebookAuthProvider();
  // Navora identifies travellers by email; without this scope Facebook
  // doesn't share it.
  p.addScope("email");
  return p;
}

/** The traveller closed the popup — not an error worth showing. */
export class SignInCancelled extends Error {}

/**
 * Opens the provider's popup and resolves to a Firebase ID token.
 * Must be called straight from a click handler: browsers only allow a popup
 * that follows directly from a user's click.
 */
export async function getSocialIdToken(which: SocialProvider): Promise<string> {
  const a = firebaseAuth();
  try {
    const result = await signInWithPopup(a, providerFor(which));
    return await result.user.getIdToken();
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") throw new SignInCancelled();
    throw err;
  } finally {
    signOut(a).catch(() => {});
  }
}

/** Firebase's error codes, in words a traveller can act on. */
export function socialErrorMessage(err: unknown, which: SocialProvider): string {
  const name = LABEL[which];
  switch ((err as { code?: string })?.code) {
    case "auth/popup-blocked":
      return `Your browser blocked the ${name} window. Allow pop-ups for this site and try again.`;
    case "auth/network-request-failed":
      return `Couldn't reach ${name}. Check your connection and try again.`;
    case "auth/account-exists-with-different-credential":
      // Firebase's own "one account per email" rule: this address was already
      // used with the other provider.
      return `This email is already used with a different sign-in method. Try ${which === "google" ? "Facebook" : "Google"} or your email and password.`;
    case "auth/unauthorized-domain":
      return `${name} sign-in isn't allowed on this address yet. Add it under Firebase → Authentication → Settings → Authorized domains.`;
    case "auth/operation-not-allowed":
      return `${name} sign-in is turned off in Firebase. Enable it under Authentication → Sign-in method.`;
    default:
      return `${name} sign-in didn't work. Please try again.`;
  }
}
