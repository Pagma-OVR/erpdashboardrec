import { useRef, useState } from "react";
import { z } from "zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Upload, X, FileText, Image as ImageIcon, Sparkles, XCircle } from "lucide-react";

import { analisarNotaFiscal } from "@/services/ocrService";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import {
  ACCEPTED_INPUT,
  listarFornecedores,
  normalizarFornecedor,
  removerArquivo,
  uploadArquivo,
  validateFile,
  type Nota,
} from "@/lib/notas";

const schema = z.object({
  fornecedor: z.string().trim().min(1, "Informe o fornecedor").max(200),
  numero_nota: z.string().trim().max(50).optional(),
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
  const [aiFilled, setAiFilled] = useState<Set<string>>(new Set());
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

  /**
   * Aplica um valor extraído pela IA a um campo do formulário, respeitando a origem:
   * - vazio → preenche e marca como IA
   * - já preenchido pela IA → atualiza silenciosamente e mantém marca
   * - alterado manualmente e diferente → pede confirmação
   * - já igual ao valor extraído → apenas reafirma marca
   */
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
    // Alterado manualmente — confirmar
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
        if (aplicarSugestao("numero", "Número da nota", numero, dados.numero_nota, setNumero)) {
          atualizados++;
        }
      }
      if (dados.data_emissao) {
        if (aplicarSugestao("dataEmissao", "Data de emissão", dataEmissao, dados.data_emissao, setDataEmissao)) {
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


  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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
            onChange={(e) => { setNumero(e.target.value); clearAi("numero"); }}
            placeholder="Ex: 000123456"
            maxLength={50}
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
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="w-full rounded-lg border-2 border-dashed border-input hover:border-primary hover:bg-accent/30 transition-colors px-4 py-8 text-center"
            >
              <Upload className="h-6 w-6 mx-auto text-muted-foreground mb-2" />
              <div className="text-sm font-medium">Clique para enviar um arquivo</div>
              <div className="text-xs text-muted-foreground mt-1">PDF ou imagem (qualquer formato) • máx. 20 MB</div>
            </button>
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
    </form>
  );
}

function FilePreview({ name, size, onRemove }: { name: string; size: number; onRemove: () => void }) {
  const isImg = /\.(jpe?g|png)$/i.test(name);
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
