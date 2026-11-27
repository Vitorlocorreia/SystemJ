export type RoleType =
  | 'owner'
  | 'gestor_equipe'
  | 'gestor_financeiro'
  | 'tecnologia'
  | 'filmmaker'
  | 'design_grafico'

export type StatusCliente = 'prospecto' | 'ativo' | 'inativo'
export type StatusProjeto = 'planejamento' | 'em_andamento' | 'concluido' | 'cancelado'
export type StatusTarefa = 'a_fazer' | 'em_andamento' | 'concluido' | 'programado' | 'estoque' | string
export type TipoLancamento = 'receita' | 'despesa'
export type EmpresaGrupo = 'jota_esportivo' | 'jota_tech' | 'holding'
export type StatusCobranca = 'pendente' | 'parcial' | 'pago' | 'atrasado'

export interface Profile {
  id: string
  user_id: string
  nome: string
  cargo: string | null
  role: RoleType
  avatar_url: string | null
  created_at: string
}

export interface Cliente {
  id: string
  nome: string
  cnpj_cpf: string | null
  email: string | null
  telefone: string | null
  segmento: string | null
  status: StatusCliente
  valor_contrato: number | null
  data_inicio_contrato?: string | null
  data_fim_contrato?: string | null
  dia_vencimento?: number | null
  forma_pagamento?: string | null
  divisao_receita?: string | null
  empresa?: EmpresaGrupo | string
  logo_url?: string | null
  avatar_url?: string | null
  criado_por: string | null
  created_at: string
}

export interface ClientePublico {
  id: string
  nome: string
  email: string | null
  telefone: string | null
  segmento: string | null
  status: StatusCliente
  valor_contrato?: number | null
  data_inicio_contrato?: string | null
  data_fim_contrato?: string | null
  dia_vencimento?: number | null
  forma_pagamento?: string | null
  divisao_receita?: string | null
  empresa?: EmpresaGrupo | string
  logo_url?: string | null
  avatar_url?: string | null
  created_at: string
}

export interface Interacao {
  id: string
  cliente_id: string
  descricao: string
  autor_id: string | null
  created_at: string
  autor?: Profile
}

export interface Projeto {
  id: string
  nome: string
  cliente_id: string | null
  responsavel_id: string | null
  status: StatusProjeto
  prazo: string | null
  descricao: string | null
  empresa?: EmpresaGrupo | string
  created_at: string
  cliente?: ClientePublico | null
  responsavel?: Profile | null
}

export interface ChecklistItem {
  id: string
  texto: string
  concluido: boolean
}

export interface ReferenciaItem {
  id: string
  titulo: string
  url: string
  observacao?: string
}

export interface Tarefa {
  id: string
  projeto_id: string
  cliente_id?: string | null
  titulo: string
  descricao: string | null
  status: StatusTarefa
  responsavel_id: string | null
  responsavel_ids: string[]
  prazo: string | null
  horario_inicio: string | null
  horario_conclusao: string | null
  ordem: number
  created_at: string
  responsavel?: Profile | null
  responsaveis?: Profile[]
  tipo_demanda?: 'visita' | 'postagem' | 'urgente' | 'estoque' | 'semana' | 'rotina' | string
  formato_video?: string | null
  plataforma_programada?: string | null
  data_programacao?: string | null
  notas_colaborador?: string | null
  checklist_itens?: ChecklistItem[] | null
  referencias?: ReferenciaItem[] | null
}

export interface Comentario {
  id: string
  tarefa_id: string
  autor_id: string | null
  conteudo: string
  created_at: string
  autor?: Profile | null
}

export interface CategoriaFinanceiro {
  id: string
  nome: string
  tipo: TipoLancamento
  cor: string
}

export interface NoteFolder {
  id: string
  profile_id?: string | null
  cliente_id?: string | null
  nome: string
  icone?: string
  created_at: string
}

export interface NoteAttachment {
  id: string
  nome: string
  url: string
  tipo: 'imagem' | 'pdf' | 'documento' | 'audio' | 'video' | 'outros'
  tamanho?: string
}

export interface Note {
  id: string
  profile_id?: string | null
  cliente_id?: string | null
  projeto_id?: string | null
  tarefa_id?: string | null
  folder_id?: string | null
  titulo: string
  conteudo: string
  is_fixed: boolean
  is_favorite: boolean
  in_trash: boolean
  tags: string[]
  checklist_itens: ChecklistItem[]
  anexos: NoteAttachment[]
  created_at: string
  updated_at: string
  cliente?: ClientePublico | null
  projeto?: Projeto | null
  autor?: Profile | null
}

export interface Lancamento {
  id: string
  tipo: TipoLancamento
  descricao: string
  valor: number
  categoria_id: string | null
  cliente_id: string | null
  projeto_id: string | null
  data_lancamento: string
  comprovante_url: string | null
  empresa?: EmpresaGrupo | string
  is_recorrente?: boolean
  frequencia?: string | null
  status?: 'pago' | 'pendente' | 'cancelado'
  data_vencimento?: string | null
  data_pagamento?: string | null
  cobranca_id?: string | null
  criado_por: string | null
  created_at: string
  categoria?: CategoriaFinanceiro | null
  cliente?: ClientePublico | null
  projeto?: Projeto | null
}

export interface Cobranca {
  id: string
  cliente_id: string
  empresa: EmpresaGrupo | string
  mes_referencia: string // YYYY-MM-DD
  valor_total: number
  valor_pago: number
  status: StatusCobranca
  data_vencimento: string
  data_pagamento: string | null
  observacao: string | null
  criado_em?: string
  cliente?: ClientePublico | null
}

// ─── Supabase Database Types ──────────────────────────────────

export type Database = {
  public: {
    Tables: {
      profiles: { Row: Profile; Insert: Omit<Profile, 'id' | 'created_at'>; Update: Partial<Profile> }
      clientes: { Row: Cliente; Insert: Omit<Cliente, 'id' | 'created_at'>; Update: Partial<Cliente> }
      interacoes: { Row: Interacao; Insert: Omit<Interacao, 'id' | 'created_at'>; Update: Partial<Interacao> }
      projetos: { Row: Projeto; Insert: Omit<Projeto, 'id' | 'created_at'>; Update: Partial<Projeto> }
      projeto_colaboradores: { Row: { projeto_id: string; profile_id: string }; Insert: { projeto_id: string; profile_id: string }; Update: never }
      tarefas: { Row: Tarefa; Insert: Omit<Tarefa, 'id' | 'created_at'>; Update: Partial<Tarefa> }
      comentarios: { Row: Comentario; Insert: Omit<Comentario, 'id' | 'created_at'>; Update: Partial<Comentario> }
      categorias_financeiro: { Row: CategoriaFinanceiro; Insert: Omit<CategoriaFinanceiro, 'id'>; Update: Partial<CategoriaFinanceiro> }
      lancamentos: { Row: Lancamento; Insert: Omit<Lancamento, 'id' | 'created_at'>; Update: Partial<Lancamento> }
      cobrancas: { Row: Cobranca; Insert: Omit<Cobranca, 'id'>; Update: Partial<Cobranca> }
    }
    Views: {
      clientes_publico: { Row: ClientePublico }
    }
    Functions: {
      get_my_role: { Args: Record<string, never>; Returns: RoleType }
      is_gestor: { Args: Record<string, never>; Returns: boolean }
      my_profile_id: { Args: Record<string, never>; Returns: string }
    }
    Enums: {
      role_type: RoleType
      status_cliente: StatusCliente
      status_projeto: StatusProjeto
      status_tarefa: StatusTarefa
      tipo_lancamento: TipoLancamento
    }
  }
}
