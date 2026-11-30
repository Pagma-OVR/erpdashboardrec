/**
 * Camada de serviços — encapsula regras de negócio e acesso a dados.
 *
 * Objetivo: manter os componentes de UI focados em apresentação, com toda a
 * lógica de persistência, validação e integrações centralizada aqui.
 *
 * Cada módulo expõe funções puras (sem estado React) que podem ser
 * consumidas por hooks (`useQuery`/`useMutation`) ou por outros serviços.
 * Isso facilita testes, permite trocar a implementação (Supabase, REST, mock)
 * e prepara o sistema para funcionalidades futuras (pagamentos, relatórios,
 * auditoria e múltiplas empresas) sem alterar a interface atual.
 */
export * as fornecedoresService from "./fornecedores.service";
export * as notasService from "./notas.service";
export * as canhotosService from "./canhotos.service";
export * as pagamentosService from "./pagamentos.service";
export * as empresasService from "./empresas.service";
export * as auditoriaService from "./auditoria.service";
export * as cargasService from "./cargas.service";
export * as notasDevolucaoService from "./notas-devolucao.service";
export * as indicadoresService from "./indicadores.service";
export * as usuariosService from "./usuarios.service";
export * as storageService from "./storage.service";
export { formatDate, formatDateTime, formatMoney } from "./format";
