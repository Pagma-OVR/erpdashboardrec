import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { Loader2, Upload, X, FileText, Image as ImageIcon, Sparkles, XCircle, AlertTriangle } from "lucide-react";

import { analisarNotaFiscal } from "@/services/ocrService";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import {
  ACCEPTED_INPUT,
  findDuplicateNotas,
  formatDate,
  listarFornecedores,
  normalizarFornecedor,
  NUMERO_NOTA_MAX,
  NUMERO_NOTA_REGEX,
  removerArquivo,
  sanitizeNumeroNota,
  uploadArquivo,
  validateFile,
  type Nota,
} from "@/lib/notas";

const schema = z.object({
  fornecedor: z.string().trim().min(1, "Informe o fornecedor").max(200),
  numero_nota: z
    .string()
    .trim()
    .max(NUMERO_NOTA_MAX)
    .refine((v) => !v || NUMERO_NOTA_REGEX.test(v), "Número da nota contém caracteres inválidos")
    .optional(),
  data_emissao: z.string().min(1, "Informe a data de emissão"),
  motivo_devolucao: z.string().trim().min(1, "Informe o motivo").max(500),
  observacoes: z.string().trim().max(2000).optional(),
});

type Props =
  | { mode: "create"; initial?: undefined; onSuccess: (id: string) => void }
  | { mode: "edit"; initial: Nota; onSuccess: (id: string) => void };

export function NotaForm(props: Props) {
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const dropRef = useRef<HTMLDivElement>(null);
  const [fornecedor, setFornecedor] = useState(props.initial?.fornecedor ?? "");
  const [numero, setNumero] = useState(props.initial?.numero_nota ?? "");
  const [dataEmissao, setDataEmissao] = useState(props.initial?.data_emissao ?? "");
  const [motivo, setMotivo] = useState(props.initial?.motivo_devolucao ?? "");
  const [obs, setObs] = useState(props.initial?.observacoes ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [removeExisting, setRemoveExisting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [aiFilled, setAiFilled] = useState<Set<string>>(new Set());
  const [duplicates, setDuplicates] = useState<Nota[] | null>(null);
  const analyzeCtrlRef = useRef<AbortController | null>(null);

  const { data: fornecedores = [] } = useQuery({
    queryKey: ["fornecedores"],
    queryFn: listarFornecedores,
    staleTime: 60_000,
  });

  const existingFileName = props.initial?.nome_arquivo;

  const markAi = (field: string) => {
    setAiFilled((prev) => {
      const n = new Set(prev);
      n.add(field);
      return n;
    });
  };
  const clearAi = (field: string) => {
    setAiFilled((prev) => {
      if (!prev.has(field)) return prev;
      const n = new Set(prev);
      n.delete(field);
      return n;
    });
  };

  const cancelAnalysis = () => {
    analyzeCtrlRef.current?.abort();
    analyzeCtrlRef.current = null;
    setAnalyzing(false);
  };

  const aplicarSugestao = (
    field: string,
    labelCampo: string,
    atual: string,
    novo: string,
    setValue: (v: string) => void,
  ): boolean => {
    const atualN = atual.trim();
    const novoN = novo.trim();
    if (!novoN) return false;
    if (atualN === novoN) {
      markAi(field);
      return false;
    }
    if (!atualN) {
      setValue(novo);
      markAi(field);
      return true;
    }
    if (aiFilled.has(field)) {
      setValue(novo);
      markAi(field);
      return true;
    }
    const ok = window.confirm(
      `Este campo (${labelCampo}) foi alterado manualmente.\n\nAtual: ${atual}\nNova leitura: ${novo}\n\nDeseja substituí-lo pelo valor encontrado na nova leitura?`,
    );
    if (ok) {
      setValue(novo);
      markAi(field);
      return true;
    }
    return false;
  };

  const analisarArquivo = async (f: File) => {
    analyzeCtrlRef.current?.abort();
    const ctrl = new AbortController();
    analyzeCtrlRef.current = ctrl;
    setAnalyzing(true);
    try {
      const dados = await analisarNotaFiscal(f, { signal: ctrl.signal });
      if (ctrl.signal.aborted) return;
      let atualizados = 0;

      if (dados.fornecedor) {
        const match = fornecedores.find(
          (fn) => normalizarFornecedor(fn) === normalizarFornecedor(dados.fornecedor!),
        );
        const proposto = match ?? dados.fornecedor;
        if (aplicarSugestao("fornecedor", "Fornecedor", fornecedor, proposto, setFornecedor)) {
          atualizados++;
        }
      }
      if (dados.numero_nota) {
        const limpo = sanitizeNumeroNota(dados.numero_nota);
        if (aplicarSugestao("numero", "Número da nota", numero, limpo, setNumero)) {
          atualizados++;
        }
      }
      if (dados.data_emissao) {
        if (aplicarSugestao("dataEmissao", "Data de emissão", dataEmissao, dados.data_emissao, setDataEmissao)) {
          atualizados++;
        }
      }
      if (dados.motivo_devolucao) {
        if (aplicarSugestao("motivo", "Motivo da devolução", motivo, dados.motivo_devolucao, setMotivo)) {
          atualizados++;
        }
      }

      const semDados = !dados.fornecedor && !dados.numero_nota && !dados.data_emissao;
      if (semDados) {
        toast.info(
          "Não foi possível identificar automaticamente os dados desta nota. Você pode preencher os campos manualmente.",
        );
      } else if (atualizados === 0) {
        toast.info("Nova leitura concluída. Nenhum campo precisou ser atualizado.");
      } else {
        toast.success(`${atualizados} campo(s) atualizado(s) pela IA. Revise antes de salvar.`);
      }
    } catch (err) {
      if ((err as Error)?.name === "AbortError") return;
      console.error(err);
      toast.info(
        "Não foi possível identificar automaticamente os dados desta nota. Você pode preencher os campos manualmente.",
      );
    } finally {
      if (analyzeCtrlRef.current === ctrl) analyzeCtrlRef.current = null;
      setAnalyzing(false);
    }
  };

  const reprocessarDocumento = () => {
    if (!file || analyzing) return;
    void analisarArquivo(file);
  };

  const pickFile = (f: File | null) => {
    if (!f) return;
    const err = validateFile(f);
    if (err) {
      toast.error(err);
      return;
    }
    setFile(f);
    setRemoveExisting(false);
    void analisarArquivo(f);
  };

  // Drag & drop na área de upload
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files?.[0];
    if (f) pickFile(f);
  };
  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (!dragOver) setDragOver(true);
  };
  const onDragLeave = (e: React.DragEvent) => {
    if (e.currentTarget === e.target) setDragOver(false);
  };

  // Colar imagem com Ctrl+V
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const it of items) {
        if (it.kind === "file") {
          const f = it.getAsFile();
          if (f) {
            e.preventDefault();
            pickFile(f);
            return;
          }
        }
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const doSave = async (force: boolean) => {
    const parsed = schema.safeParse({
      fornecedor,
      numero_nota: numero,
      data_emissao: dataEmissao,
      motivo_devolucao: motivo,
      observacoes: obs,
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Verifique os campos");
      return;
    }

    setSubmitting(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id;
      if (!userId) throw new Error("Sessão expirada. Entre novamente.");

      // Detecção de duplicidade antes de salvar
      if (!force && parsed.data.numero_nota) {
        const dups = await findDuplicateNotas({
          userId,
          fornecedor: parsed.data.fornecedor,
          numeroNota: parsed.data.numero_nota,
          empresa: props.mode === "edit" ? props.initial.empresa ?? null : null,
          excludeId: props.mode === "edit" ? props.initial.id : undefined,
        });
        if (dups.length > 0) {
          setDuplicates(dups);
          setSubmitting(false);
          return;
        }
      }

      let arquivo_url = props.initial?.arquivo_url ?? null;
      let nome_arquivo = props.initial?.nome_arquivo ?? null;

      if (file) {
        setUploading(true);
        const up = await uploadArquivo(userId, file);
        setUploading(false);
        if (props.mode === "edit" && props.initial.arquivo_url) {
          await removerArquivo(props.initial.arquivo_url);
        }
        arquivo_url = up.path;
        nome_arquivo = up.nome;
      } else if (removeExisting && props.mode === "edit" && props.initial.arquivo_url) {
        await removerArquivo(props.initial.arquivo_url);
        arquivo_url = null;
        nome_arquivo = null;
      }

      const canonical =
        fornecedores.find(
          (f) => normalizarFornecedor(f) === normalizarFornecedor(parsed.data.fornecedor),
        ) ?? parsed.data.fornecedor.trim().replace(/\s+/g, " ");

      const payload = {
        fornecedor: canonical,
        numero_nota: parsed.data.numero_nota?.trim() || null,
        data_emissao: parsed.data.data_emissao,
        motivo_devolucao: parsed.data.motivo_devolucao,
        observacoes: parsed.data.observacoes?.trim() || null,
        arquivo_url,
        nome_arquivo,
      };

      if (props.mode === "create") {
        const { data, error } = await supabase
          .from("notas_fiscais")
          .insert({ ...payload, criado_por: userId })
          .select("id")
          .single();
        if (error) throw error;
        toast.success("Nota cadastrada com sucesso");
        qc.invalidateQueries({ queryKey: ["notas"] });
        qc.invalidateQueries({ queryKey: ["fornecedores"] });
        props.onSuccess(data.id);
      } else {
        const { error } = await supabase
          .from("notas_fiscais")
          .update(payload)
          .eq("id", props.initial.id);
        if (error) throw error;
        toast.success("Nota atualizada");
        qc.invalidateQueries({ queryKey: ["notas"] });
        qc.invalidateQueries({ queryKey: ["fornecedores"] });
        props.onSuccess(props.initial.id);
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Erro ao salvar");
    } finally {
      setUploading(false);
      setSubmitting(false);
    }
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void doSave(false);
  };

  const aiClass = "border-primary/60 bg-primary/5 focus-visible:ring-primary/40";

  return (
    <form onSubmit={onSubmit} className="rounded-xl border bg-card p-5 sm:p-7 shadow-sm space-y-5">
      {aiFilled.size > 0 && (
        <div className="flex items-center gap-2 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-sm text-primary">
          <Sparkles className="h-4 w-4 shrink-0" />
          <span>Campos preenchidos automaticamente. Revise antes de salvar.</span>
        </div>
      )}
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="sm:col-span-2 space-y-2">
          <Label htmlFor="fornecedor" className="flex items-center gap-1.5">
            Fornecedor <span className="text-destructive">*</span>
            {aiFilled.has("fornecedor") && <Sparkles className="h-3.5 w-3.5 text-primary" aria-label="Preenchido pela IA" />}
          </Label>
          <Input
            id="fornecedor"
            list="fornecedores-list"
            value={fornecedor}
            onChange={(e) => { setFornecedor(e.target.value); clearAi("fornecedor"); }}
            onBlur={() => {
              const match = fornecedores.find(
                (f) => normalizarFornecedor(f) === normalizarFornecedor(fornecedor),
              );
              if (match && match !== fornecedor) setFornecedor(match);
            }}
            placeholder="Ex: Distribuidora ABC Ltda"
            required
            maxLength={200}
            autoComplete="off"
            className={aiFilled.has("fornecedor") ? aiClass : undefined}
          />
          <datalist id="fornecedores-list">
            {fornecedores.map((f) => (
              <option key={f} value={f} />
            ))}
          </datalist>
          {fornecedor.trim() &&
            !fornecedores.some((f) => normalizarFornecedor(f) === normalizarFornecedor(fornecedor)) && (
              <p className="text-xs text-muted-foreground">Novo fornecedor será criado.</p>
            )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="numero" className="flex items-center gap-1.5">
            Número da nota
            {aiFilled.has("numero") && <Sparkles className="h-3.5 w-3.5 text-primary" aria-label="Preenchido pela IA" />}
          </Label>
          <Input
            id="numero"
            value={numero}
            onChange={(e) => { setNumero(sanitizeNumeroNota(e.target.value)); clearAi("numero"); }}
            placeholder="Ex: 358400, NF-000123/01, ABC12345"
            maxLength={NUMERO_NOTA_MAX}
            className={aiFilled.has("numero") ? aiClass : undefined}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="emissao" className="flex items-center gap-1.5">
            Data de emissão <span className="text-destructive">*</span>
            {aiFilled.has("dataEmissao") && <Sparkles className="h-3.5 w-3.5 text-primary" aria-label="Preenchido pela IA" />}
          </Label>
          <Input
            id="emissao"
            type="date"
            value={dataEmissao}
            onChange={(e) => { setDataEmissao(e.target.value); clearAi("dataEmissao"); }}
            required
            className={aiFilled.has("dataEmissao") ? aiClass : undefined}
          />
        </div>


        <div className="sm:col-span-2 space-y-2">
          <Label htmlFor="motivo">Motivo da devolução <span className="text-destructive">*</span></Label>
          <Input id="motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex: Produto avariado" required maxLength={500} />
        </div>

        <div className="sm:col-span-2 space-y-2">
          <Label htmlFor="obs">Observações</Label>
          <Textarea id="obs" value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Informações complementares…" rows={4} maxLength={2000} />
        </div>

        <div className="sm:col-span-2 space-y-2">
          <Label>Arquivo da nota (PDF ou imagem — até 20 MB)</Label>

          {file ? (
            <FilePreview name={file.name} size={file.size} onRemove={() => setFile(null)} />
          ) : existingFileName && !removeExisting ? (
            <div className="flex items-center gap-3 rounded-lg border bg-muted/30 px-4 py-3">
              <FileText className="h-5 w-5 text-primary shrink-0" />
              <span className="text-sm font-medium truncate flex-1">{existingFileName}</span>
              <button type="button" onClick={() => setRemoveExisting(true)} className="text-xs text-destructive hover:underline shrink-0">Remover</button>
            </div>
          ) : (
            <div
              ref={dropRef}
              onDrop={onDrop}
              onDragOver={onDragOver}
              onDragEnter={onDragOver}
              onDragLeave={onDragLeave}
              className={`w-full rounded-lg border-2 border-dashed transition-colors ${
                dragOver
                  ? "border-primary bg-primary/10"
                  : "border-input hover:border-primary hover:bg-accent/30"
              }`}
            >
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="w-full px-4 py-8 text-center"
              >
                <Upload className="h-6 w-6 mx-auto text-muted-foreground mb-2" />
                <div className="text-sm font-medium">
                  {dragOver ? "Solte o arquivo aqui" : "Clique, arraste ou cole (Ctrl+V) um arquivo"}
                </div>
                <div className="text-xs text-muted-foreground mt-1">PDF, JPG, JPEG, PNG, WEBP • máx. 20 MB</div>
              </button>
            </div>
          )}

          <input
            ref={fileRef}
            type="file"
            accept={ACCEPTED_INPUT}
            className="hidden"
            onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
          />


          {uploading && (
            <div className="flex items-center gap-2 text-sm text-primary">
              <Loader2 className="h-4 w-4 animate-spin" /> Enviando arquivo…
            </div>
          )}

          {analyzing && (
            <div className="flex items-center gap-2 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-sm text-primary">
              <Loader2 className="h-4 w-4 animate-spin shrink-0" />
              <Sparkles className="h-4 w-4 shrink-0" />
              <span className="flex-1">Lendo nota fiscal…</span>
              <button
                type="button"
                onClick={cancelAnalysis}
                className="inline-flex items-center gap-1 text-xs text-primary/80 hover:text-primary"
              >
                <XCircle className="h-3.5 w-3.5" /> Cancelar
              </button>
            </div>
          )}

          {file && !analyzing && (
            <button
              type="button"
              onClick={reprocessarDocumento}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
            >
              <Sparkles className="h-3.5 w-3.5" /> Reprocessar Documento
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t">
        <Button type="submit" size="lg" disabled={submitting}>
          {submitting ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Salvando…</> : props.mode === "create" ? "Cadastrar nota" : "Salvar alterações"}
        </Button>
      </div>

      <Dialog open={!!duplicates} onOpenChange={(o) => !o && setDuplicates(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-500" />
              Nota fiscal parecida já cadastrada
            </DialogTitle>
            <DialogDescription>
              Foi encontrada uma nota fiscal com o mesmo número para este fornecedor. Confira antes de continuar.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {(duplicates ?? []).map((d) => (
              <div key={d.id} className="rounded-lg border bg-muted/30 p-3 text-sm">
                <div className="font-medium truncate">{d.fornecedor}</div>
                <div className="text-xs text-muted-foreground mt-0.5">
                  Nº {d.numero_nota ?? "—"} • Emissão {formatDate(d.data_emissao)}
                </div>
                <Link
                  to="/notas/$id"
                  params={{ id: d.id }}
                  target="_blank"
                  className="inline-block mt-2 text-xs text-primary hover:underline"
                  onClick={() => setDuplicates(null)}
                >
                  Visualizar cadastro existente →
                </Link>
              </div>
            ))}
          </div>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button type="button" variant="ghost" onClick={() => setDuplicates(null)}>
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={() => {
                setDuplicates(null);
                void doSave(true);
              }}
            >
              Continuar cadastro
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </form>
  );
}

function FilePreview({ name, size, onRemove }: { name: string; size: number; onRemove: () => void }) {
  const isImg = /\.(jpe?g|png|webp)$/i.test(name);
  return (
    <div className="flex items-center gap-3 rounded-lg border bg-muted/30 px-4 py-3">
      {isImg ? <ImageIcon className="h-5 w-5 text-primary shrink-0" /> : <FileText className="h-5 w-5 text-primary shrink-0" />}
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium truncate">{name}</div>
        <div className="text-xs text-muted-foreground">{(size / 1024 / 1024).toFixed(2)} MB</div>
      </div>
      <button type="button" onClick={onRemove} className="p-1 rounded-md text-muted-foreground hover:bg-accent hover:text-foreground shrink-0" aria-label="Remover">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
