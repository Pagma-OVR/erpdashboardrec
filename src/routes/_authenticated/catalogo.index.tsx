import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Package, Plus, Search, Loader2, ArrowRight, RefreshCcw, PowerOff, ChevronLeft, ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { listarProdutos, type ProdutoCatalogo } from "@/services/catalogo.service";
import { normalizeSearch } from "@/lib/notas";

export const Route = createFileRoute("/_authenticated/catalogo/")({
  head: () => ({
    meta: [
      { title: "Catálogo de Produtos — NotaFiscal" },
      { name: "description", content: "Base oficial de produtos usada por todos os módulos do sistema." },
    ],
  }),
  component: CatalogoPage,
});

function CatalogoPage() {
  const [search, setSearch] = useState("");
  const [ativo, setAtivo] = useState<"ativos" | "inativos" | "todos">("ativos");
  const [categoria, setCategoria] = useState<string>("todos");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);

  const { data: produtos = [], isLoading } = useQuery<ProdutoCatalogo[]>({
    queryKey: ["catalogo", "produtos"],
    queryFn: () => listarProdutos({}),
  });

  const categorias = useMemo(() => {
    const s = new Set<string>();
    for (const p of produtos) if (p.categoria) s.add(p.categoria);
    return Array.from(s).sort();
  }, [produtos]);

  const filtered = useMemo(() => {
    const q = normalizeSearch(search);
    return produtos.filter((p) => {
      if (ativo === "ativos" && !p.ativo) return false;
      if (ativo === "inativos" && p.ativo) return false;
      if (categoria !== "todos" && p.categoria !== categoria) return false;
      if (!q) return true;
      const hay = [p.descricao, p.sku, p.ean, p.dun, p.categoria, p.nome_fornecedor_origem]
        .map(normalizeSearch)
        .join(" ");
      return hay.includes(q);
    });
  }, [produtos, search, ativo, categoria]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const paginated = useMemo(
    () => filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [filtered, currentPage, pageSize],
  );

  // Reset page when filters/pageSize change
  const filtersKey = `${search}|${ativo}|${categoria}|${pageSize}`;
  const lastKey = useRef(filtersKey);
  if (lastKey.current !== filtersKey) {
    lastKey.current = filtersKey;
    if (page !== 1) setPage(1);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2">
            <Package className="h-7 w-7 text-primary" /> Catálogo de Produtos
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Fonte oficial de consulta de produtos — usada em toda a aplicação.
          </p>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="outline" size="lg">
            <Link to="/catalogo/sincronizar">
              <RefreshCcw className="h-4 w-4 mr-2" /> Sincronizar
            </Link>
          </Button>
          <Button asChild size="lg">
            <Link to="/catalogo/$id" params={{ id: "novo" }}>
              <Plus className="h-4 w-4 mr-2" /> Novo produto
            </Link>
          </Button>
        </div>
      </div>

      <div className="rounded-xl border bg-card p-4 sm:p-5 shadow-sm space-y-4">
        <div className="grid gap-3 md:grid-cols-4">
          <div className="relative md:col-span-2">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por SKU, EAN, DUN ou descrição…"
              className="pl-9"
            />
          </div>
          <Select value={ativo} onValueChange={(v) => setAtivo(v as typeof ativo)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ativos">Somente ativos</SelectItem>
              <SelectItem value="inativos">Somente inativos</SelectItem>
              <SelectItem value="todos">Todos</SelectItem>
            </SelectContent>
          </Select>
          <Select value={categoria} onValueChange={setCategoria}>
            <SelectTrigger><SelectValue placeholder="Categoria" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todas as categorias</SelectItem>
              {categorias.map((c) => (
                <SelectItem key={c} value={c}>{c}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {isLoading ? (
          <div className="py-12 text-center text-muted-foreground">
            <Loader2 className="h-6 w-6 mx-auto animate-spin" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-muted-foreground">
            <Package className="h-10 w-10 mx-auto opacity-40 mb-2" />
            <p>Nenhum produto encontrado.</p>
            <p className="text-xs mt-1">Cadastre um produto manualmente ou sincronize com uma origem.</p>
          </div>
        ) : (
          <div className="overflow-x-auto -mx-4 sm:mx-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left border-b text-muted-foreground text-xs uppercase">
                  <th className="py-2 px-3 font-medium">Descrição</th>
                  <th className="py-2 px-3 font-medium">SKU</th>
                  <th className="py-2 px-3 font-medium">EAN</th>
                  <th className="py-2 px-3 font-medium">Categoria</th>
                  <th className="py-2 px-3 font-medium">Fornecedor origem</th>
                  <th className="py-2 px-3 font-medium">Status</th>
                  <th className="py-2 px-3 font-medium text-right">Ações</th>
                </tr>
              </thead>
              <tbody>
                {paginated.map((p) => (
                  <tr key={p.id} className="border-b last:border-0 hover:bg-muted/30">
                    <td className="py-3 px-3 font-medium max-w-[280px]">
                      <div className="truncate" title={p.descricao}>{p.descricao}</div>
                      {p.dun && <div className="text-[11px] text-muted-foreground">DUN {p.dun}</div>}
                    </td>
                    <td className="py-3 px-3 text-muted-foreground">{p.sku ?? "—"}</td>
                    <td className="py-3 px-3 text-muted-foreground">{p.ean ?? "—"}</td>
                    <td className="py-3 px-3 text-muted-foreground">{p.categoria ?? "—"}</td>
                    <td className="py-3 px-3 text-muted-foreground truncate max-w-[180px]">
                      {p.nome_fornecedor_origem ?? "—"}
                    </td>
                    <td className="py-3 px-3">
                      {p.ativo ? (
                        <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
                          Ativo
                        </span>
                      ) : (
                        <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-muted text-muted-foreground inline-flex items-center gap-1">
                          <PowerOff className="h-3 w-3" /> Inativo
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <Button asChild size="sm" variant="ghost">
                        <Link to="/catalogo/$id" params={{ id: p.id }}>
                          Abrir <ArrowRight className="h-3.5 w-3.5 ml-1" />
                        </Link>
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 mt-2 border-t">
              <div className="text-xs text-muted-foreground">
                Mostrando {(currentPage - 1) * pageSize + 1}
                –{Math.min(currentPage * pageSize, filtered.length)} de {filtered.length}
              </div>
              <div className="flex items-center gap-2">
                <Select value={String(pageSize)} onValueChange={(v) => setPageSize(Number(v))}>
                  <SelectTrigger className="h-8 w-[110px]"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {[25, 50, 100, 200].map((n) => (
                      <SelectItem key={n} value={String(n)}>{n} / página</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="text-xs text-muted-foreground min-w-[80px] text-center">
                  Página {currentPage} de {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
