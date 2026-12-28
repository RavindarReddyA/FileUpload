import {
  CacheLookupPolicy,
  InteractionRequiredAuthError,
  PublicClientApplication,
  type AccountInfo,
} from "@azure/msal-browser";
import { clientId, scopes, tenant } from "./config";

let app: PublicClientApplication | undefined;

function client(): PublicClientApplication {
  if (!app) throw new Error("Sign-in has not been initialised.");
  return app;
}

/** Finishes any sign-in in progress and returns the signed-in account. */
export async function initAuth(): Promise<AccountInfo | null> {
  const home = window.location.origin + import.meta.env.BASE_URL;
  const instance = new PublicClientApplication({
    auth: {
      clientId,
      authority: `https://login.microsoftonline.com/${tenant}`,
      redirectUri: home,
      postLogoutRedirectUri: home,
    },
    // Forgotten when the tab closes.
    cache: { cacheLocation: "sessionStorage" },
  });
  await instance.initialize();
  app = instance;
  const result = await instance.handleRedirectPromise();
  const account = result?.account ?? instance.getAllAccounts()[0] ?? null;
  instance.setActiveAccount(account);
  return account;
}

export const signIn = () => client().loginRedirect({ scopes, prompt: "select_account" });

export const signOut = () =>
  client().logoutRedirect({ account: client().getActiveAccount() });

export async function getToken(): Promise<string> {
  try {
    const result = await client().acquireTokenSilent({
      scopes,
      account: client().getActiveAccount() ?? undefined,
      // Skip MSAL's hidden-iframe fallback, which needs an extra bridge page.
      cacheLookupPolicy: CacheLookupPolicy.AccessTokenAndRefreshToken,
    });
    return result.accessToken;
  } catch (error) {
    // Redirecting here would abort uploads in progress, so let the user choose.
    if (error instanceof InteractionRequiredAuthError) {
      throw new Error("Your session has expired. Sign out, then sign in again.");
    }
    throw error;
  }
}
