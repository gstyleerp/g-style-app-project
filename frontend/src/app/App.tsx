import { HelloCard } from "../features/system/HelloCard";

export function App() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-6 p-6 text-center">
      <h1 className="text-3xl font-bold text-indigo-600">Hello World</h1>
      <HelloCard />
    </main>
  );
}
