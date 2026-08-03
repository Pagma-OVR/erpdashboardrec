import { useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, Camera, CheckCircle2, Loader2, Trash2, Upload, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { analisarNotaFiscal } from "@/services/ocrService";
import {
  ACCEPTED_INPUT,
  listarFornecedores,
  normalizarFornecedor,
  sanitizeNumeroNota,
  uploadArquivo,
  validateFile,
  findDuplicateNotas,
} from "@/lib/notas";

export const Route = createFileRoute("/_authenticated/notas/lote")({
  head: () => ({
    meta: [
      { title: "Importar notas por foto — Recebimento Fiscal" },
      {
        name: "description",
        content:
          "Envie várias fotos ou PDFs de notas fiscais de devolução de uma só vez: a IA lê os dados e cadastra tudo em lote.",
      },
      { property: "og:title", content: "Importar notas por foto" },
      {
        property: "og:description",
        content: "Cadastro em massa de notas fiscais a partir de fotos, com leitura automática por IA.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LoteNotas,
});

type Estado = "pendente" | "lendo" | "pronto" | "salvando" | "salvo" | "erro" | "duplicada";

type Item = {
  id: string;
  file: File;
  preview: string | null;
  estado: Estado;
  erro?: string;
  fornecedor: string;
  numero: string;
  data: string;
  motivo: string;
  notaId?: string;
};

const CONCORRENCIA = 3;

function LoteNotas() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [itens, setItens] = useState<Item[]>([]);
  const [lendo, setLendo] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const { data: fornecedores = [] } = useQuery({
    queryKey: ["fornecedores"],
    queryFn: listarFornecedores,
    staleTime: 60_000,
  });

  const patch = (id: string, p: Partial<Item>) =>
    setItens((prev) => prev.map((i) => (i.id === id ? { ...i, ...p } : i)));

  const adicionar = (files: FileList | File[] | null) => {
    if (!files) return;
    const novos: Item[] = [];
    for (const f of Array.from(files)) {
      const err = validateFile(f);
      if (err) {
        toast.error(`${f.name}: ${err}`);
        continue;
      }
      novos.push({
        id: crypto.randomUUID(),
        file: f,
        preview: f.type.startsWith("image/") ? URL.createObjectURL(f) : null,
        estado: "pendente",
        fornecedor: "",
        numero: "",
        data: "",
        motivo: "",
      });
    }
    if (!novos.length) return;
    setItens((prev) => [...prev, ...novos]);
    void lerTodos(novos);
  };

  const lerArquivo = async (item: Item) => {
    patch(item.id, { estado: "lendo", erro: undefined });
    try {
      const dados = await analisarNotaFiscal(item.file);
      const match = dados.fornecedor
        ? fornecedores.find((fn) => normalizarFornecedor(fn) === normalizarFornecedor(dados.fornecedor!))
        : undefined;
      patch(item.id, {
        estado: "pronto",
        fornecedor: match ?? dados.fornecedor ?? "",
        numero: dados.numero_nota ? sanitizeNumeroNota(dados.numero_nota) : "",
        data: dados.data_emissao ?? "",
        motivo: dados.motivo_devolucao ?? "Devolução automática",
      });
    } catch (e) {
      console.error(e);
      patch(item.id, {
        estado: "pronto",
        motivo: "Devolução automática",
        erro: "Não foi possível ler automaticamente. Preencha manualmente.",
      });
    }
  };

  const lerTodos = async (lista: Item[]) => {
    setLendo(true);
    const fila = [...lista];
    const workers = Array.from({ length: Math.min(CONCORRENCIA, fila.length) }, async () => {
      while (fila.length) {
        const next = fila.shift();
        if (next) await lerArquivo(next);
      }
    });
    await Promise.all(workers);
    setLendo(false);
  };

  const remover = (id: string) => setItens((prev) => prev.filter((i) => i.id !== id));

  const salvarTodos = async () => {
    const alvo = itens.filter((i) => i.estado !== "salvo");
    if (!alvo.length) return;

    const faltando = alvo.filter((i) => !i.fornecedor.trim() || !i.data || !i.motivo.trim());
    if (faltando.length) {
      toast.error(`${faltando.length} nota(s) sem fornecedor, data ou motivo. Complete antes de salvar.`);
      return;
    }

    setSalvando(true);
    const { data: userData } = await supabase.auth.getUser();
    const userId = userData.user?.id;
    if (!userId) {
      setSalvando(false);
      toast.error("Sessão expirada. Entre novamente.");
      return;
    }

    let ok = 0;
    let falhas = 0;
    let duplicadas = 0;

    for (const item of alvo) {
      patch(item.id, { estado: "salvando", erro: undefined });
      try {
        if (item.numero.trim()) {
          const dups = await findDuplicateNotas({
            userId,
            fornecedor: item.fornecedor,
            numeroNota: item.numero,
          });
          if (dups.length > 0) {
            duplicadas++;
            patch(item.id, { estado: "duplicada", erro: "Já existe nota com este fornecedor e número." });
            continue;
          }
        }

        const up = await uploadArquivo(userId, item.file);
        const canonical =
          fornecedores.find((f) => normalizarFornecedor(f) === normalizarFornecedor(item.fornecedor)) ??
          item.fornecedor.trim().replace(/\s+/g, " ");

        const { data, error } = await supabase
          .from("notas_fiscais")
          .insert({
            criado_por: userId,
            fornecedor: canonical,
            numero_nota: item.numero.trim() || null,
            data_emissao: item.data,
            motivo_devolucao: item.motivo.trim(),
            arquivo_url: up.path,
            nome_arquivo: up.nome,
          })
          .select("id")
          .single();
        if (error) throw error;
        ok++;
        patch(item.id, { estado: "salvo", notaId: data.id });
      } catch (e) {
        falhas++;
        console.error(e);
        patch(item.id, { estado: "erro", erro: (e as Error)?.message ?? "Falha ao salvar" });
      }
    }

    setSalvando(false);
    qc.invalidateQueries({ queryKey: ["notas"] });
    qc.invalidateQueries({ queryKey: ["fornecedores"] });
    if (ok) toast.success(`${ok} nota(s) cadastrada(s).`);
    if (duplicadas) toast.warning(`${duplicadas} ignorada(s) por duplicidade.`);
    if (falhas) toast.error(`${falhas} falharam. Verifique os itens marcados.`);
  };

  const total = itens.length;
  const salvos = itens.filter((i) => i.estado === "salvo").length;

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div>
        <Button asChild variant="ghost" size="sm" className="mb-2">
          <Link to="/notas">
            <ArrowLeft className="h-4 w-4 mr-1.5" />
            Voltar
          </Link>
        </Button>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Importar notas por foto</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Envie várias fotos ou PDFs de uma vez. A IA lê fornecedor, número, data e motivo — revise e salve tudo em lote.
        </p>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={(e) => {
          if (e.currentTarget === e.target) setDragOver(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          adicionar(e.dataTransfer.files);
        }}
        className={`rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
          dragOver ? "border-primary bg-primary/5" : "border-border bg-card"
        }`}
      >
        <Upload className="h-8 w-8 mx-auto text-muted-foreground mb-3" />
        <p className="text-sm font-medium">Arraste as fotos das notas aqui</p>
        <p className="text-xs text-muted-foreground mt-1">PDF ou imagens · até 20 MB por arquivo</p>
        <div className="flex flex-wrap justify-center gap-2 mt-4">
          <Button type="button" variant="outline" size="sm" onClick={() => inputRef.current?.click()}>
            <Upload className="h-4 w-4 mr-1.5" /> Selecionar arquivos
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => cameraRef.current?.click()}>
            <Camera className="h-4 w-4 mr-1.5" /> Tirar foto
          </Button>
        </div>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ACCEPTED_INPUT}
          className="hidden"
          onChange={(e) => {
            adicionar(e.target.files);
            e.target.value = "";
          }}
        />
        <input
          ref={cameraRef}
          type="file"
          multiple
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            adicionar(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {total > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">
              {total} arquivo(s) · {salvos} salvo(s)
              {lendo && (
                <span className="ml-2 inline-flex items-center gap-1 text-primary">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> lendo com IA…
                </span>
              )}
            </p>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setItens([])} disabled={salvando}>
                <Trash2 className="h-4 w-4 mr-1.5" /> Limpar
              </Button>
              <Button size="sm" onClick={salvarTodos} disabled={salvando || lendo || salvos === total}>
                {salvando ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <CheckCircle2 className="h-4 w-4 mr-1.5" />}
                Salvar todas
              </Button>
            </div>
          </div>

          <ul className="space-y-3">
            {itens.map((item) => (
              <li key={item.id} className="rounded-xl border bg-card p-3 sm:p-4 shadow-sm">
                <div className="flex gap-3">
                  <div className="h-20 w-16 shrink-0 rounded-md border bg-muted overflow-hidden flex items-center justify-center">
                    {item.preview ? (
                      <img
                        src={item.preview}
                        alt={`Pré-visualização da nota fiscal ${item.numero || item.file.name}`}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="text-[10px] text-muted-foreground px-1 text-center">PDF</span>
                    )}
                  </div>

                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs text-muted-foreground truncate">{item.file.name}</p>
                      <div className="flex items-center gap-2">
                        <EstadoBadge estado={item.estado} />
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          aria-label={`Remover ${item.file.name} da lista`}
                          onClick={() => remover(item.id)}
                          disabled={salvando}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>

                    {item.estado === "lendo" ? (
                      <p className="text-sm text-muted-foreground flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin" /> Lendo dados da nota…
                      </p>
                    ) : (
                      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                        <div>
                          <Label className="text-xs">Fornecedor</Label>
                          <Input
                            value={item.fornecedor}
                            list="fornecedores-lote"
                            onChange={(e) => patch(item.id, { fornecedor: e.target.value })}
                            disabled={item.estado === "salvo"}
                          />
                        </div>
                        <div>
                          <Label className="text-xs">Número</Label>
                          <Input
                            value={item.numero}
                            onChange={(e) => patch(item.id, { numero: sanitizeNumeroNota(e.target.value) })}
                            disabled={item.estado === "salvo"}
                          />
                        </div>
                        <div>
                          <Label className="text-xs">Emissão</Label>
                          <Input
                            type="date"
                            value={item.data}
                            onChange={(e) => patch(item.id, { data: e.target.value })}
                            disabled={item.estado === "salvo"}
                          />
                        </div>
                        <div>
                          <Label className="text-xs">Motivo</Label>
                          <Input
                            value={item.motivo}
                            onChange={(e) => patch(item.id, { motivo: e.target.value })}
                            disabled={item.estado === "salvo"}
                          />
                        </div>
                      </div>
                    )}

                    {item.erro && <p className="text-xs text-destructive">{item.erro}</p>}
                    {item.notaId && (
                      <Button
                        variant="link"
                        size="sm"
                        className="h-auto p-0 text-xs"
                        onClick={() => navigate({ to: "/notas/$id", params: { id: item.notaId! } })}
                      >
                        Ver nota cadastrada
                      </Button>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>

          <datalist id="fornecedores-lote">
            {fornecedores.map((f) => (
              <option key={f} value={f} />
            ))}
          </datalist>
        </div>
      )}
    </div>
  );
}

function EstadoBadge({ estado }: { estado: Estado }) {
  const map: Record<Estado, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
    pendente: { label: "Na fila", variant: "outline" },
    lendo: { label: "Lendo", variant: "secondary" },
    pronto: { label: "Revisar", variant: "secondary" },
    salvando: { label: "Salvando", variant: "secondary" },
    salvo: { label: "Salva", variant: "default" },
    erro: { label: "Erro", variant: "destructive" },
    duplicada: { label: "Duplicada", variant: "destructive" },
  };
  const cfg = map[estado];
  return (
    <Badge variant={cfg.variant} className="text-[10px]">
      {cfg.label}
    </Badge>
  );
}
