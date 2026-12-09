import { ChatView } from "./chat/chat-view";
import "./styles.css";

export default function App() {
  return (
    <main class="mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-8 px-4 py-12 sm:py-16">
      <header class="flex flex-col gap-2">
        <h1 class="text-3xl font-semibold tracking-tight sm:text-4xl">Trails Chat</h1>
        <p class="text-muted-foreground">Solid 2 on the edge, Python behind a service binding.</p>
      </header>
      <ChatView />
    </main>
  );
}
