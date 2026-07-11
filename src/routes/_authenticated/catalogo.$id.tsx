import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, Loader2, Package, Save, Trash2, Power, PowerOff } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  obterProduto,
  criarProduto,
  atualizarProduto,
  desativarProduto,
  reativarProduto,
  removerProduto,
  type ProdutoCatalogo,
} from "@/services/catalogo.service";

export const Route = createFileRoute("/_authenticated/catalogo/$id")({
  head: () => ({ meta: [{ title: "Produto — Catálogo" }] }),
  component: ProdutoDetailPage,
});

type Form = {
  descricao: string;
  sku: string;
  ean: string;
  dun: string;
  categoria: string;
  unidade: string;
  codigo_fornecedor_origem: string;
  nome_fornecedor_origem: string;
};

const emptyForm: Form = {
  descricao: "",
  sku: "",
  ean: "",
  dun: "",
  categoria: "",
  unidade: "",
  codigo_fornecedor_origem: "",
  nome_fornecedor_origem: "",
};

function ProdutoDetailPage() {
  const { id } = Route.useParams();
  const isNew = id === "novo";
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [form, setForm] = useState<Form>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);

  const { data: produto, isLoading } = useQuery<ProdutoCatalogo | null>({
    queryKey: ["catalogo", "produto", id],
    queryFn: () => (isNew ? Promise.resolve(null) : obterProduto(id)),
    enabled: !isNew,
  });

  useEffect(() => {
    if (produto) {
      setForm({
        descricao: produto.descricao,
        sku: produto.sku ?? "",
        ean: produto.ean ?? "",
        dun: produto.dun ?? "",
        categoria: produto.categoria ?? "",
        unidade: produto.unidade ?? "",
        codigo_fornecedor_origem: produto.codigo_fornecedor_origem ?? "",
        nome_fornecedor_origem: produto.nome_fornecedor_origem ?? "",
      });
    }
  }, [produto]);

  const onSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.descricao.trim()) return toast.error("Descrição é obrigatória");
    setSaving(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id;
      if (!userId) throw new Error("Sessão expirada");
      const payload = {
        descricao: form.descricao.trim(),
        sku: form.sku.trim() || null,
        ean: form.ean.trim() || null,
        dun: form.dun.trim() || null,
        categoria: form.categoria.trim() || null,
        unidade: form.unidade.trim() || null,
        codigo_fornecedor_origem: form.codigo_fornecedor_origem.trim() || null,
        nome_fornecedor_origem: form.nome_fornecedor_origem.trim() || null,
      };
      if (isNew) {
        const p = await criarProduto({ ...payload, criado_por: userId });
        toast.success("Produto cadastrado");
        qc.invalidateQueries({ queryKey: ["catalogo"] });
        navigate({ to: "/catalogo/$id", params: { id: p.id } });
      } else {
        await atualizarProduto(id, payload);
        toast.success("Alterações salvas");
        qc.invalidateQueries({ queryKey: ["catalogo"] });
        qc.invalidateQueries({ queryKey: ["catalogo", "produto", id] });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao salvar");
    } finally {
      setSaving(false);
    }
  };

  const onToggle = async () => {
    if (!produto) return;
    try {
      if (produto.ativo) await desativarProduto(id);
      else await reativarProduto(id);
      qc.invalidateQueries({ queryKey: ["catalogo"] });
      qc.invalidateQueries({ queryKey: ["catalogo", "produto", id] });
      toast.success(produto.ativo ? "Produto desativado" : "Produto reativado");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro");
    }
  };

  const onDelete = async () => {
    try {
      await removerProduto(id);
      toast.success("Produto removido");
      qc.invalidateQueries({ queryKey: ["catalogo"] });
      navigate({ to: "/catalogo" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro");
    }
  };

  if (!isNew && isLoading) {
    return (
      <div className="py-16 text-center text-muted-foreground">
        <Loader2 className="h-6 w-6 mx-auto animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <Button asChild variant="ghost" size="sm" className="mb-2">
          <Link to="/catalogo">
            <ArrowLeft className="h-4 w-4 mr-1" /> Voltar
          </Link>
        </Button>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2">
              <Package className="h-7 w-7 text-primary" />
              {isNew ? "Novo produto" : produto?.descricao ?? "Produto"}
            </h1>
            {produto && (
              <p className="text-sm text-muted-foreground mt-1">
                {produto.ativo ? "Ativo" : "Inativo"} · Criado em {new Date(produto.created_at).toLocaleDateString("pt-BR")}
              </p>
            )}
          </div>
          {!isNew && produto && (
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={onToggle}>
                {produto.ativo ? <><PowerOff className="h-4 w-4 mr-1" /> Desativar</> : <><Power className="h-4 w-4 mr-1" /> Reativar</>}
              </Button>
              <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={() => setConfirmDel(true)}>
                <Trash2 className="h-4 w-4 mr-1" /> Remover
              </Button>
            </div>
          )}
        </div>
      </div>

      <form onSubmit={onSave} className="space-y-5 rounded-xl border bg-card p-5 sm:p-6 shadow-sm">
        <div className="space-y-2">
          <Label htmlFor="p-desc">Descrição <span className="text-destructive">*</span></Label>
          <Input id="p-desc" value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} required maxLength={200} />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="p-sku">SKU</Label>
            <Input id="p-sku" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="p-ean">EAN</Label>
            <Input id="p-ean" value={form.ean} onChange={(e) => setForm({ ...form, ean: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="p-dun">DUN</Label>
            <Input id="p-dun" value={form.dun} onChange={(e) => setForm({ ...form, dun: e.target.value })} />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="p-cat">Categoria</Label>
            <Input id="p-cat" value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="p-un">Unidade</Label>
            <Input id="p-un" value={form.unidade} onChange={(e) => setForm({ ...form, unidade: e.target.value })} placeholder="ex: UN, CX, KG" />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="p-cf">Código do fornecedor (origem)</Label>
            <Input id="p-cf" value={form.codigo_fornecedor_origem} onChange={(e) => setForm({ ...form, codigo_fornecedor_origem: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="p-nf">Nome do fornecedor (origem)</Label>
            <Input id="p-nf" value={form.nome_fornecedor_origem} onChange={(e) => setForm({ ...form, nome_fornecedor_origem: e.target.value })} />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button asChild type="button" variant="ghost">
            <Link to="/catalogo">Cancelar</Link>
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Salvando…</> : <><Save className="h-4 w-4 mr-2" /> {isNew ? "Cadastrar" : "Salvar"}</>}
          </Button>
        </div>
      </form>

      <AlertDialog open={confirmDel} onOpenChange={setConfirmDel}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover este produto?</AlertDialogTitle>
            <AlertDialogDescription>
              Se preferir preservar o histórico, desative o produto em vez de removê-lo.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={onDelete}>Remover</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
