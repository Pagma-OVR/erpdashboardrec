import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, Loader2, PackageX, Upload, X } from "lucide-react";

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
  criar,
  adicionarFoto,
  ORIGEM_LABEL,
  ORIGEM_ORDER,
  type AvariaOrigem,
} from "@/services/avarias.service";
import { listarFornecedores, normalizarFornecedor } from "@/lib/notas";

export const Route = createFileRoute("/_authenticated/avarias/nova")({
  head: () => ({
    meta: [{ title: "Nova avaria — NotaFiscal" }],
  }),
  component: NovaAvariaPage,
});

type Form = {
  fornecedor: string;
  produto: string;
  codigo: string;
  quantidade_total: string;
  quantidade_aproveitavel: string;
  quantidade_descarte: string;
  origem: AvariaOrigem;
  motivo: string;
  observacoes: string;
  responsavel: string;
};

const emptyForm = (): Form => ({
  fornecedor: "",
  produto: "",
  codigo: "",
  quantidade_total: "",
  quantidade_aproveitavel: "",
  quantidade_descarte: "",
  origem: "cd",
  motivo: "",
  observacoes: "",
  responsavel: "",
});

function NovaAvariaPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [form, setForm] = useState<Form>(emptyForm());
  const [files, setFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);

  const { data: fornecedores = [] } = useQuery({
    queryKey: ["fornecedores"],
    queryFn: listarFornecedores,
    staleTime: 60_000,
  });

  const onFileSelect = (list: FileList | null) => {
    if (!list) return;
    const arr = Array.from(list).filter((f) => f.size <= 20 * 1024 * 1024);
    if (arr.length !== list.length) toast.warning("Ignorados arquivos maiores que 20 MB");
    setFiles((prev) => [...prev, ...arr]);
  };

  const parseNum = (v: string): number => {
    if (!v.trim()) return 0;
    const n = Number(v.replace(",", "."));
    return Number.isFinite(n) ? n : 0;
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.fornecedor.trim()) return toast.error("Informe o fornecedor");
    if (!form.produto.trim()) return toast.error("Informe o produto");
    setSaving(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id;
      if (!userId) throw new Error("Sessão expirada");

      const canonical =
        fornecedores.find(
          (f) => normalizarFornecedor(f) === normalizarFornecedor(form.fornecedor),
        ) ?? form.fornecedor.trim().replace(/\s+/g, " ");

      const avaria = await criar({
        criado_por: userId,
        fornecedor: canonical,
        produto: form.produto.trim(),
        codigo: form.codigo.trim() || null,
        quantidade_total: parseNum(form.quantidade_total),
        quantidade_aproveitavel: parseNum(form.quantidade_aproveitavel),
        quantidade_descarte: parseNum(form.quantidade_descarte),
        origem: form.origem,
        motivo: form.motivo.trim() || null,
        observacoes: form.observacoes.trim() || null,
        responsavel: form.responsavel.trim() || null,
      });

      // upload das fotos, se houver
      for (const file of files) {
        try {
          await adicionarFoto({ avariaId: avaria.id, userId, file });
        } catch (err) {
          console.error(err);
          toast.error(`Falha ao enviar foto ${file.name}`);
        }
      }

      toast.success("Avaria registrada");
      qc.invalidateQueries({ queryKey: ["avarias"] });
      navigate({ to: "/avarias/$id", params: { id: avaria.id } });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao registrar");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <Button asChild variant="ghost" size="sm" className="mb-2">
          <Link to="/avarias">
            <ArrowLeft className="h-4 w-4 mr-1" /> Voltar
          </Link>
        </Button>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2">
          <PackageX className="h-7 w-7 text-primary" /> Nova avaria
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Registre um produto avariado. Apenas fornecedor e produto são obrigatórios.
        </p>
      </div>

      <form onSubmit={onSubmit} className="space-y-6 rounded-xl border bg-card p-5 sm:p-6 shadow-sm">
        {/* Fornecedor / produto */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="a-forn">
              Fornecedor <span className="text-destructive">*</span>
            </Label>
            <Input
              id="a-forn"
              list="avarias-fornecedores"
              value={form.fornecedor}
              onChange={(e) => setForm({ ...form, fornecedor: e.target.value })}
              onBlur={() => {
                const match = fornecedores.find(
                  (f) => normalizarFornecedor(f) === normalizarFornecedor(form.fornecedor),
                );
                if (match && match !== form.fornecedor) setForm((s) => ({ ...s, fornecedor: match }));
              }}
              required
              maxLength={200}
              placeholder="Selecione ou digite"
              autoComplete="off"
            />
            <datalist id="avarias-fornecedores">
              {fornecedores.map((f) => (
                <option key={f} value={f} />
              ))}
            </datalist>
          </div>

          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="a-prod">
              Produto <span className="text-destructive">*</span>
            </Label>
            <Input
              id="a-prod"
              value={form.produto}
              onChange={(e) => setForm({ ...form, produto: e.target.value })}
              required
              maxLength={200}
              placeholder="Ex: Detergente 500 ml"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="a-cod">Código interno / de barras</Label>
            <Input
              id="a-cod"
              value={form.codigo}
              onChange={(e) => setForm({ ...form, codigo: e.target.value })}
              maxLength={100}
              placeholder="Opcional"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="a-resp">Responsável pelo registro</Label>
            <Input
              id="a-resp"
              value={form.responsavel}
              onChange={(e) => setForm({ ...form, responsavel: e.target.value })}
              maxLength={120}
              placeholder="Ex: João"
            />
          </div>
        </div>

        {/* Quantidades */}
        <div className="rounded-lg border bg-muted/30 p-4 space-y-3">
          <div className="text-xs font-medium text-muted-foreground uppercase">Quantidades</div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="a-qt-total">Total recebida</Label>
              <Input
                id="a-qt-total"
                inputMode="decimal"
                value={form.quantidade_total}
                onChange={(e) => setForm({ ...form, quantidade_total: e.target.value })}
                placeholder="0"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="a-qt-ap">Aproveitável</Label>
              <Input
                id="a-qt-ap"
                inputMode="decimal"
                value={form.quantidade_aproveitavel}
                onChange={(e) => setForm({ ...form, quantidade_aproveitavel: e.target.value })}
                placeholder="0"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="a-qt-desc">Descarte</Label>
              <Input
                id="a-qt-desc"
                inputMode="decimal"
                value={form.quantidade_descarte}
                onChange={(e) => setForm({ ...form, quantidade_descarte: e.target.value })}
                placeholder="0"
              />
            </div>
          </div>
        </div>

        {/* Origem / motivo */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label>Origem da avaria</Label>
            <Select
              value={form.origem}
              onValueChange={(v) => setForm({ ...form, origem: v as AvariaOrigem })}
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
          </div>
          <div className="space-y-2">
            <Label htmlFor="a-motivo">Motivo</Label>
            <Input
              id="a-motivo"
              value={form.motivo}
              onChange={(e) => setForm({ ...form, motivo: e.target.value })}
              placeholder="Ex: Embalagem violada"
              maxLength={200}
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="a-obs">Observações</Label>
          <Textarea
            id="a-obs"
            value={form.observacoes}
            onChange={(e) => setForm({ ...form, observacoes: e.target.value })}
            rows={3}
            maxLength={2000}
          />
        </div>

        {/* Fotos */}
        <div className="space-y-2">
          <Label>Fotos do produto (opcional)</Label>
          <label
            htmlFor="a-fotos"
            className="flex items-center justify-center gap-2 h-24 rounded-lg border border-dashed cursor-pointer hover:bg-muted/40 text-sm text-muted-foreground"
          >
            <Upload className="h-4 w-4" />
            Clique para adicionar fotos
          </label>
          <input
            id="a-fotos"
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => onFileSelect(e.target.files)}
          />
          {files.length > 0 && (
            <ul className="grid gap-2 grid-cols-2 sm:grid-cols-3 mt-2">
              {files.map((f, i) => (
                <li
                  key={i}
                  className="flex items-center gap-2 rounded border p-2 text-xs bg-background"
                >
                  <span className="truncate flex-1" title={f.name}>
                    {f.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => setFiles(files.filter((_, ix) => ix !== i))}
                    className="p-1 hover:text-destructive"
                    aria-label="Remover"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button asChild type="button" variant="ghost">
            <Link to="/avarias">Cancelar</Link>
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" /> Salvando…
              </>
            ) : (
              "Registrar avaria"
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}
