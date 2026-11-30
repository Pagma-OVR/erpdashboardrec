import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Sun, Moon, Monitor } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type VisualMode = "light" | "dark" | "dock";
const VisualContext = createContext<{ mode: VisualMode; setMode: (mode: VisualMode) => void }>({ mode: "light", setMode: () => {} });

export function VisualTheme({ children }: { children: ReactNode }) {
  const [mode, update] = useState<VisualMode>("light");
  useEffect(() => {
    try {
      const stored = localStorage.getItem("mambodock-visual");
      if (stored === "light" || stored === "dark" || stored === "dock") update(stored);
    } catch { /* Storage can be unavailable on managed devices. */ }
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", mode !== "light");
    document.documentElement.classList.toggle("dock-mode", mode === "dock");
    document.documentElement.style.colorScheme = mode === "light" ? "light" : "dark";
  }, [mode]);
  const setMode = (next: VisualMode) => {
    update(next);
    try { localStorage.setItem("mambodock-visual", next); } catch { /* Keep the session choice. */ }
  };
  return <VisualContext.Provider value={{ mode, setMode }}>{children}</VisualContext.Provider>;
}

export function VisualModeControl() {
  const { mode, setMode } = useContext(VisualContext);
  return (
    <div className="flex shrink-0 items-center rounded-md border bg-muted/50 p-1" role="group" aria-label="Modo de visualização">
      {([{ id: "light", label: "Modo claro", Icon: Sun }, { id: "dark", label: "Modo escuro", Icon: Moon }, { id: "dock", label: "Modo doca · alto contraste", Icon: Monitor }] as const).map(({ id, label, Icon }) => (
        <Button key={id} variant="ghost" size="icon" title={label} aria-label={label} aria-pressed={mode === id} onClick={() => setMode(id)} className={cn("h-8 w-9", mode === id && "bg-card text-primary shadow-panel")}><Icon /></Button>
      ))}
    </div>
  );
}
