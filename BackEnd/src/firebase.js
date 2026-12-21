import { getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { config } from "./config.js";

/**
 * Checks the sign-in tokens Firebase gives the browser after a Google popup.
 *
 * Firebase only does the popup. What it hands back is a signed ID token, and
 * verifying it here — signature, expiry, and that it was issued for THIS
 * Firebase project — is what makes "this person owns that Google account"
 * trustworthy. After that the traveller is signed in with Navora's own JWT,
 * exactly like an email login; Firebase plays no further part.
 *
 * Only the project ID is configured. Verification uses Google's published
 * public keys, so no private service-account key is required.
 */
const { projectId } = config.firebase;

export const firebaseEnabled = Boolean(projectId);

const firebaseApp = firebaseEnabled
  ? (getApps()[0] ?? initializeApp({ projectId }))
  : null;

const auth = firebaseApp ? getAuth(firebaseApp) : null;

/** Resolves to the decoded token, or throws if it is forged, expired or for another project. */
export const verifyFirebaseToken = (idToken) => auth.verifyIdToken(idToken);
