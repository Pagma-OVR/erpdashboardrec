import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Receipt,
  Plus,
  Loader2,
  Search,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Pencil,
  X,
  FileText,
} from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { Badge } from "@/components/ui/badge";
import { listarFornecedores, normalizarFornecedor, formatDate, normalizeSearch, sanitizeNumeroNota, NUMERO_NOTA_MAX } from "@/lib/notas";

export const Route = createFileRoute("/_authenticated/canhotos")({
  head: () => ({
    meta: [
      { title: "Canhotos Retidos — NotaFiscal" },
      {
        name: "description",
        content:
          "Controle de fornecedores com canhoto retido, devolução pendente e pagamento do processo de descarga.",
      },
    ],
  }),
  component: CanhotosPage,
});

type Canhoto = {
  id: string;
  criado_por: string;
  fornecedor: string;
  numero_nota: string | null;
  data_retencao: string;
  devolucao_pendente: boolean;
  pagamento_pendente: boolean;
  valor: number | null;
  observacoes: string | null;
  status: "pendente" | "resolvido";
  resolvido_em: string | null;
  nota_id: string | null;
  created_at: string;
  updated_at: string;
};

type NotaLite = {
  id: string;
  fornecedor: string;
  numero_nota: string | null;
  data_emissao: string;
};

type FormState = {
  id?: string;
  fornecedor: string;
  numero_nota: string;
  data_retencao: string;
  devolucao_pendente: boolean;
  pagamento_pendente: boolean;
  valor: string;
  observacoes: string;
  nota_id: string;
};

const emptyForm = (): FormState => ({
  fornecedor: "",
  numero_nota: "",
  data_retencao: new Date().toISOString().slice(0, 10),
  devolucao_pendente: false,
  pagamento_pendente: false,
  valor: "",
  observacoes: "",
  nota_id: "",
});

function CanhotosPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"todos" | "pendente" | "resolvido">("todos");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const { data: fornecedores = [] } = useQuery({
    queryKey: ["fornecedores"],
    queryFn: listarFornecedores,
    staleTime: 60_000,
  });

  const { data: canhotos = [], isLoading } = useQuery<Canhoto[]>({
    queryKey: ["canhotos"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("canhotos_retidos")
        .select("*")
        .order("data_retencao", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Canhoto[];
    },
  });

  const { data: notas = [] } = useQuery<NotaLite[]>({
    queryKey: ["notas", "lite"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("notas_fiscais")
        .select("id, fornecedor, numero_nota, data_emissao")
        .order("data_emissao", { ascending: false })
        .limit(500);
      if (error) throw error;
      return (data ?? []) as NotaLite[];
    },
    staleTime: 60_000,
  });

  const notasById = useMemo(() => {
    const m = new Map<string, NotaLite>();
    for (const n of notas) m.set(n.id, n);
    return m;
  }, [notas]);

  const notasParaVincular = useMemo(() => {
    if (!form.fornecedor.trim()) return notas;
    const key = normalizarFornecedor(form.fornecedor);
    const mesmoFornecedor = notas.filter(
      (n) => normalizarFornecedor(n.fornecedor) === key,
    );
    return mesmoFornecedor.length > 0 ? mesmoFornecedor : notas;
  }, [notas, form.fornecedor]);

  const filtered = useMemo(() => {
    const q = normalizeSearch(search);
    return canhotos.filter((c) => {
      if (statusFilter !== "todos" && c.status !== statusFilter) return false;
      if (!q) return true;
      const hay = [c.fornecedor, c.numero_nota, c.observacoes].map(normalizeSearch).join(" ");
      return hay.includes(q);
    });
  }, [canhotos, search, statusFilter]);

  const stats = useMemo(() => {
    const pendentes = canhotos.filter((c) => c.status === "pendente");
    return {
      total: canhotos.length,
      pendentes: pendentes.length,
      devolucao: pendentes.filter((c) => c.devolucao_pendente).length,
      pagamento: pendentes.filter((c) => c.pagamento_pendente).length,
    };
  }, [canhotos]);

  const openNew = () => {
    setForm(emptyForm());
    setDialogOpen(true);
  };

  const openEdit = (c: Canhoto) => {
    setForm({
      id: c.id,
      fornecedor: c.fornecedor,
      numero_nota: c.numero_nota ?? "",
      data_retencao: c.data_retencao,
      devolucao_pendente: c.devolucao_pendente,
      pagamento_pendente: c.pagamento_pendente,
      valor: c.valor != null ? String(c.valor) : "",
      observacoes: c.observacoes ?? "",
      nota_id: c.nota_id ?? "",
    });
    setDialogOpen(true);
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.fornecedor.trim()) {
      toast.error("Informe o fornecedor");
      return;
    }
    setSaving(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id;
      if (!userId) throw new Error("Sessão expirada");

      const canonical =
        fornecedores.find(
          (f) => normalizarFornecedor(f) === normalizarFornecedor(form.fornecedor),
        ) ?? form.fornecedor.trim().replace(/\s+/g, " ");

      const valorNum = form.valor.trim() ? Number(form.valor.replace(",", ".")) : null;
      if (valorNum != null && Number.isNaN(valorNum)) {
        toast.error("Valor inválido");
        setSaving(false);
        return;
      }

      const payload = {
        fornecedor: canonical,
        numero_nota: form.numero_nota.trim() || null,
        data_retencao: form.data_retencao,
        devolucao_pendente: form.devolucao_pendente,
        pagamento_pendente: form.pagamento_pendente,
        valor: valorNum,
        observacoes: form.observacoes.trim() || null,
        nota_id: form.nota_id || null,
      };

      if (form.id) {
        const { error } = await supabase
          .from("canhotos_retidos")
          .update(payload)
          .eq("id", form.id);
        if (error) throw error;
        toast.success("Canhoto atualizado");
      } else {
        const { error } = await supabase
          .from("canhotos_retidos")
          .insert({ ...payload, criado_por: userId });
        if (error) throw error;
        toast.success("Canhoto cadastrado");
      }
      qc.invalidateQueries({ queryKey: ["canhotos"] });
      setDialogOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao salvar");
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (c: Canhoto) => {
    const novo = c.status === "pendente" ? "resolvido" : "pendente";
    const { error } = await supabase
      .from("canhotos_retidos")
      .update({
        status: novo,
        resolvido_em: novo === "resolvido" ? new Date().toISOString() : null,
      })
      .eq("id", c.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(novo === "resolvido" ? "Marcado como resolvido" : "Reaberto");
    qc.invalidateQueries({ queryKey: ["canhotos"] });
  };

  const confirmDelete = async () => {
    if (!deleteId) return;
    const { error } = await supabase.from("canhotos_retidos").delete().eq("id", deleteId);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Canhoto removido");
    setDeleteId(null);
    qc.invalidateQueries({ queryKey: ["canhotos"] });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2">
            <Receipt className="h-7 w-7 text-primary" /> Canhotos Retidos
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Fornecedores com canhoto retido — controle de devolução pendente e pagamento do
            processo de descarga.
          </p>
        </div>
        <Button onClick={openNew} size="lg">
          <Plus className="h-4 w-4 mr-2" /> Novo canhoto
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total" value={stats.total} />
        <StatCard label="Pendentes" value={stats.pendentes} tone="warn" />
        <StatCard label="Com devolução" value={stats.devolucao} tone="info" />
        <StatCard label="Com pagamento" value={stats.pagamento} tone="info" />
      </div>

      <div className="rounded-xl border bg-card p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por fornecedor ou nº da nota…"
              className="pl-9"
            />
          </div>
          <div className="flex gap-1 rounded-lg border p-1 bg-muted/30">
            {(["todos", "pendente", "resolvido"] as const).map((s) => (
              <button
                key={s}
                onClick={() => setStatusFilter(s)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors ${
                  statusFilter === s
                    ? "bg-background shadow-sm text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        {isLoading ? (
          <div className="py-12 text-center text-muted-foreground">
            <Loader2 className="h-6 w-6 mx-auto animate-spin" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-muted-foreground">
            <Receipt className="h-10 w-10 mx-auto opacity-40 mb-2" />
            <p>Nenhum canhoto encontrado.</p>
          </div>
        ) : (
          <div className="overflow-x-auto -mx-4 sm:mx-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left border-b text-muted-foreground text-xs uppercase">
                  <th className="py-2 px-3 font-medium">Fornecedor</th>
                  <th className="py-2 px-3 font-medium">Nº Nota</th>
                  <th className="py-2 px-3 font-medium">Nota vinculada</th>
                  <th className="py-2 px-3 font-medium">Data</th>
                  <th className="py-2 px-3 font-medium">Pendências</th>
                  <th className="py-2 px-3 font-medium">Valor</th>
                  <th className="py-2 px-3 font-medium">Status</th>
                  <th className="py-2 px-3 font-medium text-right">Ações</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((c) => (
                  <tr key={c.id} className="border-b last:border-0 hover:bg-muted/30">
                    <td className="py-3 px-3 font-medium">{c.fornecedor}</td>
                    <td className="py-3 px-3 text-muted-foreground">{c.numero_nota ?? "—"}</td>
                    <td className="py-3 px-3">
                      {c.nota_id ? (
                        <Link
                          to="/notas/$id"
                          params={{ id: c.nota_id }}
                          className="inline-flex items-center gap-1 text-primary hover:underline text-xs"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          {notasById.get(c.nota_id)?.numero_nota ?? "abrir"}
                        </Link>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-muted-foreground">
                      {formatDate(c.data_retencao)}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex flex-wrap gap-1">
                        {c.devolucao_pendente && (
                          <Badge variant="secondary" className="text-[10px]">
                            Devolução
                          </Badge>
                        )}
                        {c.pagamento_pendente && (
                          <Badge variant="secondary" className="text-[10px]">
                            Pagamento
                          </Badge>
                        )}
                        {!c.devolucao_pendente && !c.pagamento_pendente && (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-muted-foreground">
                      {c.valor != null
                        ? c.valor.toLocaleString("pt-BR", {
                            style: "currency",
                            currency: "BRL",
                          })
                        : "—"}
                    </td>
                    <td className="py-3 px-3">
                      {c.status === "pendente" ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-600">
                          <AlertCircle className="h-3.5 w-3.5" /> Pendente
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Resolvido
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex justify-end gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => toggleStatus(c)}
                          title={c.status === "pendente" ? "Marcar resolvido" : "Reabrir"}
                          aria-label={c.status === "pendente" ? "Marcar canhoto como resolvido" : "Reabrir canhoto"}
                        >
                          {c.status === "pendente" ? (
                            <CheckCircle2 className="h-4 w-4" />
                          ) : (
                            <X className="h-4 w-4" />
                          )}
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => openEdit(c)} aria-label="Editar canhoto">
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setDeleteId(c.id)}
                          className="text-destructive hover:text-destructive"
                          aria-label="Excluir canhoto"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{form.id ? "Editar canhoto" : "Novo canhoto retido"}</DialogTitle>
            <DialogDescription>
              Registre fornecedores com canhoto retido e indique se há devolução ou pagamento
              pendente.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="c-forn">
                Fornecedor <span className="text-destructive">*</span>
              </Label>
              <Input
                id="c-forn"
                list="fornecedores-list-canhoto"
                value={form.fornecedor}
                onChange={(e) => setForm({ ...form, fornecedor: e.target.value })}
                onBlur={() => {
                  const match = fornecedores.find(
                    (f) => normalizarFornecedor(f) === normalizarFornecedor(form.fornecedor),
                  );
                  if (match && match !== form.fornecedor)
                    setForm((s) => ({ ...s, fornecedor: match }));
                }}
                placeholder="Ex: Distribuidora ABC Ltda"
                required
                maxLength={200}
                autoComplete="off"
              />
              <datalist id="fornecedores-list-canhoto">
                {fornecedores.map((f) => (
                  <option key={f} value={f} />
                ))}
              </datalist>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="c-num">Nº da nota</Label>
                <Input
                  id="c-num"
                  value={form.numero_nota}
                  onChange={(e) => setForm({ ...form, numero_nota: sanitizeNumeroNota(e.target.value) })}
                  maxLength={NUMERO_NOTA_MAX}
                  placeholder="Ex: 358400, NF-000123/01"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="c-data">Data da retenção</Label>
                <Input
                  id="c-data"
                  type="date"
                  value={form.data_retencao}
                  onChange={(e) => setForm({ ...form, data_retencao: e.target.value })}
                  required
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="c-nota">Nota fiscal vinculada (opcional)</Label>
              <Select
                value={form.nota_id || "none"}
                onValueChange={(v) => setForm({ ...form, nota_id: v === "none" ? "" : v })}
              >
                <SelectTrigger id="c-nota">
                  <SelectValue placeholder="Sem vínculo" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sem vínculo</SelectItem>
                  {notasParaVincular.map((n) => (
                    <SelectItem key={n.id} value={n.id}>
                      {(n.numero_nota ?? "s/nº")} — {n.fornecedor} ({formatDate(n.data_emissao)})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground">
                Vincule a uma devolução/nota já cadastrada para consolidar pendências e histórico.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="c-valor">Valor do processo (R$)</Label>
              <Input
                id="c-valor"
                inputMode="decimal"
                value={form.valor}
                onChange={(e) => setForm({ ...form, valor: e.target.value })}
                placeholder="Ex: 1250,00"
              />
            </div>
            <div className="space-y-2 rounded-lg border p-3 bg-muted/30">
              <div className="text-xs font-medium text-muted-foreground uppercase">
                Pendências
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <Checkbox
                  checked={form.devolucao_pendente}
                  onCheckedChange={(v) =>
                    setForm({ ...form, devolucao_pendente: v === true })
                  }
                />
                <span className="text-sm">Devolução pendente</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <Checkbox
                  checked={form.pagamento_pendente}
                  onCheckedChange={(v) =>
                    setForm({ ...form, pagamento_pendente: v === true })
                  }
                />
                <span className="text-sm">Pagamento do processo de descarga pendente</span>
              </label>
            </div>
            <div className="space-y-2">
              <Label htmlFor="c-obs">Observações</Label>
              <Textarea
                id="c-obs"
                value={form.observacoes}
                onChange={(e) => setForm({ ...form, observacoes: e.target.value })}
                rows={3}
                maxLength={2000}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setDialogOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" /> Salvando…
                  </>
                ) : form.id ? (
                  "Salvar alterações"
                ) : (
                  "Cadastrar"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteId} onOpenChange={(o) => !o && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover canhoto?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete}>Remover</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function StatCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone?: "warn" | "info";
}) {
  const toneClass =
    tone === "warn"
      ? "text-amber-600"
      : tone === "info"
        ? "text-primary"
        : "text-foreground";
  return (
    <div className="rounded-xl border bg-card p-5 shadow-sm">
      <div className="text-xs uppercase font-medium text-muted-foreground">{label}</div>
      <div className={`text-3xl font-bold mt-1 ${toneClass}`}>{value}</div>
    </div>
  );
}
