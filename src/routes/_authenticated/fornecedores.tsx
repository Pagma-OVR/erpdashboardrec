import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Search, Pencil, Trash2, Building2, X, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { Fornecedor } from "@/lib/notas";

export const Route = createFileRoute("/_authenticated/fornecedores")({
  head: () => ({ meta: [{ title: "Fornecedores — NotaFiscal ERP" }] }),
  component: FornecedoresPage,
});

const schema = z.object({
  nome: z.string().trim().min(1, "Informe o nome").max(200),
  cnpj: z.string().trim().max(20).optional(),
  contato: z.string().trim().max(120).optional(),
  email: z.string().trim().max(120).optional(),
  telefone: z.string().trim().max(30).optional(),
  observacoes: z.string().trim().max(500).optional(),
  ativo: z.boolean(),
});

function FornecedoresPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Fornecedor | null>(null);
  const [creating, setCreating] = useState(false);
  const [toDelete, setToDelete] = useState<Fornecedor | null>(null);

  const { data = [], isLoading } = useQuery({
    queryKey: ["fornecedores"],
    queryFn: async () => {
      const { data, error } = await supabase.from("fornecedores").select("*").order("nome");
      if (error) throw error;
      return (data ?? []) as Fornecedor[];
    },
  });

  const filtered = useMemo(() => {
    const s = search.trim().toLowerCase();
    if (!s) return data;
    return data.filter((f) => f.nome.toLowerCase().includes(s) || (f.cnpj ?? "").toLowerCase().includes(s));
  }, [data, search]);

  const del = async () => {
    if (!toDelete) return;
    const { error } = await supabase.from("fornecedores").delete().eq("id", toDelete.id);
    if (error) return toast.error(error.message);
    toast.success("Fornecedor excluído");
    qc.invalidateQueries({ queryKey: ["fornecedores"] });
    setToDelete(null);
  };

  return (
    <div className="space-y-5">
      <header className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Fornecedores</h1>
          <p className="text-sm text-muted-foreground mt-1">{filtered.length} cadastrados</p>
        </div>
        <Button size="sm" onClick={() => setCreating(true)}><Plus className="h-4 w-4 mr-1.5" />Novo fornecedor</Button>
      </header>

      <div className="rounded-xl border bg-card shadow-sm">
        <div className="p-4 border-b">
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input className="pl-9" placeholder="Buscar por nome ou CNPJ…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="text-left px-4 py-3 font-semibold">Nome</th>
                <th className="text-left px-3 py-3 font-semibold">CNPJ</th>
                <th className="text-left px-3 py-3 font-semibold">Contato</th>
                <th className="text-left px-3 py-3 font-semibold">E-mail</th>
                <th className="text-left px-3 py-3 font-semibold">Telefone</th>
                <th className="text-left px-3 py-3 font-semibold">Status</th>
                <th className="text-right px-4 py-3 font-semibold">Ações</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={7} className="px-4 py-12 text-center text-muted-foreground">Carregando…</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-16 text-center">
                  <Building2 className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
                  <p className="text-muted-foreground">Nenhum fornecedor cadastrado.</p>
                </td></tr>
              ) : filtered.map((f) => (
                <tr key={f.id} className="border-t hover:bg-accent/30">
                  <td className="px-4 py-2.5 font-medium">{f.nome}</td>
                  <td className="px-3 py-2.5 text-muted-foreground tabular-nums">{f.cnpj ?? "—"}</td>
                  <td className="px-3 py-2.5 text-muted-foreground">{f.contato ?? "—"}</td>
                  <td className="px-3 py-2.5 text-muted-foreground truncate max-w-[180px]">{f.email ?? "—"}</td>
                  <td className="px-3 py-2.5 text-muted-foreground">{f.telefone ?? "—"}</td>
                  <td className="px-3 py-2.5">
                    {f.ativo
                      ? <span className="inline-flex items-center gap-1.5 rounded-full border bg-emerald-100 text-emerald-800 border-emerald-200 px-2.5 py-0.5 text-xs font-medium"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />Ativo</span>
                      : <span className="inline-flex items-center gap-1.5 rounded-full border bg-slate-100 text-slate-700 border-slate-200 px-2.5 py-0.5 text-xs font-medium"><span className="h-1.5 w-1.5 rounded-full bg-slate-400" />Inativo</span>}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <button onClick={() => setEditing(f)} className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground" aria-label="Editar"><Pencil className="h-4 w-4" /></button>
                    <button onClick={() => setToDelete(f)} className="inline-flex h-8 w-8 items-center justify-center rounded-md text-destructive hover:bg-destructive/10" aria-label="Excluir"><Trash2 className="h-4 w-4" /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <FornecedorDialog open={creating} onOpenChange={setCreating} />
      <FornecedorDialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)} initial={editing ?? undefined} />

      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir fornecedor?</AlertDialogTitle>
            <AlertDialogDescription>As notas fiscais associadas continuarão existindo.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={del} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function FornecedorDialog({ open, onOpenChange, initial }: { open: boolean; onOpenChange: (o: boolean) => void; initial?: Fornecedor }) {
  const qc = useQueryClient();
  const [nome, setNome] = useState(initial?.nome ?? "");
  const [cnpj, setCnpj] = useState(initial?.cnpj ?? "");
  const [contato, setContato] = useState(initial?.contato ?? "");
  const [email, setEmail] = useState(initial?.email ?? "");
  const [telefone, setTelefone] = useState(initial?.telefone ?? "");
  const [obs, setObs] = useState(initial?.observacoes ?? "");
  const [ativo, setAtivo] = useState(initial?.ativo ?? true);
  const [saving, setSaving] = useState(false);

  // reset when reopens
  useMemo(() => {
    if (open) {
      setNome(initial?.nome ?? ""); setCnpj(initial?.cnpj ?? ""); setContato(initial?.contato ?? "");
      setEmail(initial?.email ?? ""); setTelefone(initial?.telefone ?? ""); setObs(initial?.observacoes ?? "");
      setAtivo(initial?.ativo ?? true);
    }
  }, [open, initial]);

  const salvar = async () => {
    const parsed = schema.safeParse({ nome, cnpj, contato, email, telefone, observacoes: obs, ativo });
    if (!parsed.success) return toast.error(parsed.error.issues[0]?.message ?? "Verifique");
    setSaving(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      const uid = u.user?.id;
      if (!uid) throw new Error("Sessão expirada");
      const payload = {
        nome: parsed.data.nome,
        cnpj: parsed.data.cnpj || null,
        contato: parsed.data.contato || null,
        email: parsed.data.email || null,
        telefone: parsed.data.telefone || null,
        observacoes: parsed.data.observacoes || null,
        ativo: parsed.data.ativo,
      };
      if (initial) {
        const { error } = await supabase.from("fornecedores").update(payload).eq("id", initial.id);
        if (error) throw error;
        toast.success("Fornecedor atualizado");
      } else {
        const { error } = await supabase.from("fornecedores").insert({ ...payload, criado_por: uid });
        if (error) throw error;
        toast.success("Fornecedor cadastrado");
      }
      qc.invalidateQueries({ queryKey: ["fornecedores"] });
      qc.invalidateQueries({ queryKey: ["fornecedores-nomes"] });
      onOpenChange(false);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Erro");
    } finally { setSaving(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>{initial ? "Editar fornecedor" : "Novo fornecedor"}</DialogTitle></DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2 space-y-1.5"><Label>Nome *</Label><Input value={nome} onChange={(e) => setNome(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>CNPJ</Label><Input value={cnpj} onChange={(e) => setCnpj(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>Contato</Label><Input value={contato} onChange={(e) => setContato(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>E-mail</Label><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>Telefone</Label><Input value={telefone} onChange={(e) => setTelefone(e.target.value)} /></div>
          <div className="sm:col-span-2 space-y-1.5"><Label>Observações</Label><Textarea value={obs} onChange={(e) => setObs(e.target.value)} rows={3} /></div>
          <div className="sm:col-span-2 flex items-center gap-2"><Switch checked={ativo} onCheckedChange={setAtivo} /><Label className="!m-0">Fornecedor ativo</Label></div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={salvar} disabled={saving}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Salvar"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
