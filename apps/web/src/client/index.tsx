/* @refresh reload */
import { render } from "@solidjs/web";
import { App } from "./app";
import "./styles.css";

const root = document.getElementById("root");

if (import.meta.env.DEV && !(root instanceof HTMLElement)) {
  throw new Error("Root element not found. Check index.html.");
}

render(() => <App />, root!);
