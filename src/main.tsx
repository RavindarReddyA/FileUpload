import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { getToken, initAuth, signIn, signOut } from "./auth";
import { clientId, folder } from "./config";
import { DemoDrive } from "./drive/demoDrive";
import { GraphDrive } from "./drive/graphDrive";
import "./styles.css";

const root = createRoot(document.getElementById("root")!);

const signInPage = (notice?: ReactNode) => (
  <main className="sign-in">
    <h1>FileUpload</h1>
    <p>Upload files to your OneDrive.</p>
    {notice}
    <button className="primary" onClick={() => void signIn().catch(showError)}>
      Sign in with Microsoft
    </button>
  </main>
);

function showError(error: unknown) {
  const text = error instanceof Error ? error.message : String(error);
  root.render(signInPage(<p className="error" role="alert">Sign-in failed: {text}</p>));
}

async function start() {
  if (!clientId) {
    root.render(<App drive={new DemoDrive()} location="this browser tab" demo />);
    return;
  }
  const account = await initAuth();
  if (!account) {
    root.render(signInPage());
    return;
  }
  root.render(
    <App
      drive={new GraphDrive({ getToken, folder })}
      location={folder ? `OneDrive/${folder}` : "your OneDrive app folder"}
      demo={false}
      userName={account.username}
      onSignOut={() => void signOut()}
    />,
  );
}

start().catch(showError);
