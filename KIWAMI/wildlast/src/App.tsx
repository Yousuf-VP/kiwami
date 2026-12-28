import Play from "./components/Play";
// Full-game publish refresh: preserve transparent WILDLAST menu backdrop.

export default function App() {
  return (
    <main className="flex h-dvh w-full flex-col overflow-hidden bg-transparent">
      <Play />
    </main>
  );
}
