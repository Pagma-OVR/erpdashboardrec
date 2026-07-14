import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";

import {
  executarSync,
  type FonteSync,
  type IdentificadorPrincipal,
  type ProgressoSync,
  type ResultadoSync,
} from "@/services/catalogo.service";

export type SyncJob = {
  id: string;
  nomeArquivo: string;
  status: "rodando" | "concluido" | "erro" | "cancelado";
  progresso: ProgressoSync;
  iniciadoEm: number;
  finalizadoEm?: number;
  resultado?: ResultadoSync;
  erro?: string;
};

type Ctx = {
  job: SyncJob | null;
  iniciar: (params: {
    userId: string;
    fonte: FonteSync;
    identificadorPrincipal: IdentificadorPrincipal;
    nomeArquivo: string;
  }) => void;
  cancelar: () => void;
  limpar: () => void;
};

const SyncJobContext = createContext<Ctx | null>(null);

export function SyncJobProvider({ children }: { children: ReactNode }) {
  const [job, setJob] = useState<SyncJob | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const qc = useQueryClient();

  const iniciar = useCallback<Ctx["iniciar"]>((p) => {
    if (job?.status === "rodando") {
      toast.error("Já existe uma importação em andamento");
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    const id = crypto.randomUUID();
    const inicial: SyncJob = {
      id,
      nomeArquivo: p.nomeArquivo,
      status: "rodando",
      iniciadoEm: Date.now(),
      progresso: {
        processados: 0, total: 0, novos: 0, atualizados: 0,
        inalterados: 0, ignorados: 0, erros: 0,
      },
    };
    setJob(inicial);

    void (async () => {
      try {
        const resultado = await executarSync({
          userId: p.userId,
          fonte: p.fonte,
          identificadorPrincipal: p.identificadorPrincipal,
          signal: controller.signal,
          onProgress: (progresso) =>
            setJob((prev) => (prev && prev.id === id ? { ...prev, progresso } : prev)),
        });
        setJob((prev) =>
          prev && prev.id === id
            ? { ...prev, status: "concluido", resultado, finalizadoEm: Date.now() }
            : prev,
        );
        toast.success(
          `Importação concluída: ${resultado.novos} novos · ${resultado.atualizados} atualizados`,
        );
        qc.invalidateQueries({ queryKey: ["catalogo"] });
      } catch (err) {
        const cancel = err instanceof DOMException && err.name === "AbortError";
        setJob((prev) =>
          prev && prev.id === id
            ? {
                ...prev,
                status: cancel ? "cancelado" : "erro",
                erro: cancel ? "Cancelado" : err instanceof Error ? err.message : "Erro desconhecido",
                finalizadoEm: Date.now(),
              }
            : prev,
        );
        if (!cancel) toast.error(err instanceof Error ? err.message : "Erro na importação");
      }
    })();
  }, [job, qc]);

  const cancelar = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const limpar = useCallback(() => {
    if (job?.status === "rodando") return;
    setJob(null);
  }, [job]);

  const value = useMemo(() => ({ job, iniciar, cancelar, limpar }), [job, iniciar, cancelar, limpar]);
  return <SyncJobContext.Provider value={value}>{children}</SyncJobContext.Provider>;
}

export function useSyncJob() {
  const ctx = useContext(SyncJobContext);
  if (!ctx) throw new Error("useSyncJob fora do SyncJobProvider");
  return ctx;
}
