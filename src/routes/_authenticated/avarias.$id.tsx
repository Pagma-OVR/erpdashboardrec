import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft,
  Loader2,
  PackageX,
  Pencil,
  Save,
  Trash2,
  Upload,
  X,
  History,
  ImageIcon,
} from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  obter,
  atualizar,
  alterarStatus,
  alterarDestino,
  remover,
  listarFotos,
  adicionarFoto,
  removerFoto,
  urlAssinadaFoto,
  listarHistorico,
  STATUS_LABEL,
  STATUS_ORDER,
  DESTINO_LABEL,
  DESTINO_ORDER,
  ORIGEM_LABEL,
  ORIGEM_ORDER,
  diasEmAberto,
  diasUltimaMovimentacao,
  type Avaria,
  type AvariaOrigem,
  type AvariaStatus,
  type AvariaDestino,
  type AvariaFoto,
} from "@/services/avarias.service";
import { listarFornecedores, normalizarFornecedor } from "@/lib/notas";
import { formatDateTime } from "@/services/format";


export const Route = createFileRoute("/_authenticated/avarias/$id")({
  head: () => ({ meta: [{ title: "Avaria — NotaFiscal" }] }),
  component: AvariaDetailPage,
});

function AvariaDetailPage() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<Partial<Avaria> | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState<{ url: string; nome: string } | null>(null);

  const { data: avaria, isLoading } = useQuery<Avaria | null>({
    queryKey: ["avaria", id],
    queryFn: () => obter(id),
  });

  const { data: fotos = [] } = useQuery<AvariaFoto[]>({
    queryKey: ["avaria", id, "fotos"],
    queryFn: () => listarFotos(id),
  });

  const { data: historico = [] } = useQuery({
    queryKey: ["avaria", id, "historico"],
    queryFn: () => listarHistorico(id),
  });

  const { data: fornecedores = [] } = useQuery({
    queryKey: ["fornecedores"],
    queryFn: listarFornecedores,
    staleTime: 60_000,
  });

  const startEdit = () => {
    if (!avaria) return;
    setForm({ ...avaria });
    setEditing(true);
  };

  const onSave = async () => {
    if (!form) return;
    setSaving(true);
    try {
      const canonical =
        fornecedores.find(
          (f) => normalizarFornecedor(f) === normalizarFornecedor(form.fornecedor ?? ""),
        ) ?? (form.fornecedor ?? "").trim().replace(/\s+/g, " ");
      await atualizar(id, {
        fornecedor: canonical,
        produto: (form.produto ?? "").trim(),
        codigo: form.codigo ?? null,
        quantidade_total: Number(form.quantidade_total ?? 0),
        quantidade_aproveitavel: Number(form.quantidade_aproveitavel ?? 0),
        quantidade_descarte: Number(form.quantidade_descarte ?? 0),
        origem: form.origem as AvariaOrigem,
        motivo: form.motivo ?? null,
        observacoes: form.observacoes ?? null,
        responsavel: form.responsavel ?? null,
      });
      toast.success("Alterações salvas");
      setEditing(false);
      qc.invalidateQueries({ queryKey: ["avaria", id] });
      qc.invalidateQueries({ queryKey: ["avaria", id, "historico"] });
      qc.invalidateQueries({ queryKey: ["avarias"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao salvar");
    } finally {
      setSaving(false);
    }
  };

  const onChangeStatus = async (novo: AvariaStatus) => {
    try {
      await alterarStatus(id, novo);
      toast.success(`Status: ${STATUS_LABEL[novo]}`);
      qc.invalidateQueries({ queryKey: ["avaria", id] });
      qc.invalidateQueries({ queryKey: ["avaria", id, "historico"] });
      qc.invalidateQueries({ queryKey: ["avarias"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro");
    }
  };

  const onChangeDestino = async (novo: AvariaDestino) => {
    try {
      await alterarDestino(id, novo);
      toast.success(`Destino: ${DESTINO_LABEL[novo]}`);
      qc.invalidateQueries({ queryKey: ["avaria", id] });
      qc.invalidateQueries({ queryKey: ["avaria", id, "historico"] });
      qc.invalidateQueries({ queryKey: ["avarias"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro");
    }
  };


  const onUpload = async (list: FileList | null) => {
    if (!list || list.length === 0) return;
    setUploading(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id;
      if (!userId) throw new Error("Sessão expirada");
      for (const f of Array.from(list)) {
        if (f.size > 20 * 1024 * 1024) {
          toast.warning(`${f.name}: excede 20 MB`);
          continue;
        }
        await adicionarFoto({ avariaId: id, userId, file: f });
      }
      toast.success("Foto(s) adicionada(s)");
      qc.invalidateQueries({ queryKey: ["avaria", id, "fotos"] });
      qc.invalidateQueries({ queryKey: ["avaria", id, "historico"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao enviar");
    } finally {
      setUploading(false);
    }
  };

  const onDeleteFoto = async (f: AvariaFoto) => {
    try {
      await removerFoto(f);
      toast.success("Foto removida");
      qc.invalidateQueries({ queryKey: ["avaria", id, "fotos"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro");
    }
  };

  const onOpenPreview = async (f: AvariaFoto) => {
    const url = await urlAssinadaFoto(f.path);
    if (url) setPreview({ url, nome: f.nome });
    else toast.error("Não foi possível abrir a imagem");
  };

  const onDelete = async () => {
    setDeleting(true);
    try {
      await remover(id);
      toast.success("Avaria removida");
      qc.invalidateQueries({ queryKey: ["avarias"] });
      navigate({ to: "/avarias" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro");
    } finally {
      setDeleting(false);
    }
  };

  const view = editing && form ? (form as Avaria) : avaria;

  const historicoLegivel = useMemo(() => {
    return historico.map((h) => {
      let label = h.acao;
      if (h.acao === "criacao") label = "Registro criado";
      else if (h.acao === "status")
        label = `Status: ${STATUS_LABEL[h.valor_novo as AvariaStatus] ?? h.valor_novo}`;
      else if (h.acao === "destino")
        label = `Destino: ${DESTINO_LABEL[h.valor_novo as AvariaDestino] ?? h.valor_novo}`;
      else if (h.acao === "foto") label = `Foto adicionada${h.valor_novo ? `: ${h.valor_novo}` : ""}`;
      else if (h.acao === "alteracao") label = `Alterou ${h.campo}`;
      return { ...h, label };
    });
  }, [historico]);


  if (isLoading) {
    return (
      <div className="py-16 text-center text-muted-foreground">
        <Loader2 className="h-6 w-6 mx-auto animate-spin" />
      </div>
    );
  }
  if (!view) {
    return (
      <div className="py-16 text-center text-muted-foreground">
        <p>Avaria não encontrada.</p>
        <Button asChild variant="link">
          <Link to="/avarias">Voltar</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <Button asChild variant="ghost" size="sm" className="mb-2">
          <Link to="/avarias">
            <ArrowLeft className="h-4 w-4 mr-1" /> Voltar
          </Link>
        </Button>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2">
              <PackageX className="h-7 w-7 text-primary" /> {view.produto}
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              {view.fornecedor} • {ORIGEM_LABEL[view.origem]}
            </p>
          </div>
          <div className="flex gap-2">
            {!editing ? (
              <>
                <Button variant="outline" size="sm" onClick={startEdit}>
                  <Pencil className="h-4 w-4 mr-1" /> Editar
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-destructive hover:text-destructive"
                  onClick={() => setConfirmDel(true)}
                >
                  <Trash2 className="h-4 w-4 mr-1" /> Remover
                </Button>
              </>
            ) : (
              <>
                <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>
                  Cancelar
                </Button>
                <Button size="sm" onClick={onSave} disabled={saving}>
                  {saving ? (
                    <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4 mr-1" />
                  )}
                  Salvar
                </Button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Situação, destino e tempo */}
      <div className="rounded-xl border bg-card p-4 sm:p-5 shadow-sm space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex items-center justify-between gap-3">
            <div>
              <Label className="text-xs uppercase text-muted-foreground">Status</Label>
              <div className="text-lg font-semibold mt-0.5">{STATUS_LABEL[view.status]}</div>
            </div>
            <Select value={view.status} onValueChange={(v) => onChangeStatus(v as AvariaStatus)}>
              <SelectTrigger className="w-[210px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                {STATUS_ORDER.map((s) => (
                  <SelectItem key={s} value={s}>{STATUS_LABEL[s]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center justify-between gap-3">
            <div>
              <Label className="text-xs uppercase text-muted-foreground">Destino previsto</Label>
              <div className="text-lg font-semibold mt-0.5">{DESTINO_LABEL[view.destino_previsto]}</div>
            </div>
            <Select value={view.destino_previsto} onValueChange={(v) => onChangeDestino(v as AvariaDestino)}>
              <SelectTrigger className="w-[210px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                {DESTINO_ORDER.map((d) => (
                  <SelectItem key={d} value={d}>{DESTINO_LABEL[d]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-3 rounded-lg border bg-muted/30 p-3 text-sm">
          <div>
            <div className="text-xs uppercase text-muted-foreground">Dias em aberto</div>
            <div className={`text-lg font-semibold ${diasEmAberto(view) > 7 && view.status !== "finalizado" ? "text-destructive" : ""}`}>
              {view.status === "finalizado" ? "—" : `${diasEmAberto(view)}d`}
            </div>
          </div>
          <div>
            <div className="text-xs uppercase text-muted-foreground">Última movimentação</div>
            <div className="text-sm font-medium mt-1">
              há {diasUltimaMovimentacao(view)}d ({formatDateTime(view.ultima_movimentacao ?? view.updated_at)})
            </div>
          </div>
          <div>
            <div className="text-xs uppercase text-muted-foreground">SKU / EAN</div>
            <div className="text-sm mt-1">
              {view.sku && <div>SKU {view.sku}</div>}
              {view.ean && <div className="text-xs text-muted-foreground">EAN {view.ean}</div>}
              {!view.sku && !view.ean && "—"}
            </div>
          </div>
        </div>
      </div>


      {/* Detalhes */}
      <div className="rounded-xl border bg-card p-4 sm:p-6 shadow-sm space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <FieldRow label="Fornecedor" editing={editing}>
            {editing ? (
              <Input
                value={(form?.fornecedor as string) ?? ""}
                onChange={(e) => setForm({ ...form!, fornecedor: e.target.value })}
              />
            ) : (
              view.fornecedor
            )}
          </FieldRow>
          <FieldRow label="Produto" editing={editing}>
            {editing ? (
              <Input
                value={(form?.produto as string) ?? ""}
                onChange={(e) => setForm({ ...form!, produto: e.target.value })}
              />
            ) : (
              view.produto
            )}
          </FieldRow>
          <FieldRow label="Código" editing={editing}>
            {editing ? (
              <Input
                value={(form?.codigo as string) ?? ""}
                onChange={(e) => setForm({ ...form!, codigo: e.target.value })}
              />
            ) : (
              view.codigo || "—"
            )}
          </FieldRow>
          <FieldRow label="Responsável" editing={editing}>
            {editing ? (
              <Input
                value={(form?.responsavel as string) ?? ""}
                onChange={(e) => setForm({ ...form!, responsavel: e.target.value })}
              />
            ) : (
              view.responsavel || "—"
            )}
          </FieldRow>
          <FieldRow label="Origem" editing={editing}>
            {editing ? (
              <Select
                value={(form?.origem as string) ?? "cd"}
                onValueChange={(v) => setForm({ ...form!, origem: v as AvariaOrigem })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ORIGEM_ORDER.map((o) => (
                    <SelectItem key={o} value={o}>
                      {ORIGEM_LABEL[o]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              ORIGEM_LABEL[view.origem]
            )}
          </FieldRow>
          <FieldRow label="Motivo" editing={editing}>
            {editing ? (
              <Input
                value={(form?.motivo as string) ?? ""}
                onChange={(e) => setForm({ ...form!, motivo: e.target.value })}
              />
            ) : (
              view.motivo || "—"
            )}
          </FieldRow>
        </div>

        <div className="grid gap-3 sm:grid-cols-3 rounded-lg border bg-muted/30 p-4">
          <QtyField
            label="Total recebida"
            value={view.quantidade_total}
            editing={editing}
            onChange={(v) => setForm({ ...form!, quantidade_total: v })}
          />
          <QtyField
            label="Aproveitável"
            value={view.quantidade_aproveitavel}
            editing={editing}
            onChange={(v) => setForm({ ...form!, quantidade_aproveitavel: v })}
          />
          <QtyField
            label="Descarte"
            value={view.quantidade_descarte}
            editing={editing}
            onChange={(v) => setForm({ ...form!, quantidade_descarte: v })}
          />
        </div>

        <div className="space-y-2">
          <Label className="text-xs uppercase text-muted-foreground">Observações</Label>
          {editing ? (
            <Textarea
              value={(form?.observacoes as string) ?? ""}
              onChange={(e) => setForm({ ...form!, observacoes: e.target.value })}
              rows={3}
            />
          ) : (
            <p className="text-sm whitespace-pre-wrap">{view.observacoes || "—"}</p>
          )}
        </div>
      </div>

      {/* Fotos */}
      <div className="rounded-xl border bg-card p-4 sm:p-5 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold flex items-center gap-2">
            <ImageIcon className="h-4 w-4" /> Fotos ({fotos.length})
          </h2>
          <label
            htmlFor="a-add-foto"
            className={`inline-flex items-center gap-1 text-sm px-3 py-1.5 rounded-md border cursor-pointer hover:bg-muted ${
              uploading ? "opacity-50 pointer-events-none" : ""
            }`}
          >
            {uploading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Upload className="h-4 w-4" />
            )}
            Adicionar
          </label>
          <input
            id="a-add-foto"
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              onUpload(e.target.files);
              e.target.value = "";
            }}
          />
        </div>
        {fotos.length === 0 ? (
          <p className="text-sm text-muted-foreground py-3">Nenhuma foto anexada.</p>
        ) : (
          <ul className="grid gap-2 grid-cols-2 sm:grid-cols-4">
            {fotos.map((f) => (
              <li
                key={f.id}
                className="group relative rounded border p-2 text-xs bg-background flex flex-col gap-1"
              >
                <button
                  type="button"
                  onClick={() => onOpenPreview(f)}
                  className="text-left truncate hover:underline"
                  title={f.nome}
                >
                  {f.nome}
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteFoto(f)}
                  className="absolute top-1 right-1 p-1 rounded hover:bg-destructive hover:text-destructive-foreground opacity-0 group-hover:opacity-100"
                  aria-label="Remover"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Histórico */}
      <div className="rounded-xl border bg-card p-4 sm:p-5 shadow-sm">
        <h2 className="font-semibold flex items-center gap-2 mb-3">
          <History className="h-4 w-4" /> Histórico
        </h2>
        {historicoLegivel.length === 0 ? (
          <p className="text-sm text-muted-foreground">Sem movimentações.</p>
        ) : (
          <ul className="divide-y">
            {historicoLegivel.map((h) => (
              <li key={h.id} className="py-2 flex items-start justify-between gap-3">
                <div className="text-sm">
                  {h.label}
                  {h.acao === "alteracao" && (
                    <div className="text-xs text-muted-foreground">
                      {h.valor_anterior ?? "—"} → {h.valor_novo ?? "—"}
                    </div>
                  )}
                </div>
                <div className="text-[11px] text-muted-foreground whitespace-nowrap">
                  {formatDateTime(h.created_at)}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Preview modal simples */}
      {preview && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setPreview(null)}
        >
          <img
            src={preview.url}
            alt={preview.nome}
            className="max-h-full max-w-full rounded shadow-lg"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      <AlertDialog open={confirmDel} onOpenChange={setConfirmDel}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover esta avaria?</AlertDialogTitle>
            <AlertDialogDescription>
              O registro, o histórico e as fotos serão apagados. Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={onDelete} disabled={deleting}>
              {deleting ? "Removendo…" : "Remover"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function FieldRow({
  label,
  editing,
  children,
}: {
  label: string;
  editing: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1">
      <Label className="text-xs uppercase text-muted-foreground">{label}</Label>
      {editing ? (
        <div>{children}</div>
      ) : (
        <div className="text-sm font-medium">{children}</div>
      )}
    </div>
  );
}

function QtyField({
  label,
  value,
  editing,
  onChange,
}: {
  label: string;
  value: number;
  editing: boolean;
  onChange: (v: number) => void;
}) {
  return (
    <div className="space-y-1">
      <Label className="text-xs uppercase text-muted-foreground">{label}</Label>
      {editing ? (
        <Input
          inputMode="decimal"
          defaultValue={String(value)}
          onChange={(e) => {
            const n = Number(e.target.value.replace(",", "."));
            onChange(Number.isFinite(n) ? n : 0);
          }}
        />
      ) : (
        <div className="text-lg font-semibold tabular-nums">
          {Number(value).toLocaleString("pt-BR")}
        </div>
      )}
    </div>
  );
}
