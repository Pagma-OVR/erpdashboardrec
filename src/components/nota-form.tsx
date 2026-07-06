import { useRef, useState } from "react";
import { z } from "zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Upload, X, FileText, Image as ImageIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { supabase } from "@/integrations/supabase/client";
import {
  ACCEPTED_INPUT,
  CATEGORIAS_PADRAO,
  MOTIVOS_PADRAO,
  PRIORIDADE_OPTIONS,
  STATUS_OPTIONS,
  listarFornecedoresNomes,
  normalizarFornecedor,
  removerArquivo,
  uploadArquivo,
  validateFile,
  type Nota,
  type NotaPrioridade,
  type NotaStatus,
} from "@/lib/notas";

const schema = z.object({
  fornecedor: z.string().trim().min(1, "Informe o fornecedor").max(200),
  numero_nota: z.string().trim().max(50).optional(),
  serie: z.string().trim().max(20).optional(),
  data_emissao: z.string().min(1, "Informe a data de emissão"),
  valor_nota: z.string().trim().optional(),
  empresa: z.string().trim().max(120).optional(),
  filial: z.string().trim().max(120).optional(),
  pedido: z.string().trim().max(50).optional(),
  transportadora: z.string().trim().max(120).optional(),
  motivo_devolucao: z.string().trim().min(1, "Informe o motivo").max(500),
  categoria_devolucao: z.string().trim().max(80).optional(),
  responsavel: z.string().trim().max(120).optional(),
  prioridade: z.enum(["baixa", "media", "alta", "urgente"]),
  status: z.enum(["cadastrada","em_conferencia","em_analise","enviada_fornecedor","aguardando_retorno","finalizada","cancelada"]),
  prazo: z.string().optional(),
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
  const [serie, setSerie] = useState(props.initial?.serie ?? "");
  const [dataEmissao, setDataEmissao] = useState(props.initial?.data_emissao ?? "");
  const [valor, setValor] = useState(props.initial?.valor_nota != null ? String(props.initial.valor_nota) : "");
  const [empresa, setEmpresa] = useState(props.initial?.empresa ?? "");
  const [filial, setFilial] = useState(props.initial?.filial ?? "");
  const [pedido, setPedido] = useState(props.initial?.pedido ?? "");
  const [transportadora, setTransportadora] = useState(props.initial?.transportadora ?? "");
  const [motivo, setMotivo] = useState(props.initial?.motivo_devolucao ?? "");
  const [categoria, setCategoria] = useState(props.initial?.categoria_devolucao ?? "");
  const [responsavel, setResponsavel] = useState(props.initial?.responsavel ?? "");
  const [prioridade, setPrioridade] = useState<NotaPrioridade>(props.initial?.prioridade ?? "media");
  const [status, setStatus] = useState<NotaStatus>(props.initial?.status ?? "cadastrada");
  const [prazo, setPrazo] = useState(props.initial?.prazo ?? "");
  const [obs, setObs] = useState(props.initial?.observacoes ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [removeExisting, setRemoveExisting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);

  const { data: fornecedores = [] } = useQuery({
    queryKey: ["fornecedores-nomes"],
    queryFn: listarFornecedoresNomes,
    staleTime: 60_000,
  });

  const { data: cfgListas } = useQuery({
    queryKey: ["configuracoes-lista"],
    queryFn: async () => {
      const { data } = await supabase.from("configuracoes_lista").select("*");
      return data ?? [];
    },
    staleTime: 60_000,
  });

  const motivosCustom = (cfgListas ?? []).filter((c) => c.tipo === "motivo").map((c) => c.valor);
  const categoriasCustom = (cfgListas ?? []).filter((c) => c.tipo === "categoria").map((c) => c.valor);
  const motivos = Array.from(new Set([...MOTIVOS_PADRAO, ...motivosCustom]));
  const categorias = Array.from(new Set([...CATEGORIAS_PADRAO, ...categoriasCustom]));

  const existingFileName = props.initial?.nome_arquivo;

  const pickFile = (f: File | null) => {
    if (!f) return;
    const err = validateFile(f);
    if (err) { toast.error(err); return; }
    setFile(f);
    setRemoveExisting(false);
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = schema.safeParse({
      fornecedor, numero_nota: numero, serie, data_emissao: dataEmissao,
      valor_nota: valor, empresa, filial, pedido, transportadora,
      motivo_devolucao: motivo, categoria_devolucao: categoria,
      responsavel, prioridade, status, prazo, observacoes: obs,
    });
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? "Verifique os campos"); return; }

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
        if (props.mode === "edit" && props.initial.arquivo_url) await removerArquivo(props.initial.arquivo_url);
        arquivo_url = up.path;
        nome_arquivo = up.nome;
      } else if (removeExisting && props.mode === "edit" && props.initial.arquivo_url) {
        await removerArquivo(props.initial.arquivo_url);
        arquivo_url = null;
        nome_arquivo = null;
      }

      const canonical =
        fornecedores.find((f) => normalizarFornecedor(f) === normalizarFornecedor(parsed.data.fornecedor))
        ?? parsed.data.fornecedor.trim().replace(/\s+/g, " ");

      const valorNum = valor ? Number(valor.replace(",", ".")) : null;

      const payload = {
        fornecedor: canonical,
        numero_nota: parsed.data.numero_nota?.trim() || null,
        serie: parsed.data.serie?.trim() || null,
        data_emissao: parsed.data.data_emissao,
        valor_nota: valorNum && !isNaN(valorNum) ? valorNum : null,
        empresa: parsed.data.empresa?.trim() || null,
        filial: parsed.data.filial?.trim() || null,
        pedido: parsed.data.pedido?.trim() || null,
        transportadora: parsed.data.transportadora?.trim() || null,
        motivo_devolucao: parsed.data.motivo_devolucao,
        categoria_devolucao: parsed.data.categoria_devolucao?.trim() || null,
        responsavel: parsed.data.responsavel?.trim() || null,
        prioridade: parsed.data.prioridade,
        status: parsed.data.status,
        prazo: parsed.data.prazo || null,
        observacoes: parsed.data.observacoes?.trim() || null,
        arquivo_url,
        nome_arquivo,
      };

      if (props.mode === "create") {
        const { data, error } = await supabase.from("notas_fiscais")
          .insert({ ...payload, criado_por: userId }).select("id").single();
        if (error) throw error;
        toast.success("Nota cadastrada com sucesso");
        qc.invalidateQueries({ queryKey: ["notas"] });
        qc.invalidateQueries({ queryKey: ["fornecedores-nomes"] });
        props.onSuccess(data.id);
      } else {
        const { error } = await supabase.from("notas_fiscais").update(payload).eq("id", props.initial.id);
        if (error) throw error;
        toast.success("Nota atualizada");
        qc.invalidateQueries({ queryKey: ["notas"] });
        qc.invalidateQueries({ queryKey: ["fornecedores-nomes"] });
        props.onSuccess(props.initial.id);
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Erro ao salvar");
    } finally {
      setUploading(false);
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Accordion type="multiple" defaultValue={["nota", "devolucao", "anexos"]} className="space-y-3">
        {/* SEÇÃO: DADOS DA NOTA */}
        <AccordionItem value="nota" className="rounded-xl border bg-card shadow-sm px-5">
          <AccordionTrigger className="text-base font-semibold hover:no-underline">Dados da Nota</AccordionTrigger>
          <AccordionContent>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 pt-2">
              <Field label="Empresa">
                <Input value={empresa} onChange={(e) => setEmpresa(e.target.value)} placeholder="Ex: Matriz SP" />
              </Field>
              <Field label="Filial">
                <Input value={filial} onChange={(e) => setFilial(e.target.value)} placeholder="Ex: CD Guarulhos" />
              </Field>
              <Field label="Pedido de Compra">
                <Input value={pedido} onChange={(e) => setPedido(e.target.value)} placeholder="Ex: PC-2026-0142" />
              </Field>
              <Field label="Fornecedor" required className="sm:col-span-2 lg:col-span-3">
                <Input
                  list="fornecedores-list" value={fornecedor}
                  onChange={(e) => setFornecedor(e.target.value)}
                  onBlur={() => {
                    const m = fornecedores.find((f) => normalizarFornecedor(f) === normalizarFornecedor(fornecedor));
                    if (m && m !== fornecedor) setFornecedor(m);
                  }}
                  placeholder="Ex: Distribuidora ABC Ltda"
                  required maxLength={200} autoComplete="off"
                />
                <datalist id="fornecedores-list">
                  {fornecedores.map((f) => <option key={f} value={f} />)}
                </datalist>
              </Field>
              <Field label="Número da Nota">
                <Input value={numero} onChange={(e) => setNumero(e.target.value)} placeholder="Ex: 000123456" />
              </Field>
              <Field label="Série">
                <Input value={serie} onChange={(e) => setSerie(e.target.value)} placeholder="Ex: 1" />
              </Field>
              <Field label="Data de Emissão" required>
                <Input type="date" value={dataEmissao} onChange={(e) => setDataEmissao(e.target.value)} required />
              </Field>
              <Field label="Valor da Nota (R$)">
                <Input inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} placeholder="Ex: 1250.90" />
              </Field>
              <Field label="Transportadora" className="sm:col-span-2">
                <Input value={transportadora} onChange={(e) => setTransportadora(e.target.value)} placeholder="Ex: Log Express" />
              </Field>
            </div>
          </AccordionContent>
        </AccordionItem>

        {/* SEÇÃO: DEVOLUÇÃO */}
        <AccordionItem value="devolucao" className="rounded-xl border bg-card shadow-sm px-5">
          <AccordionTrigger className="text-base font-semibold hover:no-underline">Dados da Devolução</AccordionTrigger>
          <AccordionContent>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 pt-2">
              <Field label="Motivo da Devolução" required className="sm:col-span-2 lg:col-span-3">
                <Input list="motivos-list" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex: Produto avariado" required />
                <datalist id="motivos-list">{motivos.map((m) => <option key={m} value={m} />)}</datalist>
              </Field>
              <Field label="Categoria">
                <Input list="categorias-list" value={categoria} onChange={(e) => setCategoria(e.target.value)} placeholder="Ex: Qualidade" />
                <datalist id="categorias-list">{categorias.map((c) => <option key={c} value={c} />)}</datalist>
              </Field>
              <Field label="Responsável">
                <Input value={responsavel} onChange={(e) => setResponsavel(e.target.value)} placeholder="Ex: Ana Souza" />
              </Field>
              <Field label="Prazo de Resolução">
                <Input type="date" value={prazo} onChange={(e) => setPrazo(e.target.value)} />
              </Field>
              <Field label="Status">
                <Select value={status} onValueChange={(v) => setStatus(v as NotaStatus)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {STATUS_OPTIONS.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Prioridade">
                <Select value={prioridade} onValueChange={(v) => setPrioridade(v as NotaPrioridade)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {PRIORIDADE_OPTIONS.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
            </div>
          </AccordionContent>
        </AccordionItem>

        {/* SEÇÃO: OBSERVAÇÕES */}
        <AccordionItem value="obs" className="rounded-xl border bg-card shadow-sm px-5">
          <AccordionTrigger className="text-base font-semibold hover:no-underline">Observações</AccordionTrigger>
          <AccordionContent>
            <Textarea value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Informações complementares…" rows={5} maxLength={2000} />
          </AccordionContent>
        </AccordionItem>

        {/* SEÇÃO: ANEXOS */}
        <AccordionItem value="anexos" className="rounded-xl border bg-card shadow-sm px-5">
          <AccordionTrigger className="text-base font-semibold hover:no-underline">Anexos</AccordionTrigger>
          <AccordionContent>
            <div className="space-y-2 pt-1">
              <Label>Arquivo principal (PDF ou imagem — até 20 MB)</Label>
              {file ? (
                <FilePreview name={file.name} size={file.size} onRemove={() => setFile(null)} />
              ) : existingFileName && !removeExisting ? (
                <div className="flex items-center gap-3 rounded-lg border bg-muted/30 px-4 py-3">
                  <FileText className="h-5 w-5 text-primary shrink-0" />
                  <span className="text-sm font-medium truncate flex-1">{existingFileName}</span>
                  <button type="button" onClick={() => setRemoveExisting(true)} className="text-xs text-destructive hover:underline">Remover</button>
                </div>
              ) : (
                <button type="button" onClick={() => fileRef.current?.click()}
                  className="w-full rounded-lg border-2 border-dashed border-input hover:border-primary hover:bg-accent/30 transition-colors px-4 py-8 text-center">
                  <Upload className="h-6 w-6 mx-auto text-muted-foreground mb-2" />
                  <div className="text-sm font-medium">Clique para enviar um arquivo</div>
                  <div className="text-xs text-muted-foreground mt-1">PDF ou imagem (qualquer formato) • máx. 20 MB</div>
                </button>
              )}
              <input ref={fileRef} type="file" accept={ACCEPTED_INPUT} className="hidden"
                onChange={(e) => pickFile(e.target.files?.[0] ?? null)} />
              {uploading && (
                <div className="flex items-center gap-2 text-sm text-primary">
                  <Loader2 className="h-4 w-4 animate-spin" /> Enviando arquivo…
                </div>
              )}
              {props.mode === "edit" && (
                <p className="text-xs text-muted-foreground pt-1">
                  Para gerenciar múltiplos anexos, use a aba <strong>Anexos</strong> na tela de detalhes da nota.
                </p>
              )}
            </div>
          </AccordionContent>
        </AccordionItem>
      </Accordion>

      <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
        <Button type="submit" size="lg" disabled={submitting}>
          {submitting ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Salvando…</> : props.mode === "create" ? "Cadastrar nota" : "Salvar alterações"}
        </Button>
      </div>
    </form>
  );
}

function Field({ label, required, children, className }: { label: string; required?: boolean; children: React.ReactNode; className?: string }) {
  return (
    <div className={`space-y-1.5 ${className ?? ""}`}>
      <Label className="text-xs">{label}{required && <span className="text-destructive"> *</span>}</Label>
      {children}
    </div>
  );
}

function FilePreview({ name, size, onRemove }: { name: string; size: number; onRemove: () => void }) {
  const isImg = /\.(jpe?g|png|gif|webp|bmp|svg|tiff?|heic|heif|avif|ico|apng)$/i.test(name);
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
