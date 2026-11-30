export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      auditoria: {
        Row: {
          acao: string
          ator: string | null
          created_at: string
          dados_antes: Json | null
          dados_depois: Json | null
          empresa_id: string | null
          entidade: string
          entidade_id: string | null
          id: string
        }
        Insert: {
          acao: string
          ator?: string | null
          created_at?: string
          dados_antes?: Json | null
          dados_depois?: Json | null
          empresa_id?: string | null
          entidade: string
          entidade_id?: string | null
          id?: string
        }
        Update: {
          acao?: string
          ator?: string | null
          created_at?: string
          dados_antes?: Json | null
          dados_depois?: Json | null
          empresa_id?: string | null
          entidade?: string
          entidade_id?: string | null
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "auditoria_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      avaria_fotos: {
        Row: {
          avaria_id: string
          created_at: string
          criado_por: string
          id: string
          nome: string
          path: string
        }
        Insert: {
          avaria_id: string
          created_at?: string
          criado_por: string
          id?: string
          nome: string
          path: string
        }
        Update: {
          avaria_id?: string
          created_at?: string
          criado_por?: string
          id?: string
          nome?: string
          path?: string
        }
        Relationships: [
          {
            foreignKeyName: "avaria_fotos_avaria_id_fkey"
            columns: ["avaria_id"]
            isOneToOne: false
            referencedRelation: "avarias"
            referencedColumns: ["id"]
          },
        ]
      }
      avaria_historico: {
        Row: {
          acao: string
          avaria_id: string
          campo: string | null
          created_at: string
          criado_por: string
          id: string
          valor_anterior: string | null
          valor_novo: string | null
        }
        Insert: {
          acao: string
          avaria_id: string
          campo?: string | null
          created_at?: string
          criado_por: string
          id?: string
          valor_anterior?: string | null
          valor_novo?: string | null
        }
        Update: {
          acao?: string
          avaria_id?: string
          campo?: string | null
          created_at?: string
          criado_por?: string
          id?: string
          valor_anterior?: string | null
          valor_novo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "avaria_historico_avaria_id_fkey"
            columns: ["avaria_id"]
            isOneToOne: false
            referencedRelation: "avarias"
            referencedColumns: ["id"]
          },
        ]
      }
      avarias: {
        Row: {
          canhoto_id: string | null
          categoria: string | null
          codigo: string | null
          created_at: string
          criado_por: string
          data_registro: string
          destino_previsto: Database["public"]["Enums"]["avaria_destino"]
          dun: string | null
          ean: string | null
          finalizada_em: string | null
          fornecedor: string
          fornecedor_id: string | null
          id: string
          lote_id: string | null
          motivo: string | null
          nota_id: string | null
          observacoes: string | null
          origem: Database["public"]["Enums"]["avaria_origem"]
          pagamento_id: string | null
          produto: string
          produto_id: string | null
          quantidade_aproveitavel: number
          quantidade_descarte: number
          quantidade_total: number
          responsavel: string | null
          sku: string | null
          status: Database["public"]["Enums"]["avaria_status"]
          ultima_movimentacao: string
          updated_at: string
        }
        Insert: {
          canhoto_id?: string | null
          categoria?: string | null
          codigo?: string | null
          created_at?: string
          criado_por: string
          data_registro?: string
          destino_previsto?: Database["public"]["Enums"]["avaria_destino"]
          dun?: string | null
          ean?: string | null
          finalizada_em?: string | null
          fornecedor: string
          fornecedor_id?: string | null
          id?: string
          lote_id?: string | null
          motivo?: string | null
          nota_id?: string | null
          observacoes?: string | null
          origem?: Database["public"]["Enums"]["avaria_origem"]
          pagamento_id?: string | null
          produto: string
          produto_id?: string | null
          quantidade_aproveitavel?: number
          quantidade_descarte?: number
          quantidade_total?: number
          responsavel?: string | null
          sku?: string | null
          status?: Database["public"]["Enums"]["avaria_status"]
          ultima_movimentacao?: string
          updated_at?: string
        }
        Update: {
          canhoto_id?: string | null
          categoria?: string | null
          codigo?: string | null
          created_at?: string
          criado_por?: string
          data_registro?: string
          destino_previsto?: Database["public"]["Enums"]["avaria_destino"]
          dun?: string | null
          ean?: string | null
          finalizada_em?: string | null
          fornecedor?: string
          fornecedor_id?: string | null
          id?: string
          lote_id?: string | null
          motivo?: string | null
          nota_id?: string | null
          observacoes?: string | null
          origem?: Database["public"]["Enums"]["avaria_origem"]
          pagamento_id?: string | null
          produto?: string
          produto_id?: string | null
          quantidade_aproveitavel?: number
          quantidade_descarte?: number
          quantidade_total?: number
          responsavel?: string | null
          sku?: string | null
          status?: Database["public"]["Enums"]["avaria_status"]
          ultima_movimentacao?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "avarias_canhoto_id_fkey"
            columns: ["canhoto_id"]
            isOneToOne: false
            referencedRelation: "canhotos_retidos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "avarias_fornecedor_id_fkey"
            columns: ["fornecedor_id"]
            isOneToOne: false
            referencedRelation: "fornecedores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "avarias_nota_id_fkey"
            columns: ["nota_id"]
            isOneToOne: false
            referencedRelation: "notas_fiscais"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "avarias_pagamento_id_fkey"
            columns: ["pagamento_id"]
            isOneToOne: false
            referencedRelation: "pagamentos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "avarias_produto_id_fkey"
            columns: ["produto_id"]
            isOneToOne: false
            referencedRelation: "produtos_catalogo"
            referencedColumns: ["id"]
          },
        ]
      }
      canhotos_retidos: {
        Row: {
          created_at: string
          criado_por: string
          data_retencao: string
          devolucao_pendente: boolean
          empresa_id: string | null
          fornecedor: string
          fornecedor_id: string | null
          id: string
          nota_id: string | null
          numero_nota: string | null
          observacoes: string | null
          pagamento_pendente: boolean
          resolvido_em: string | null
          status: string
          updated_at: string
          valor: number | null
        }
        Insert: {
          created_at?: string
          criado_por: string
          data_retencao?: string
          devolucao_pendente?: boolean
          empresa_id?: string | null
          fornecedor: string
          fornecedor_id?: string | null
          id?: string
          nota_id?: string | null
          numero_nota?: string | null
          observacoes?: string | null
          pagamento_pendente?: boolean
          resolvido_em?: string | null
          status?: string
          updated_at?: string
          valor?: number | null
        }
        Update: {
          created_at?: string
          criado_por?: string
          data_retencao?: string
          devolucao_pendente?: boolean
          empresa_id?: string | null
          fornecedor?: string
          fornecedor_id?: string | null
          id?: string
          nota_id?: string | null
          numero_nota?: string | null
          observacoes?: string | null
          pagamento_pendente?: boolean
          resolvido_em?: string | null
          status?: string
          updated_at?: string
          valor?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "canhotos_retidos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "canhotos_retidos_fornecedor_id_fkey"
            columns: ["fornecedor_id"]
            isOneToOne: false
            referencedRelation: "fornecedores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "canhotos_retidos_nota_id_fkey"
            columns: ["nota_id"]
            isOneToOne: false
            referencedRelation: "notas_fiscais"
            referencedColumns: ["id"]
          },
        ]
      }
      carga_eventos: {
        Row: {
          carga_id: string
          created_at: string
          criado_por: string
          id: string
          status_anterior: Database["public"]["Enums"]["carga_status"] | null
          status_novo: Database["public"]["Enums"]["carga_status"]
        }
        Insert: {
          carga_id: string
          created_at?: string
          criado_por: string
          id?: string
          status_anterior?: Database["public"]["Enums"]["carga_status"] | null
          status_novo: Database["public"]["Enums"]["carga_status"]
        }
        Update: {
          carga_id?: string
          created_at?: string
          criado_por?: string
          id?: string
          status_anterior?: Database["public"]["Enums"]["carga_status"] | null
          status_novo?: Database["public"]["Enums"]["carga_status"]
        }
        Relationships: [
          {
            foreignKeyName: "carga_eventos_carga_id_fkey"
            columns: ["carga_id"]
            isOneToOne: false
            referencedRelation: "cargas"
            referencedColumns: ["id"]
          },
        ]
      }
      cargas: {
        Row: {
          chegada_em: string
          conferencia_fim_em: string | null
          conferencia_inicio_em: string | null
          conferente: string | null
          created_at: string
          criado_por: string
          doca: string | null
          fornecedor: string
          fornecedor_id: string | null
          id: string
          liberacao_doca_em: string | null
          motorista: string | null
          observacoes: string | null
          peso: number | null
          placa: string | null
          saida_em: string | null
          status: Database["public"]["Enums"]["carga_status"]
          tipo_veiculo: string | null
          transportadora: string | null
          triagem_inicio_em: string | null
          updated_at: string
          volumes: number | null
        }
        Insert: {
          chegada_em?: string
          conferencia_fim_em?: string | null
          conferencia_inicio_em?: string | null
          conferente?: string | null
          created_at?: string
          criado_por?: string
          doca?: string | null
          fornecedor: string
          fornecedor_id?: string | null
          id?: string
          liberacao_doca_em?: string | null
          motorista?: string | null
          observacoes?: string | null
          peso?: number | null
          placa?: string | null
          saida_em?: string | null
          status?: Database["public"]["Enums"]["carga_status"]
          tipo_veiculo?: string | null
          transportadora?: string | null
          triagem_inicio_em?: string | null
          updated_at?: string
          volumes?: number | null
        }
        Update: {
          chegada_em?: string
          conferencia_fim_em?: string | null
          conferencia_inicio_em?: string | null
          conferente?: string | null
          created_at?: string
          criado_por?: string
          doca?: string | null
          fornecedor?: string
          fornecedor_id?: string | null
          id?: string
          liberacao_doca_em?: string | null
          motorista?: string | null
          observacoes?: string | null
          peso?: number | null
          placa?: string | null
          saida_em?: string | null
          status?: Database["public"]["Enums"]["carga_status"]
          tipo_veiculo?: string | null
          transportadora?: string | null
          triagem_inicio_em?: string | null
          updated_at?: string
          volumes?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "cargas_fornecedor_id_fkey"
            columns: ["fornecedor_id"]
            isOneToOne: false
            referencedRelation: "fornecedores"
            referencedColumns: ["id"]
          },
        ]
      }
      configuracoes_lista: {
        Row: {
          created_at: string
          criado_por: string
          id: string
          tipo: string
          valor: string
        }
        Insert: {
          created_at?: string
          criado_por: string
          id?: string
          tipo: string
          valor: string
        }
        Update: {
          created_at?: string
          criado_por?: string
          id?: string
          tipo?: string
          valor?: string
        }
        Relationships: []
      }
      devolucao_fotos: {
        Row: {
          created_at: string
          criado_por: string
          devolucao_id: string
          id: string
          nome: string | null
          path: string
        }
        Insert: {
          created_at?: string
          criado_por?: string
          devolucao_id: string
          id?: string
          nome?: string | null
          path: string
        }
        Update: {
          created_at?: string
          criado_por?: string
          devolucao_id?: string
          id?: string
          nome?: string | null
          path?: string
        }
        Relationships: [
          {
            foreignKeyName: "devolucao_fotos_devolucao_id_fkey"
            columns: ["devolucao_id"]
            isOneToOne: false
            referencedRelation: "devolucoes"
            referencedColumns: ["id"]
          },
        ]
      }
      devolucao_itens: {
        Row: {
          created_at: string
          criado_por: string
          descricao: string
          devolucao_id: string
          ean: string | null
          id: string
          produto_id: string | null
          quantidade: number
          sku: string | null
        }
        Insert: {
          created_at?: string
          criado_por?: string
          descricao: string
          devolucao_id: string
          ean?: string | null
          id?: string
          produto_id?: string | null
          quantidade?: number
          sku?: string | null
        }
        Update: {
          created_at?: string
          criado_por?: string
          descricao?: string
          devolucao_id?: string
          ean?: string | null
          id?: string
          produto_id?: string | null
          quantidade?: number
          sku?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "devolucao_itens_devolucao_id_fkey"
            columns: ["devolucao_id"]
            isOneToOne: false
            referencedRelation: "devolucoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "devolucao_itens_produto_id_fkey"
            columns: ["produto_id"]
            isOneToOne: false
            referencedRelation: "produtos_catalogo"
            referencedColumns: ["id"]
          },
        ]
      }
      devolucoes: {
        Row: {
          carga_id: string
          created_at: string
          criado_por: string
          id: string
          motivo: Database["public"]["Enums"]["devolucao_motivo"]
          nota_id: string | null
          observacoes: string | null
          tipo: Database["public"]["Enums"]["devolucao_tipo"]
          valor: number | null
        }
        Insert: {
          carga_id: string
          created_at?: string
          criado_por?: string
          id?: string
          motivo: Database["public"]["Enums"]["devolucao_motivo"]
          nota_id?: string | null
          observacoes?: string | null
          tipo?: Database["public"]["Enums"]["devolucao_tipo"]
          valor?: number | null
        }
        Update: {
          carga_id?: string
          created_at?: string
          criado_por?: string
          id?: string
          motivo?: Database["public"]["Enums"]["devolucao_motivo"]
          nota_id?: string | null
          observacoes?: string | null
          tipo?: Database["public"]["Enums"]["devolucao_tipo"]
          valor?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "devolucoes_carga_id_fkey"
            columns: ["carga_id"]
            isOneToOne: false
            referencedRelation: "cargas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "devolucoes_nota_id_fkey"
            columns: ["nota_id"]
            isOneToOne: false
            referencedRelation: "notas_fiscais"
            referencedColumns: ["id"]
          },
        ]
      }
      empresas: {
        Row: {
          ativo: boolean
          cnpj: string | null
          created_at: string
          criado_por: string
          id: string
          nome: string
          updated_at: string
        }
        Insert: {
          ativo?: boolean
          cnpj?: string | null
          created_at?: string
          criado_por: string
          id?: string
          nome: string
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          cnpj?: string | null
          created_at?: string
          criado_por?: string
          id?: string
          nome?: string
          updated_at?: string
        }
        Relationships: []
      }
      fornecedores: {
        Row: {
          ativo: boolean
          cnpj: string | null
          contato: string | null
          created_at: string
          criado_por: string
          email: string | null
          empresa_id: string | null
          id: string
          nome: string
          observacoes: string | null
          telefone: string | null
          updated_at: string
        }
        Insert: {
          ativo?: boolean
          cnpj?: string | null
          contato?: string | null
          created_at?: string
          criado_por: string
          email?: string | null
          empresa_id?: string | null
          id?: string
          nome: string
          observacoes?: string | null
          telefone?: string | null
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          cnpj?: string | null
          contato?: string | null
          created_at?: string
          criado_por?: string
          email?: string | null
          empresa_id?: string | null
          id?: string
          nome?: string
          observacoes?: string | null
          telefone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fornecedores_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      fornecedores_conciliacao: {
        Row: {
          codigo_origem: string | null
          created_at: string
          criado_por: string
          fornecedor_id: string
          id: string
          nome_origem: string | null
          updated_at: string
        }
        Insert: {
          codigo_origem?: string | null
          created_at?: string
          criado_por: string
          fornecedor_id: string
          id?: string
          nome_origem?: string | null
          updated_at?: string
        }
        Update: {
          codigo_origem?: string | null
          created_at?: string
          criado_por?: string
          fornecedor_id?: string
          id?: string
          nome_origem?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fornecedores_conciliacao_fornecedor_id_fkey"
            columns: ["fornecedor_id"]
            isOneToOne: false
            referencedRelation: "fornecedores"
            referencedColumns: ["id"]
          },
        ]
      }
      nota_anexos: {
        Row: {
          created_at: string
          criado_por: string
          id: string
          nome: string
          nota_id: string
          path: string
          tamanho: number | null
          tipo: string | null
        }
        Insert: {
          created_at?: string
          criado_por: string
          id?: string
          nome: string
          nota_id: string
          path: string
          tamanho?: number | null
          tipo?: string | null
        }
        Update: {
          created_at?: string
          criado_por?: string
          id?: string
          nome?: string
          nota_id?: string
          path?: string
          tamanho?: number | null
          tipo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nota_anexos_nota_id_fkey"
            columns: ["nota_id"]
            isOneToOne: false
            referencedRelation: "notas_fiscais"
            referencedColumns: ["id"]
          },
        ]
      }
      nota_comentarios: {
        Row: {
          created_at: string
          criado_por: string
          id: string
          nota_id: string
          texto: string
        }
        Insert: {
          created_at?: string
          criado_por: string
          id?: string
          nota_id: string
          texto: string
        }
        Update: {
          created_at?: string
          criado_por?: string
          id?: string
          nota_id?: string
          texto?: string
        }
        Relationships: [
          {
            foreignKeyName: "nota_comentarios_nota_id_fkey"
            columns: ["nota_id"]
            isOneToOne: false
            referencedRelation: "notas_fiscais"
            referencedColumns: ["id"]
          },
        ]
      }
      nota_historico: {
        Row: {
          acao: string
          campo: string | null
          created_at: string
          criado_por: string
          id: string
          nota_id: string
          valor_anterior: string | null
          valor_novo: string | null
        }
        Insert: {
          acao: string
          campo?: string | null
          created_at?: string
          criado_por: string
          id?: string
          nota_id: string
          valor_anterior?: string | null
          valor_novo?: string | null
        }
        Update: {
          acao?: string
          campo?: string | null
          created_at?: string
          criado_por?: string
          id?: string
          nota_id?: string
          valor_anterior?: string | null
          valor_novo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nota_historico_nota_id_fkey"
            columns: ["nota_id"]
            isOneToOne: false
            referencedRelation: "notas_fiscais"
            referencedColumns: ["id"]
          },
        ]
      }
      notas_fiscais: {
        Row: {
          arquivo_url: string | null
          cancelada_em: string | null
          canhoto_status: Database["public"]["Enums"]["canhoto_status"]
          carga_id: string | null
          categoria_devolucao: string | null
          concluida_em: string | null
          creditada_em: string | null
          criado_por: string
          data_cadastro: string
          data_emissao: string
          emitida_em: string | null
          empresa: string | null
          empresa_id: string | null
          enviada_em: string | null
          filial: string | null
          finalizada_em: string | null
          fornecedor: string
          fornecedor_id: string | null
          id: string
          motivo_codigo: string | null
          motivo_devolucao: string
          nome_arquivo: string | null
          numero_nota: string | null
          observacoes: string | null
          pedido: string | null
          prazo: string | null
          prioridade: Database["public"]["Enums"]["nota_prioridade"]
          responsavel: string | null
          serie: string | null
          status: Database["public"]["Enums"]["nota_status"]
          status_devolucao: string
          tipo_devolucao: string | null
          transportadora: string | null
          updated_at: string
          valor_nota: number | null
        }
        Insert: {
          arquivo_url?: string | null
          cancelada_em?: string | null
          canhoto_status?: Database["public"]["Enums"]["canhoto_status"]
          carga_id?: string | null
          categoria_devolucao?: string | null
          concluida_em?: string | null
          creditada_em?: string | null
          criado_por: string
          data_cadastro?: string
          data_emissao: string
          emitida_em?: string | null
          empresa?: string | null
          empresa_id?: string | null
          enviada_em?: string | null
          filial?: string | null
          finalizada_em?: string | null
          fornecedor: string
          fornecedor_id?: string | null
          id?: string
          motivo_codigo?: string | null
          motivo_devolucao: string
          nome_arquivo?: string | null
          numero_nota?: string | null
          observacoes?: string | null
          pedido?: string | null
          prazo?: string | null
          prioridade?: Database["public"]["Enums"]["nota_prioridade"]
          responsavel?: string | null
          serie?: string | null
          status?: Database["public"]["Enums"]["nota_status"]
          status_devolucao?: string
          tipo_devolucao?: string | null
          transportadora?: string | null
          updated_at?: string
          valor_nota?: number | null
        }
        Update: {
          arquivo_url?: string | null
          cancelada_em?: string | null
          canhoto_status?: Database["public"]["Enums"]["canhoto_status"]
          carga_id?: string | null
          categoria_devolucao?: string | null
          concluida_em?: string | null
          creditada_em?: string | null
          criado_por?: string
          data_cadastro?: string
          data_emissao?: string
          emitida_em?: string | null
          empresa?: string | null
          empresa_id?: string | null
          enviada_em?: string | null
          filial?: string | null
          finalizada_em?: string | null
          fornecedor?: string
          fornecedor_id?: string | null
          id?: string
          motivo_codigo?: string | null
          motivo_devolucao?: string
          nome_arquivo?: string | null
          numero_nota?: string | null
          observacoes?: string | null
          pedido?: string | null
          prazo?: string | null
          prioridade?: Database["public"]["Enums"]["nota_prioridade"]
          responsavel?: string | null
          serie?: string | null
          status?: Database["public"]["Enums"]["nota_status"]
          status_devolucao?: string
          tipo_devolucao?: string | null
          transportadora?: string | null
          updated_at?: string
          valor_nota?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "notas_fiscais_carga_id_fkey"
            columns: ["carga_id"]
            isOneToOne: false
            referencedRelation: "cargas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notas_fiscais_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notas_fiscais_fornecedor_id_fkey"
            columns: ["fornecedor_id"]
            isOneToOne: false
            referencedRelation: "fornecedores"
            referencedColumns: ["id"]
          },
        ]
      }
      notas_pendencias: {
        Row: {
          chave_dedup: string
          cnpj_fornecedor: string | null
          created_at: string
          criado_por: string
          dados_extras: Json
          data_emissao: string | null
          fornecedor: string
          id: string
          motivo_justificativa: string | null
          numero_nota: string
          resolvida_em: string | null
          resolvida_nota_id: string | null
          serie: string | null
          status: Database["public"]["Enums"]["nota_pendencia_status"]
          status_origem: string | null
          updated_at: string
          valor_nota: number | null
        }
        Insert: {
          chave_dedup: string
          cnpj_fornecedor?: string | null
          created_at?: string
          criado_por: string
          dados_extras?: Json
          data_emissao?: string | null
          fornecedor: string
          id?: string
          motivo_justificativa?: string | null
          numero_nota: string
          resolvida_em?: string | null
          resolvida_nota_id?: string | null
          serie?: string | null
          status?: Database["public"]["Enums"]["nota_pendencia_status"]
          status_origem?: string | null
          updated_at?: string
          valor_nota?: number | null
        }
        Update: {
          chave_dedup?: string
          cnpj_fornecedor?: string | null
          created_at?: string
          criado_por?: string
          dados_extras?: Json
          data_emissao?: string | null
          fornecedor?: string
          id?: string
          motivo_justificativa?: string | null
          numero_nota?: string
          resolvida_em?: string | null
          resolvida_nota_id?: string | null
          serie?: string | null
          status?: Database["public"]["Enums"]["nota_pendencia_status"]
          status_origem?: string | null
          updated_at?: string
          valor_nota?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "notas_pendencias_resolvida_nota_id_fkey"
            columns: ["resolvida_nota_id"]
            isOneToOne: false
            referencedRelation: "notas_fiscais"
            referencedColumns: ["id"]
          },
        ]
      }
      pagamentos: {
        Row: {
          canhoto_id: string | null
          comprovante_path: string | null
          created_at: string
          criado_por: string
          descricao: string | null
          empresa_id: string | null
          fornecedor_id: string | null
          id: string
          metodo: string | null
          nota_id: string | null
          pago_em: string | null
          status: Database["public"]["Enums"]["pagamento_status"]
          updated_at: string
          valor: number
          vencimento: string | null
        }
        Insert: {
          canhoto_id?: string | null
          comprovante_path?: string | null
          created_at?: string
          criado_por: string
          descricao?: string | null
          empresa_id?: string | null
          fornecedor_id?: string | null
          id?: string
          metodo?: string | null
          nota_id?: string | null
          pago_em?: string | null
          status?: Database["public"]["Enums"]["pagamento_status"]
          updated_at?: string
          valor?: number
          vencimento?: string | null
        }
        Update: {
          canhoto_id?: string | null
          comprovante_path?: string | null
          created_at?: string
          criado_por?: string
          descricao?: string | null
          empresa_id?: string | null
          fornecedor_id?: string | null
          id?: string
          metodo?: string | null
          nota_id?: string | null
          pago_em?: string | null
          status?: Database["public"]["Enums"]["pagamento_status"]
          updated_at?: string
          valor?: number
          vencimento?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pagamentos_canhoto_id_fkey"
            columns: ["canhoto_id"]
            isOneToOne: false
            referencedRelation: "canhotos_retidos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagamentos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagamentos_fornecedor_id_fkey"
            columns: ["fornecedor_id"]
            isOneToOne: false
            referencedRelation: "fornecedores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagamentos_nota_id_fkey"
            columns: ["nota_id"]
            isOneToOne: false
            referencedRelation: "notas_fiscais"
            referencedColumns: ["id"]
          },
        ]
      }
      paletes: {
        Row: {
          codigo: string
          created_at: string
          criado_por: string
          data_expedicao: string | null
          id: string
          loja_destino: string | null
          notas_faturamento: Json
          notas_fiscais: string[]
          observacoes: string | null
          observacoes_finais: string | null
          responsavel: string | null
          status: Database["public"]["Enums"]["palete_status"]
          transportadora: string | null
          updated_at: string
        }
        Insert: {
          codigo?: string
          created_at?: string
          criado_por: string
          data_expedicao?: string | null
          id?: string
          loja_destino?: string | null
          notas_faturamento?: Json
          notas_fiscais?: string[]
          observacoes?: string | null
          observacoes_finais?: string | null
          responsavel?: string | null
          status?: Database["public"]["Enums"]["palete_status"]
          transportadora?: string | null
          updated_at?: string
        }
        Update: {
          codigo?: string
          created_at?: string
          criado_por?: string
          data_expedicao?: string | null
          id?: string
          loja_destino?: string | null
          notas_faturamento?: Json
          notas_fiscais?: string[]
          observacoes?: string | null
          observacoes_finais?: string | null
          responsavel?: string | null
          status?: Database["public"]["Enums"]["palete_status"]
          transportadora?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      produto_codigos: {
        Row: {
          codigo: string
          created_at: string
          criado_por: string
          id: string
          produto_id: string
          tipo: string
        }
        Insert: {
          codigo: string
          created_at?: string
          criado_por: string
          id?: string
          produto_id: string
          tipo: string
        }
        Update: {
          codigo?: string
          created_at?: string
          criado_por?: string
          id?: string
          produto_id?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "produto_codigos_produto_id_fkey"
            columns: ["produto_id"]
            isOneToOne: false
            referencedRelation: "produtos_catalogo"
            referencedColumns: ["id"]
          },
        ]
      }
      produto_origens_sync: {
        Row: {
          created_at: string
          criado_por: string
          descricao: string | null
          executado_em: string
          id: string
          tipo: string
          total_atualizados: number
          total_novos: number
          total_registros: number
        }
        Insert: {
          created_at?: string
          criado_por: string
          descricao?: string | null
          executado_em?: string
          id?: string
          tipo: string
          total_atualizados?: number
          total_novos?: number
          total_registros?: number
        }
        Update: {
          created_at?: string
          criado_por?: string
          descricao?: string | null
          executado_em?: string
          id?: string
          tipo?: string
          total_atualizados?: number
          total_novos?: number
          total_registros?: number
        }
        Relationships: []
      }
      produtos_catalogo: {
        Row: {
          ativo: boolean
          atributos: Json
          categoria: string | null
          codigo_fornecedor_origem: string | null
          created_at: string
          criado_por: string
          descricao: string
          dun: string | null
          ean: string | null
          fornecedor_id: string | null
          id: string
          nome_fornecedor_origem: string | null
          sku: string | null
          unidade: string | null
          updated_at: string
        }
        Insert: {
          ativo?: boolean
          atributos?: Json
          categoria?: string | null
          codigo_fornecedor_origem?: string | null
          created_at?: string
          criado_por: string
          descricao: string
          dun?: string | null
          ean?: string | null
          fornecedor_id?: string | null
          id?: string
          nome_fornecedor_origem?: string | null
          sku?: string | null
          unidade?: string | null
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          atributos?: Json
          categoria?: string | null
          codigo_fornecedor_origem?: string | null
          created_at?: string
          criado_por?: string
          descricao?: string
          dun?: string | null
          ean?: string | null
          fornecedor_id?: string | null
          id?: string
          nome_fornecedor_origem?: string | null
          sku?: string | null
          unidade?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "produtos_catalogo_fornecedor_id_fkey"
            columns: ["fornecedor_id"]
            isOneToOne: false
            referencedRelation: "fornecedores"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          empresa_padrao_id: string | null
          id: string
          nome: string | null
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          empresa_padrao_id?: string | null
          id: string
          nome?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          empresa_padrao_id?: string | null
          id?: string
          nome?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_empresa_padrao_id_fkey"
            columns: ["empresa_padrao_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          empresa_id: string | null
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          empresa_id?: string | null
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          empresa_id?: string | null
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "gestor" | "operador"
      avaria_destino:
        | "aguardando_definicao"
        | "devolver_fornecedor"
        | "descartar"
        | "transferir_loja"
        | "aproveitamento_interno"
      avaria_origem: "cd" | "loja" | "fornecedor" | "transporte" | "outro"
      avaria_status:
        | "aguardando_analise"
        | "separado"
        | "aguardando_devolucao"
        | "devolvido"
        | "descartado"
        | "finalizado"
        | "em_analise"
        | "aguardando_decisao"
        | "aguardando_coleta"
      canhoto_status:
        | "pendente"
        | "retido_fisico"
        | "digitalizado"
        | "enviado_financeiro"
      carga_status:
        | "aguardando_triagem"
        | "em_triagem"
        | "em_doca"
        | "em_conferencia"
        | "com_divergencia"
        | "finalizada"
        | "cancelada"
      devolucao_motivo:
        | "pedido_inexistente"
        | "divergencia_preco"
        | "divergencia_fiscal"
        | "falta"
        | "sobra"
        | "avaria_transporte"
        | "validade"
        | "inversao_produto"
        | "outro"
      devolucao_tipo: "total" | "parcial"
      nota_pendencia_status: "pendente" | "resolvida" | "justificada"
      nota_prioridade: "baixa" | "media" | "alta" | "urgente"
      nota_status:
        | "cadastrada"
        | "em_conferencia"
        | "em_analise"
        | "enviada_fornecedor"
        | "aguardando_retorno"
        | "finalizada"
        | "cancelada"
      pagamento_status: "pendente" | "pago" | "cancelado"
      palete_status:
        | "em_montagem"
        | "expedido"
        | "aguardando_devolucao_fornecedor"
        | "finalizado"
        | "cancelado"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "gestor", "operador"],
      avaria_destino: [
        "aguardando_definicao",
        "devolver_fornecedor",
        "descartar",
        "transferir_loja",
        "aproveitamento_interno",
      ],
      avaria_origem: ["cd", "loja", "fornecedor", "transporte", "outro"],
      avaria_status: [
        "aguardando_analise",
        "separado",
        "aguardando_devolucao",
        "devolvido",
        "descartado",
        "finalizado",
        "em_analise",
        "aguardando_decisao",
        "aguardando_coleta",
      ],
      canhoto_status: [
        "pendente",
        "retido_fisico",
        "digitalizado",
        "enviado_financeiro",
      ],
      carga_status: [
        "aguardando_triagem",
        "em_triagem",
        "em_doca",
        "em_conferencia",
        "com_divergencia",
        "finalizada",
        "cancelada",
      ],
      devolucao_motivo: [
        "pedido_inexistente",
        "divergencia_preco",
        "divergencia_fiscal",
        "falta",
        "sobra",
        "avaria_transporte",
        "validade",
        "inversao_produto",
        "outro",
      ],
      devolucao_tipo: ["total", "parcial"],
      nota_pendencia_status: ["pendente", "resolvida", "justificada"],
      nota_prioridade: ["baixa", "media", "alta", "urgente"],
      nota_status: [
        "cadastrada",
        "em_conferencia",
        "em_analise",
        "enviada_fornecedor",
        "aguardando_retorno",
        "finalizada",
        "cancelada",
      ],
      pagamento_status: ["pendente", "pago", "cancelado"],
      palete_status: [
        "em_montagem",
        "expedido",
        "aguardando_devolucao_fornecedor",
        "finalizado",
        "cancelado",
      ],
    },
  },
} as const
