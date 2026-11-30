'use client'

import { useState, useMemo, useEffect } from 'react'
import Link from 'next/link'
import * as XLSX from 'xlsx'
import { createClient } from '@/lib/supabase/client'
import { toast } from 'sonner'
import {
  DollarSign,
  Plus,
  Upload,
  Download,
  Search,
  Trash2,
  Edit2,
  Calendar,
  Building2,
  TrendingUp,
  TrendingDown,
  Layers,
  FileText,
  Bell,
  FileSpreadsheet,
  Award,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ExternalLink,
  Target,
  Repeat,
  Check,
  Landmark,
} from 'lucide-react'
import { formatCurrency, formatDate } from '@/lib/utils'
import {
  getIntervaloPeriodo,
  filtrarLancamentosIntervalo,
  calcVariacaoPerc,
  calcularDRE,
  calcularRentabilidadePorCliente,
  isLancamentoPago,
  isCustoDiretoOperacional,
  getEmpresaLabel,
  DIVISOES_RECEITA_OFICIAIS,
  calcularResumoDivisoesReceita,
  identificarDivisaoLancamento,
  extrairDivisaoDoCliente,
  type RegimeContabil,
  type FiltroPeriodoState,
} from '@/lib/financeiro-utils'
import type {
  Lancamento,
  CategoriaFinanceiro,
  Cliente,
  Projeto,
  Cobranca,
} from '@/types'

import {
  DEFAULT_CONFIG_FISCAL_GRUPO,
  loadConfigFiscalLocal,
  type ConfigFiscalGrupo,
} from '@/lib/fiscal-utils'
import FinanceiroGraficos from './FinanceiroGraficos'
import FinanceiroDRE from './FinanceiroDRE'
import FinanceiroRentabilidade from './FinanceiroRentabilidade'
import FinanceiroContratos from './FinanceiroContratos'
import FinanceiroDespesas from './FinanceiroDespesas'
import FinanceiroPrevisao from './FinanceiroPrevisao'
import FinanceiroLembretes from './FinanceiroLembretes'
import FinanceiroFiscal from './FinanceiroFiscal'
import LancamentoModal from './LancamentoModal'
import CategoriasModal from './CategoriasModal'

interface FinanceiroClientViewProps {
  lancamentosIniciais: Lancamento[]
  categoriasIniciais: CategoriaFinanceiro[]
  clientesIniciais: Cliente[]
  projetosIniciais: Projeto[]
  cobrancasIniciais?: Cobranca[]
  currentUserId: string
  isVisualizador?: boolean
  onlyEmpresa?: 'jota_esportivo'
}

type TabType =
  | 'visao_geral'
  | 'dre'
  | 'rentabilidade'
  | 'lembretes'
  | 'contratos'
  | 'despesas'
  | 'previsao'
  | 'fiscal'

export default function FinanceiroClientView({
  lancamentosIniciais,
  categoriasIniciais,
  clientesIniciais,
  projetosIniciais,
  cobrancasIniciais = [],
  currentUserId,
  isVisualizador = false,
  onlyEmpresa,
}: FinanceiroClientViewProps) {
  const [lancamentos, setLancamentos] = useState<Lancamento[]>(lancamentosIniciais)
  const [categorias, setCategorias] = useState<CategoriaFinanceiro[]>(categoriasIniciais)
  const [clientes, setClientes] = useState<Cliente[]>(clientesIniciais)
  const [cobrancas, setCobrancas] = useState<Cobranca[]>(cobrancasIniciais)
  const [projetos] = useState<Projeto[]>(projetosIniciais)
  const [configFiscal, setConfigFiscal] = useState<ConfigFiscalGrupo>(DEFAULT_CONFIG_FISCAL_GRUPO)

  useEffect(() => {
    setConfigFiscal(loadConfigFiscalLocal())
  }, [])

  // Controles Globais da Controladoria
  const now = new Date()
  const defaultMesAno = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`

  const [abaAtiva, setAbaAtiva] = useState<TabType>('visao_geral')
  const [empresaFiltro, setEmpresaFiltro] = useState<'todos' | 'jota_esportivo' | 'jota_tech' | 'holding'>(
    onlyEmpresa ? 'jota_esportivo' : 'todos'
  )
  const [regime, setRegime] = useState<RegimeContabil>('caixa')
  const [filtroPeriodo, setFiltroPeriodo] = useState<FiltroPeriodoState>({
    modo: 'mes_especifico',
    mesAno: defaultMesAno,
    ano: now.getFullYear(),
    dataInicio: `${defaultMesAno}-01`,
    dataFim: now.toISOString().slice(0, 10),
  })

  // Filtros locais do Extrato Operacional
  const [tipoFiltro, setTipoFiltro] = useState<'todos' | 'receita' | 'despesa'>('todos')
  const [statusExtratoFiltro, setStatusExtratoFiltro] = useState<'todos' | 'pago' | 'pendente'>('todos')
  const [divisaoExtratoFiltro, setDivisaoExtratoFiltro] = useState<string>('todas')
  const [categoriaFiltro, setCategoriaFiltro] = useState('todos')
  const [clienteExtratoFiltro, setClienteExtratoFiltro] = useState('todos')
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [bulkLoading, setBulkLoading] = useState(false)

  // Modais
  const [isLancamentoModalOpen, setIsLancamentoModalOpen] = useState(false)
  const [isCategoriasModalOpen, setIsCategoriasModalOpen] = useState(false)
  const [lancamentoParaEditar, setLancamentoParaEditar] = useState<Lancamento | null>(null)
  const [modalDefaultTipo, setModalDefaultTipo] = useState<'receita' | 'despesa'>('receita')
  const [modalDefaultStatus, setModalDefaultStatus] = useState<'pago' | 'pendente'>('pago')

  // Navegação rápida de mês específico (< Mês >)
  function navegarMesGlobal(offset: number) {
    const [y, m] = filtroPeriodo.mesAno.split('-').map(Number)
    const d = new Date(y, m - 1 + offset, 1)
    const novoMesAno = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    setFiltroPeriodo(prev => ({
      ...prev,
      modo: 'mes_especifico',
      mesAno: novoMesAno,
    }))
  }

  // Intervalos calculados (Atual e Anterior equivalente para MoM / PoP)
  const intervalo = useMemo(() => getIntervaloPeriodo(filtroPeriodo), [filtroPeriodo])

  // Base histórica filtrada APENAS por empresa (para gráficos de 6/12m e matriz DRE 6m nunca zerarem!)
  const lancamentosHistoricoEmpresa = useMemo(() => {
    return lancamentos.filter(l => {
      if (l.status === 'cancelado') return false
      const emp = l.empresa || 'jota_esportivo'
      return empresaFiltro === 'todos' || emp === empresaFiltro
    })
  }, [lancamentos, empresaFiltro])

  // Lançamentos do período ativo segundo o Regime Contábil escolhido (Caixa = só pagos | Competência = pagos + pendentes)
  const lancamentosPeriodo = useMemo(() => {
    return filtrarLancamentosIntervalo(
      lancamentos,
      intervalo.inicio,
      intervalo.fim,
      empresaFiltro,
      regime,
      false
    )
  }, [lancamentos, intervalo, empresaFiltro, regime])

  // Todos os lançamentos do período (incluindo pendentes mesmo no Regime de Caixa, para exibir "A Receber / A Pagar no período" e no Extrato)
  const lancamentosPeriodoTodosStatus = useMemo(() => {
    return filtrarLancamentosIntervalo(
      lancamentos,
      intervalo.inicio,
      intervalo.fim,
      empresaFiltro,
      regime,
      true
    )
  }, [lancamentos, intervalo, empresaFiltro, regime])

  // Lançamentos do período imediatamente anterior (para cálculo de Δ% MoM)
  const lancamentosPeriodoAnterior = useMemo(() => {
    if (!intervalo.inicioAnterior || !intervalo.fimAnterior) return []
    return filtrarLancamentosIntervalo(
      lancamentos,
      intervalo.inicioAnterior,
      intervalo.fimAnterior,
      empresaFiltro,
      regime,
      false
    )
  }, [lancamentos, intervalo, empresaFiltro, regime])

  // Radar Global de Pendências e Inadimplência
  const alertaPendencias = useMemo(() => {
    const today = new Date().toISOString().split('T')[0]
    const mesKey = today.slice(0, 7)
    let atrasadasQtd = 0
    let atrasadasValor = 0
    let hojeQtd = 0
    let hojeValor = 0
    let aReceberAtrasado = 0

    clientes
      .filter(c => c.status === 'ativo' && Number(c.valor_contrato) > 0)
      .forEach(c => {
        const emp = c.empresa || 'jota_esportivo'
        if (empresaFiltro !== 'todos' && emp !== empresaFiltro) return

        const cb = cobrancas.find(
          x =>
            x.cliente_id === c.id &&
            (x.mes_referencia?.startsWith(mesKey) || x.data_vencimento?.startsWith(mesKey))
        )
        if (cb?.status === 'pago') return

        const diaVenc = c.dia_vencimento || 10
        const diaVencPad = String(Math.min(diaVenc, 28)).padStart(2, '0')
        const dataVenc = cb?.data_vencimento || `${mesKey}-${diaVencPad}`
        const valor = cb ? Number(cb.valor_total) - Number(cb.valor_pago || 0) : Number(c.valor_contrato || 0)

        if (dataVenc < today) {
          atrasadasQtd++
          atrasadasValor += valor
          aReceberAtrasado += valor
        } else if (dataVenc === today) {
          hojeQtd++
          hojeValor += valor
        }
      })

    lancamentos.forEach(l => {
      if (l.cobranca_id) return
      const emp = (l.empresa as string) || 'jota_esportivo'
      if (empresaFiltro !== 'todos' && emp !== empresaFiltro) return
      if (l.status === 'pendente') {
        const venc = l.data_vencimento || l.data_lancamento
        const val = Number(l.valor || 0)
        if (venc < today) {
          atrasadasQtd++
          atrasadasValor += val
          if (l.tipo === 'receita') aReceberAtrasado += val
        } else if (venc === today) {
          hojeQtd++
          hojeValor += val
        }
      }
    })

    return {
      totalUrgente: atrasadasQtd + hojeQtd,
      atrasadasQtd,
      atrasadasValor,
      hojeQtd,
      hojeValor,
      aReceberAtrasado,
    }
  }, [clientes, cobrancas, lancamentos, empresaFiltro])

  // 8 KPIs Executivos Estratégicos com Variação vs Período Anterior (MoM)
  const kpisExecutivos = useMemo(() => {
    const receitas = lancamentosPeriodo
      .filter(l => l.tipo === 'receita')
      .reduce((s, l) => s + Number(l.valor || 0), 0)
    const despesas = lancamentosPeriodo
      .filter(l => l.tipo === 'despesa')
      .reduce((s, l) => s + Number(l.valor || 0), 0)
    const resultado = receitas - despesas
    const margemPerc = receitas > 0 ? (resultado / receitas) * 100 : 0

    // Anterior
    const recAnt = lancamentosPeriodoAnterior
      .filter(l => l.tipo === 'receita')
      .reduce((s, l) => s + Number(l.valor || 0), 0)
    const despAnt = lancamentosPeriodoAnterior
      .filter(l => l.tipo === 'despesa')
      .reduce((s, l) => s + Number(l.valor || 0), 0)
    const resAnt = recAnt - despAnt

    const deltaReceita = calcVariacaoPerc(receitas, recAnt)
    const deltaDespesa = calcVariacaoPerc(despesas, despAnt)
    const deltaResultado = calcVariacaoPerc(resultado, resAnt)

    // Pendentes ainda não liquidados no período
    const pendentesReceita = lancamentosPeriodoTodosStatus
      .filter(l => l.tipo === 'receita' && !isLancamentoPago(l))
      .reduce((s, l) => s + Number(l.valor || 0), 0)
    const pendentesDespesa = lancamentosPeriodoTodosStatus
      .filter(l => l.tipo === 'despesa' && !isLancamentoPago(l))
      .reduce((s, l) => s + Number(l.valor || 0), 0)

    // MRR & Clientes Ativos da Empresa Selecionada
    const clientesAtivosEmp = clientes.filter(c => {
      if (c.status !== 'ativo' || !c.valor_contrato || c.valor_contrato <= 0) return false
      const emp = c.empresa || 'jota_esportivo'
      return empresaFiltro === 'todos' || emp === empresaFiltro
    })
    const mrr = clientesAtivosEmp.reduce((s, c) => s + Number(c.valor_contrato || 0), 0)
    const arr = mrr * 12
    const ticketMedioContrato = clientesAtivosEmp.length > 0 ? mrr / clientesAtivosEmp.length : 0

    // Estrutura Fixo vs Direto e Ponto de Equilíbrio
    let custoDireto = 0
    let despesaFixa = 0
    lancamentosPeriodo
      .filter(l => l.tipo === 'despesa')
      .forEach(d => {
        if (isCustoDiretoOperacional(d)) custoDireto += Number(d.valor || 0)
        else despesaFixa += Number(d.valor || 0)
      })
    const indiceMC = receitas > 0 ? (receitas - custoDireto) / receitas : 0
    const pontoEquilibrio = indiceMC > 0 ? despesaFixa / indiceMC : despesaFixa + custoDireto
    const percBreakEven = pontoEquilibrio > 0 ? (receitas / pontoEquilibrio) * 100 : 100

    // Taxa de Inadimplência sobre MRR
    const taxaInadimplencia = mrr > 0 ? (alertaPendencias.aReceberAtrasado / mrr) * 100 : 0

    return {
      receitas,
      despesas,
      resultado,
      margemPerc,
      deltaReceita,
      deltaDespesa,
      deltaResultado,
      pendentesReceita,
      pendentesDespesa,
      mrr,
      arr,
      qtdContratosAtivos: clientesAtivosEmp.length,
      ticketMedioContrato,
      custoDireto,
      despesaFixa,
      pontoEquilibrio,
      percBreakEven,
      taxaInadimplencia,
    }
  }, [
    lancamentosPeriodo,
    lancamentosPeriodoAnterior,
    lancamentosPeriodoTodosStatus,
    clientes,
    empresaFiltro,
    alertaPendencias.aReceberAtrasado,
  ])

  // Resumo executivo das 4 Divisões de Receita (+ Outras/Projetos)
  const resumoDivisoes = useMemo(() => {
    return calcularResumoDivisoesReceita(lancamentosPeriodo, clientes, categorias, empresaFiltro)
  }, [lancamentosPeriodo, clientes, categorias, empresaFiltro])

  const clientesMap = useMemo(() => {
    const m = new Map<string, Cliente>()
    clientes.forEach(c => m.set(c.id, c))
    return m
  }, [clientes])

  // Extrato Filtrado (permite ver pagos e pendentes claramente na tabela!)
  const lancamentosExtrato = useMemo(() => {
    return lancamentosPeriodoTodosStatus
      .filter(l => {
        const pago = isLancamentoPago(l)
        if (statusExtratoFiltro === 'pago' && !pago) return false
        if (statusExtratoFiltro === 'pendente' && pago) return false

        if (tipoFiltro !== 'todos' && l.tipo !== tipoFiltro) return false
        if (divisaoExtratoFiltro !== 'todas') {
          if (l.tipo !== 'receita') return false
          const div = identificarDivisaoLancamento(l, clientesMap)
          if (div !== divisaoExtratoFiltro) return false
        }
        if (categoriaFiltro !== 'todos' && l.categoria_id !== categoriaFiltro) return false
        if (clienteExtratoFiltro !== 'todos' && l.cliente_id !== clienteExtratoFiltro) return false

        if (searchTerm.trim()) {
          const q = searchTerm.toLowerCase()
          const matchDesc = l.descricao.toLowerCase().includes(q)
          const matchCli = l.cliente?.nome ? l.cliente.nome.toLowerCase().includes(q) : false
          const matchProj = l.projeto?.nome ? l.projeto.nome.toLowerCase().includes(q) : false
          const matchCat = l.categoria?.nome ? l.categoria.nome.toLowerCase().includes(q) : false
          if (!matchDesc && !matchCli && !matchProj && !matchCat) return false
        }

        return true
      })
      .sort((a, b) => {
        const dateA = a.data_lancamento ? new Date(a.data_lancamento).getTime() : 0
        const dateB = b.data_lancamento ? new Date(b.data_lancamento).getTime() : 0
        if (dateB !== dateA) return dateB - dateA
        const createdA = a.created_at ? new Date(a.created_at).getTime() : 0
        const createdB = b.created_at ? new Date(b.created_at).getTime() : 0
        return createdB - createdA
      })
  }, [
    lancamentosPeriodoTodosStatus,
    statusExtratoFiltro,
    tipoFiltro,
    divisaoExtratoFiltro,
    clientesMap,
    categoriaFiltro,
    clienteExtratoFiltro,
    searchTerm,
  ])

  // Totalizador Dinâmico do Rodapé do Extrato
  const totaisExtrato = useMemo(() => {
    let entradas = 0
    let saidas = 0
    lancamentosExtrato.forEach(l => {
      if (l.tipo === 'receita') entradas += Number(l.valor || 0)
      else saidas += Number(l.valor || 0)
    })
    return { entradas, saidas, saldo: entradas - saidas }
  }, [lancamentosExtrato])

  // Sincronização unificada no estado local de lançamentos (atualiza se existir, adiciona no topo se novo)
  function upsertLancamentoLocal(salvo: Lancamento) {
    setLancamentos(prev => {
      const exists = prev.some(l => l.id === salvo.id)
      if (exists) return prev.map(l => (l.id === salvo.id ? salvo : l))
      return [salvo, ...prev]
    })
  }

  function handleAbrirNovoLancamento(tipo: 'receita' | 'despesa' = 'receita', st: 'pago' | 'pendente' = 'pago') {
    setLancamentoParaEditar(null)
    setModalDefaultTipo(tipo)
    setModalDefaultStatus(st)
    setIsLancamentoModalOpen(true)
  }

  function handleEditarLancamento(l: Lancamento) {
    setLancamentoParaEditar(l)
    setIsLancamentoModalOpen(true)
  }

  async function handleDarBaixaRapidaExtrato(l: Lancamento) {
    const supabase = createClient() as any
    const today = new Date().toISOString().split('T')[0]
    const { data, error } = await supabase
      .from('lancamentos')
      .update({ status: 'pago', data_pagamento: today })
      .eq('id', l.id)
      .select('*, categoria:categorias_financeiro(nome, cor), cliente:clientes(id, nome, empresa), projeto:projetos(id, nome, empresa)')
      .single()

    if (error) {
      toast.error('Erro ao liquidar lançamento: ' + error.message)
    } else if (data) {
      upsertLancamentoLocal(data)
      toast.success(`Liquidado: ${l.descricao}`)
    }
  }

  async function handleExcluirLancamento(id: string, desc: string) {
    if (!confirm(`Deseja realmente excluir o lançamento "${desc}"?`)) return

    const supabase = createClient()
    const { error } = await supabase.from('lancamentos').delete().eq('id', id)

    if (error) {
      toast.error('Erro ao excluir lançamento: ' + error.message)
    } else {
      setLancamentos(prev => prev.filter(l => l.id !== id))
      setSelectedIds(prev => prev.filter(x => x !== id))
      toast.success('Lançamento excluído com sucesso!')
    }
  }

  // Ações em Lote (Quitar Selecionados / Excluir Selecionados)
  async function handleQuitarEmLote() {
    if (selectedIds.length === 0) return
    if (!confirm(`Marcar ${selectedIds.length} lançamento(s) selecionado(s) como Pagos/Liquidados?`)) return

    setBulkLoading(true)
    const supabase = createClient() as any
    const today = new Date().toISOString().split('T')[0]
    const { data, error } = await supabase
      .from('lancamentos')
      .update({ status: 'pago', data_pagamento: today })
      .in('id', selectedIds)
      .select('*, categoria:categorias_financeiro(nome, cor), cliente:clientes(id, nome, empresa), projeto:projetos(id, nome, empresa)')

    setBulkLoading(false)
    if (error) {
      toast.error('Erro ao quitar em lote: ' + error.message)
    } else {
      const updatedMap = new Map((data || []).map((d: Lancamento) => [d.id, d]))
      setLancamentos(prev => prev.map(l => (updatedMap.get(l.id) as Lancamento) || l))
      setSelectedIds([])
      toast.success(`${selectedIds.length} lançamento(s) liquidado(s) com sucesso!`)
    }
  }

  async function handleExcluirEmLote() {
    if (selectedIds.length === 0) return
    if (!confirm(`Deseja realmente EXCLUIR ${selectedIds.length} lançamento(s) selecionado(s)? Esta ação não pode ser desfeita.`)) return

    setBulkLoading(true)
    const supabase = createClient()
    const { error } = await supabase.from('lancamentos').delete().in('id', selectedIds)
    setBulkLoading(false)

    if (error) {
      toast.error('Erro ao excluir em lote: ' + error.message)
    } else {
      const setDel = new Set(selectedIds)
      setLancamentos(prev => prev.filter(l => !setDel.has(l.id)))
      setSelectedIds([])
      toast.success('Lançamentos selecionados excluídos!')
    }
  }

  // Exportação Excel Multi-Abas Nível CFO
  function handleExportarExcelCFO() {
    try {
      const wb = XLSX.utils.book_new()

      // ABA 1: DRE Gerencial do Período
      const dre = calcularDRE(lancamentosPeriodo, clientes)
      const dreRows: any[] = [
        { Rubrica: `DRE GERENCIAL — ${intervalo.label} (${regime.toUpperCase()})`, Valor_R$: '', AV_Perc: '' },
        ...dre.linhas.flatMap(l => [
          {
            Rubrica: l.titulo,
            Valor_R$: Number(l.valor.toFixed(2)),
            AV_Perc: `${l.percReceita.toFixed(1)}%`,
          },
          ...(l.subitens || []).map(s => ({
            Rubrica: `   • ${s.nome}`,
            Valor_R$: Number(s.valor.toFixed(2)),
            AV_Perc: `${s.percReceita.toFixed(1)}%`,
          })),
        ]),
      ]
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(dreRows), '1_DRE_Gerencial')

      // ABA 2: Extrato Detalhado
      const extratoRows = lancamentosExtrato.map(l => ({
        Data_Lancamento: formatDate(l.data_lancamento),
        Vencimento: formatDate(l.data_vencimento || l.data_lancamento),
        Situacao: isLancamentoPago(l) ? 'Pago / Liquidado' : 'Pendente',
        Tipo: l.tipo === 'receita' ? 'Receita (+)' : 'Despesa (-)',
        Natureza:
          l.tipo === 'despesa'
            ? isCustoDiretoOperacional(l)
              ? 'Custo Direto / Variável'
              : 'Despesa Fixa / OPEX'
            : 'Operacional',
        Empresa: getEmpresaLabel(l.empresa as string),
        Divisao_Receita: l.tipo === 'receita' ? identificarDivisaoLancamento(l, clientesMap) : '',
        Descricao: l.descricao,
        Categoria: l.categoria?.nome || 'Sem Categoria',
        Cliente: l.cliente?.nome || '',
        Projeto: l.projeto?.nome || '',
        Valor_R$: l.tipo === 'despesa' ? -Number(l.valor) : Number(l.valor),
      }))
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(extratoRows), '2_Extrato_Detalhado')

      // ABA 3: Rentabilidade por Cliente
      const rent = calcularRentabilidadePorCliente(clientes, lancamentosPeriodo, projetos, empresaFiltro)
      const rentRows = rent.itens.map(r => ({
        Cliente: r.nome,
        Empresa: getEmpresaLabel(r.empresa),
        Status: r.status,
        Contrato_Mensal_R$: r.valorContrato,
        Receita_Periodo_R$: r.receitaPeriodo,
        Custos_Alocados_R$: r.custosAlocados,
        Margem_Contribuicao_R$: r.margemContribuicao,
        Margem_Perc: `${r.margemPerc.toFixed(1)}%`,
        Share_Faturamento_Perc: `${r.participacaoReceitaPerc.toFixed(1)}%`,
      }))
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rentRows), '3_Rentabilidade_Clientes')

      // ABA 4: Carteira de Contratos (MRR)
      const mrrRows = clientes
        .filter(c => empresaFiltro === 'todos' || (c.empresa || 'jota_esportivo') === empresaFiltro)
        .map(c => ({
          Cliente: c.nome,
          Status: c.status,
          Empresa: getEmpresaLabel(c.empresa as string),
          Divisao_Receita: extrairDivisaoDoCliente(c).divisao || 'Não definida',
          Valor_Contrato_Mensal_R$: Number(c.valor_contrato || 0),
          Dia_Vencimento: c.dia_vencimento || 10,
          Forma_Pagamento: c.forma_pagamento || 'PIX',
          Inicio_Vigencia: c.data_inicio_contrato || '',
          Fim_Vigencia: c.data_fim_contrato || 'Contínuo',
        }))
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(mrrRows), '4_Contratos_MRR')

      // ABA 5: Divisões de Receita
      const divRows = resumoDivisoes.map(d => ({
        Divisao: d.nome,
        Receita_Periodo_R$: d.receitaPeriodo,
        Share_Faturamento_Perc: `${d.percReceita.toFixed(1)}%`,
        MRR_Contratado_Mensal_R$: d.mrrContratado,
        Contratos_Ativos: d.qtdContratos,
        Qtd_Lancamentos_Periodo: d.qtdLancamentos,
      }))
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(divRows), '5_Divisoes_Receita')

      const fileName = `Relatorio_CFO_GrupoJota_${empresaFiltro}_${now.toISOString().slice(0, 10)}.xlsx`
      XLSX.writeFile(wb, fileName)
      toast.success('Relatório CFO completo (5 abas) exportado em Excel!')
    } catch (err) {
      console.error('Erro ao exportar:', err)
      toast.error('Erro ao gerar relatório Excel.')
    }
  }

  const allVisibleSelected =
    lancamentosExtrato.length > 0 && lancamentosExtrato.every(l => selectedIds.includes(l.id))

  function toggleSelectAll() {
    if (allVisibleSelected) {
      setSelectedIds([])
    } else {
      setSelectedIds(lancamentosExtrato.map(l => l.id))
    }
  }

  function toggleSelectOne(id: string) {
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]))
  }

  return (
    <div className="space-y-5 animate-fade-in pb-14">
      {/* ═══ BARRA DE CONTROLE EXECUTIVO GLOBAL (EMPRESA + REGIME + AÇÕES) ═══ */}
      <div className="bg-surface border border-border p-4 rounded-xl space-y-3.5 shadow-sm">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          {/* Seletor Multi-Empresa da Holding */}
          <div className="flex items-center gap-1 p-1 bg-surface-elevated rounded-lg border border-border overflow-x-auto">
            {onlyEmpresa === 'jota_esportivo' ? (
              <div className="py-1.5 px-3 rounded-md text-xs font-bold bg-gold-muted text-gold border border-gold/30 flex items-center gap-1.5 whitespace-nowrap">
                <span>⚽ Jota Esportivo</span>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setEmpresaFiltro('todos')}
                  className={`py-1.5 px-3 rounded-md text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap ${
                    empresaFiltro === 'todos'
                      ? 'bg-surface text-text-primary shadow-sm border border-border/80'
                      : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  <Building2 size={13} className="text-gold" />
                  <span>Consolidado Holding</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEmpresaFiltro('jota_esportivo')}
                  className={`py-1.5 px-3 rounded-md text-xs font-bold transition-all whitespace-nowrap ${
                    empresaFiltro === 'jota_esportivo'
                      ? 'bg-gold-muted text-gold border border-gold/30 shadow-gold-glow'
                      : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  ⚽ Jota Esportivo
                </button>
                <button
                  type="button"
                  onClick={() => setEmpresaFiltro('jota_tech')}
                  className={`py-1.5 px-3 rounded-md text-xs font-bold transition-all whitespace-nowrap ${
                    empresaFiltro === 'jota_tech'
                      ? 'bg-cyan-500/15 text-cyan-400 border border-cyan-500/30'
                      : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  💻 Jota Tech
                </button>
                <button
                  type="button"
                  onClick={() => setEmpresaFiltro('holding')}
                  className={`py-1.5 px-3 rounded-md text-xs font-bold transition-all whitespace-nowrap ${
                    empresaFiltro === 'holding'
                      ? 'bg-purple-500/15 text-purple-400 border border-purple-500/30'
                      : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  🏢 Sede / Holding
                </button>
              </>
            )}
          </div>

          {/* Ações Rápidas Globais */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Toggle Regime Contábil */}
            <div
              className="flex items-center p-1 bg-surface-elevated rounded-lg border border-border text-[11px]"
              title="Regime de Caixa considera apenas valores já pagos/recebidos; Competência inclui contas pendentes do período."
            >
              <button
                type="button"
                onClick={() => setRegime('caixa')}
                className={`py-1 px-2.5 rounded font-bold transition-all ${
                  regime === 'caixa'
                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                💵 Caixa (Realizado)
              </button>
              <button
                type="button"
                onClick={() => setRegime('competencia')}
                className={`py-1 px-2.5 rounded font-bold transition-all ${
                  regime === 'competencia'
                    ? 'bg-gold-muted text-gold border border-gold/30'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                📑 Competência
              </button>
            </div>

            {!isVisualizador && (
              <>
                <button
                  type="button"
                  onClick={() => setIsCategoriasModalOpen(true)}
                  className="btn-secondary flex items-center gap-1.5 text-xs py-2 px-3"
                >
                  <Layers size={14} />
                  <span>Categorias</span>
                </button>
                <Link href="/financeiro/importar" className="btn-secondary flex items-center gap-1.5 text-xs py-2 px-3">
                  <Upload size={14} />
                  <span>Importar</span>
                </Link>
              </>
            )}

            <button
              type="button"
              onClick={handleExportarExcelCFO}
              className="btn-secondary flex items-center gap-1.5 text-xs py-2 px-3 border-gold/30 text-gold hover:bg-gold-muted"
              title="Exporta planilha Excel com 4 abas: DRE, Extrato, Rentabilidade por Cliente e Contratos MRR"
            >
              <Download size={14} />
              <span>Exportar CFO (.xlsx)</span>
            </button>

            {!isVisualizador && (
              <>
                <button
                  type="button"
                  onClick={() => handleAbrirNovoLancamento('despesa', 'pago')}
                  className="btn-danger flex items-center gap-1 text-xs py-2 px-3 font-bold"
                >
                  <Plus size={14} />
                  <span>Saída</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleAbrirNovoLancamento('receita', 'pago')}
                  className="btn-primary flex items-center gap-1 text-xs py-2 px-3.5 shadow-gold-glow font-bold"
                >
                  <Plus size={14} />
                  <span>Entrada</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Linha 2 do Topo: Seletor Global de Período (Afeta KPIs, Gráficos, DRE, Rentabilidade, Despesas e Extrato!) */}
        <div className="pt-3 border-t border-border/60 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            {/* Navegador rápido de Mês (< Mês/Ano >) */}
            <div className="flex items-center bg-surface-elevated border border-border rounded-lg p-0.5">
              <button
                type="button"
                onClick={() => navegarMesGlobal(-1)}
                className="p-1.5 rounded hover:bg-surface text-text-secondary hover:text-text-primary transition-colors"
                title="Mês Anterior"
              >
                <ChevronLeft size={14} />
              </button>
              <button
                type="button"
                onClick={() => setFiltroPeriodo(prev => ({ ...prev, modo: 'mes_especifico' }))}
                className={`px-3 py-1 rounded text-xs font-bold flex items-center gap-1.5 transition-all min-w-[145px] justify-center ${
                  filtroPeriodo.modo === 'mes_especifico' ? 'bg-gold text-black shadow-sm' : 'text-text-primary'
                }`}
              >
                <Calendar size={13} />
                <span>
                  {filtroPeriodo.modo === 'mes_especifico'
                    ? intervalo.label
                    : filtroPeriodo.mesAno}
                </span>
              </button>
              <button
                type="button"
                onClick={() => navegarMesGlobal(1)}
                className="p-1.5 rounded hover:bg-surface text-text-secondary hover:text-text-primary transition-colors"
                title="Próximo Mês"
              >
                <ChevronRight size={14} />
              </button>
            </div>

            {/* Atalhos de Período */}
            <div className="flex items-center p-0.5 bg-surface-elevated rounded-lg border border-border text-xs overflow-x-auto">
              <button
                type="button"
                onClick={() => setFiltroPeriodo(p => ({ ...p, modo: 'mes_especifico', mesAno: defaultMesAno }))}
                className={`py-1 px-2.5 rounded font-semibold transition-all whitespace-nowrap ${
                  filtroPeriodo.modo === 'mes_especifico' && filtroPeriodo.mesAno === defaultMesAno
                    ? 'bg-surface text-gold border border-gold/30'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                Este Mês
              </button>
              <button
                type="button"
                onClick={() => setFiltroPeriodo(p => ({ ...p, modo: 'trimestre' }))}
                className={`py-1 px-2.5 rounded font-semibold transition-all whitespace-nowrap ${
                  filtroPeriodo.modo === 'trimestre'
                    ? 'bg-surface text-gold border border-gold/30'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                3 Meses
              </button>
              <button
                type="button"
                onClick={() => setFiltroPeriodo(p => ({ ...p, modo: 'semestre' }))}
                className={`py-1 px-2.5 rounded font-semibold transition-all whitespace-nowrap ${
                  filtroPeriodo.modo === 'semestre'
                    ? 'bg-surface text-gold border border-gold/30'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                6 Meses
              </button>
              <button
                type="button"
                onClick={() => setFiltroPeriodo(p => ({ ...p, modo: 'ano', ano: now.getFullYear() }))}
                className={`py-1 px-2.5 rounded font-semibold transition-all whitespace-nowrap ${
                  filtroPeriodo.modo === 'ano'
                    ? 'bg-surface text-gold border border-gold/30'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                Ano {now.getFullYear()}
              </button>
              <button
                type="button"
                onClick={() => setFiltroPeriodo(p => ({ ...p, modo: 'personalizado' }))}
                className={`py-1 px-2.5 rounded font-semibold transition-all whitespace-nowrap ${
                  filtroPeriodo.modo === 'personalizado'
                    ? 'bg-surface text-gold border border-gold/30'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                Personalizado
              </button>
              <button
                type="button"
                onClick={() => setFiltroPeriodo(p => ({ ...p, modo: 'todos' }))}
                className={`py-1 px-2.5 rounded font-semibold transition-all whitespace-nowrap ${
                  filtroPeriodo.modo === 'todos'
                    ? 'bg-surface text-gold border border-gold/30'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                Tudo
              </button>
            </div>

            {/* Datas customizadas se modo === 'personalizado' */}
            {filtroPeriodo.modo === 'personalizado' && (
              <div className="flex items-center gap-1.5 text-xs">
                <input
                  type="date"
                  value={filtroPeriodo.dataInicio}
                  onChange={e => setFiltroPeriodo(p => ({ ...p, dataInicio: e.target.value }))}
                  className="input py-1 px-2 text-xs w-36"
                />
                <span className="text-text-secondary">até</span>
                <input
                  type="date"
                  value={filtroPeriodo.dataFim}
                  onChange={e => setFiltroPeriodo(p => ({ ...p, dataFim: e.target.value }))}
                  className="input py-1 px-2 text-xs w-36"
                />
              </div>
            )}
          </div>

          <div className="text-[11px] text-text-secondary font-mono">
            Período ativo: <strong className="text-text-primary">{intervalo.label}</strong>
          </div>
        </div>
      </div>

      {/* ═══ NAVEGAÇÃO DE ABAS DO MÓDULO FINANCEIRO (7 PILARES CFO) ═══ */}
      <div className="flex items-center border-b border-border bg-surface px-3 rounded-xl overflow-x-auto">
        <TabButton
          active={abaAtiva === 'visao_geral'}
          onClick={() => setAbaAtiva('visao_geral')}
          icon={<TrendingUp size={14} />}
          label="Painel BI & Extrato"
        />
        <TabButton
          active={abaAtiva === 'dre'}
          onClick={() => setAbaAtiva('dre')}
          icon={<FileSpreadsheet size={14} />}
          label="DRE Gerencial"
          badge="CFO"
          badgeClass="bg-gold-muted text-gold"
        />
        <TabButton
          active={abaAtiva === 'rentabilidade'}
          onClick={() => setAbaAtiva('rentabilidade')}
          icon={<Award size={14} />}
          label="Rentabilidade por Cliente"
        />
        <TabButton
          active={abaAtiva === 'lembretes'}
          onClick={() => setAbaAtiva('lembretes')}
          icon={<Bell size={14} className={alertaPendencias.totalUrgente > 0 ? 'text-amber-400 animate-bounce' : ''} />}
          label="Contas a Pagar & Receber"
          badge={alertaPendencias.totalUrgente > 0 ? String(alertaPendencias.totalUrgente) : undefined}
          badgeClass="bg-danger text-white animate-pulse"
        />
        <TabButton
          active={abaAtiva === 'contratos'}
          onClick={() => setAbaAtiva('contratos')}
          icon={<FileText size={14} />}
          label="Contratos & MRR"
          badge={String(kpisExecutivos.qtdContratosAtivos)}
          badgeClass="bg-gold-muted text-gold"
        />
        <TabButton
          active={abaAtiva === 'despesas'}
          onClick={() => setAbaAtiva('despesas')}
          icon={<TrendingDown size={14} />}
          label="Centros de Custo"
        />
        <TabButton
          active={abaAtiva === 'previsao'}
          onClick={() => setAbaAtiva('previsao')}
          icon={<Calendar size={14} />}
          label="Forecast & Cenários"
          badge="3-12m"
          badgeClass="bg-cyan-500/10 text-cyan-400 border border-cyan-500/20"
        />
        <TabButton
          active={abaAtiva === 'fiscal'}
          onClick={() => setAbaAtiva('fiscal')}
          icon={<Landmark size={14} />}
          label="Fiscal & NFS-e"
          badge="RTC"
          badgeClass="bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
        />
      </div>

      {/* ═══ ABA 1: PAINEL EXECUTIVO BI & EXTRATO OPERACIONAL ═══ */}
      {abaAtiva === 'visao_geral' && (
        <div className="space-y-6 animate-fade-in">
          {/* Banner de Alerta Rápido */}
          {alertaPendencias.totalUrgente > 0 && (
            <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-amber-500/20 text-amber-400 shrink-0">
                  <Bell size={18} />
                </div>
                <div>
                  <p className="text-xs font-bold text-text-primary">
                    Radar de Liquidez: {alertaPendencias.totalUrgente} vencimento(s) exigem ação imediata
                  </p>
                  <p className="text-[11px] text-text-secondary mt-0.5">
                    {alertaPendencias.atrasadasQtd > 0 && (
                      <span className="text-danger font-semibold">
                        🚨 {alertaPendencias.atrasadasQtd} em atraso ({formatCurrency(alertaPendencias.atrasadasValor)}){' '}
                      </span>
                    )}
                    {alertaPendencias.atrasadasQtd > 0 && alertaPendencias.hojeQtd > 0 && <span>• </span>}
                    {alertaPendencias.hojeQtd > 0 && (
                      <span className="text-amber-400 font-semibold">
                        ⚡ {alertaPendencias.hojeQtd} vencendo hoje ({formatCurrency(alertaPendencias.hojeValor)})
                      </span>
                    )}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAbaAtiva('lembretes')}
                className="btn-primary text-xs py-1.5 px-3 whitespace-nowrap shadow-gold-glow shrink-0"
              >
                Abrir Contas & Lembretes &rarr;
              </button>
            </div>
          )}

          {/* LINHA 1 DE KPIS EXECUTIVOS (4 PRINCIPAIS COM COMPARATIVO MoM) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {/* 1. Receita */}
            <div className="card border-success/25">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-text-secondary uppercase tracking-wider">
                  {regime === 'caixa' ? 'Receita Realizada' : 'Receita Competência'}
                </span>
                <DeltaBadge delta={kpisExecutivos.deltaReceita} invert={false} />
              </div>
              <p className="kpi-number text-success mt-2">{formatCurrency(kpisExecutivos.receitas)}</p>
              <p className="text-[11px] text-text-secondary mt-1.5 flex items-center justify-between">
                <span>
                  {kpisExecutivos.pendentesReceita > 0
                    ? `+ ${formatCurrency(kpisExecutivos.pendentesReceita)} pendente`
                    : '100% liquidado no período'}
                </span>
                {intervalo.labelAnterior && <span className="text-[10px] opacity-70">vs {intervalo.labelAnterior}</span>}
              </p>
            </div>

            {/* 2. Despesa */}
            <div className="card border-danger/25">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-text-secondary uppercase tracking-wider">
                  {regime === 'caixa' ? 'Despesa Realizada' : 'Despesa Competência'}
                </span>
                <DeltaBadge delta={kpisExecutivos.deltaDespesa} invert={true} />
              </div>
              <p className="kpi-number text-danger mt-2">{formatCurrency(kpisExecutivos.despesas)}</p>
              <p className="text-[11px] text-text-secondary mt-1.5 flex items-center justify-between">
                <span>
                  {kpisExecutivos.pendentesDespesa > 0
                    ? `+ ${formatCurrency(kpisExecutivos.pendentesDespesa)} a pagar`
                    : 'Sem contas pendentes no período'}
                </span>
                {intervalo.labelAnterior && <span className="text-[10px] opacity-70">vs {intervalo.labelAnterior}</span>}
              </p>
            </div>

            {/* 3. Resultado Líquido & Margem */}
            <div
              className={`card ${
                kpisExecutivos.resultado >= 0 ? 'border-gold/35 shadow-gold-glow' : 'border-danger/35'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-gold uppercase tracking-wider">
                  Resultado Líquido (Caixa)
                </span>
                <span
                  className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded ${
                    kpisExecutivos.resultado >= 0 ? 'bg-gold-muted text-gold' : 'bg-danger/20 text-danger'
                  }`}
                >
                  {kpisExecutivos.margemPerc.toFixed(1)}% margem
                </span>
              </div>
              <p
                className={`kpi-number mt-2 ${
                  kpisExecutivos.resultado >= 0 ? 'text-gold' : 'text-danger'
                }`}
              >
                {formatCurrency(kpisExecutivos.resultado)}
              </p>
              <p className="text-[11px] text-text-secondary mt-1.5 flex items-center justify-between">
                <span>
                  Projetado c/ pendências:{' '}
                  <strong>
                    {formatCurrency(
                      kpisExecutivos.resultado +
                        kpisExecutivos.pendentesReceita -
                        kpisExecutivos.pendentesDespesa
                    )}
                  </strong>
                </span>
              </p>
            </div>

            {/* 4. MRR & ARR */}
            <div className="card border-cyan-500/25">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-cyan-400 uppercase tracking-wider">
                  Receita Recorrente (MRR)
                </span>
                <span className="text-[10px] font-mono font-bold bg-cyan-500/10 text-cyan-400 px-2 py-0.5 rounded">
                  {kpisExecutivos.qtdContratosAtivos} ativos
                </span>
              </div>
              <p className="kpi-number text-cyan-400 mt-2">{formatCurrency(kpisExecutivos.mrr)}</p>
              <p className="text-[11px] text-text-secondary mt-1.5">
                ARR Anualizado: <strong className="text-text-primary">{formatCurrency(kpisExecutivos.arr)}</strong>
              </p>
            </div>
          </div>

          {/* LINHA 2 DE INDICADORES DE SAÚDE FINANCEIRA (4 COMPACTOS) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="card p-3.5 border-border">
              <div className="flex items-center justify-between text-xs text-text-secondary">
                <span className="font-semibold uppercase text-[10px]">Ponto de Equilíbrio</span>
                <Target size={14} className="text-gold" />
              </div>
              <p className="font-display text-base font-bold text-text-primary mt-1 tabular-nums">
                {formatCurrency(kpisExecutivos.pontoEquilibrio)}
              </p>
              <p className="text-[10px] text-text-secondary mt-0.5">
                <strong className={kpisExecutivos.percBreakEven >= 100 ? 'text-success' : 'text-amber-400'}>
                  {kpisExecutivos.percBreakEven.toFixed(0)}%
                </strong>{' '}
                coberto no período
              </p>
            </div>

            <div className="card p-3.5 border-border">
              <div className="flex items-center justify-between text-xs text-text-secondary">
                <span className="font-semibold uppercase text-[10px]">Ticket Médio / Contrato</span>
                <DollarSign size={14} className="text-success" />
              </div>
              <p className="font-display text-base font-bold text-text-primary mt-1 tabular-nums">
                {formatCurrency(kpisExecutivos.ticketMedioContrato)}
              </p>
              <p className="text-[10px] text-text-secondary mt-0.5">Valor médio mensal da carteira ativa</p>
            </div>

            <div className="card p-3.5 border-border">
              <div className="flex items-center justify-between text-xs text-text-secondary">
                <span className="font-semibold uppercase text-[10px]">Inadimplência Atual</span>
                <AlertTriangle
                  size={14}
                  className={alertaPendencias.aReceberAtrasado > 0 ? 'text-danger' : 'text-success'}
                />
              </div>
              <p
                className={`font-display text-base font-bold mt-1 tabular-nums ${
                  alertaPendencias.aReceberAtrasado > 0 ? 'text-danger' : 'text-success'
                }`}
              >
                {formatCurrency(alertaPendencias.aReceberAtrasado)}
              </p>
              <p className="text-[10px] text-text-secondary mt-0.5">
                {kpisExecutivos.taxaInadimplencia.toFixed(1)}% sobre o MRR mensal
              </p>
            </div>

            <div className="card p-3.5 border-border">
              <div className="flex items-center justify-between text-xs text-text-secondary">
                <span className="font-semibold uppercase text-[10px]">OPEX Fixo vs Produção</span>
                <Repeat size={14} className="text-purple-400" />
              </div>
              <p className="font-display text-base font-bold text-text-primary mt-1 tabular-nums">
                {kpisExecutivos.despesas > 0
                  ? `${((kpisExecutivos.despesaFixa / kpisExecutivos.despesas) * 100).toFixed(0)}% Fixo`
                  : '0% Fixo'}
              </p>
              <p className="text-[10px] text-text-secondary mt-0.5">
                Direto: {formatCurrency(kpisExecutivos.custoDireto)} • OPEX: {formatCurrency(kpisExecutivos.despesaFixa)}
              </p>
            </div>
          </div>

          {/* PAINEL DE DIVISÕES DE RECEITA (4 VERTICAIS OFICIAIS + OUTRAS) */}
          <div className="card p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-bold text-text-primary flex items-center gap-2">
                  <span>Divisões de Receita — Faturamento & MRR por Vertical</span>
                </h3>
                <p className="text-[11px] text-text-secondary">
                  Clique em uma divisão para filtrar diretamente os lançamentos do extrato abaixo
                </p>
              </div>
              {divisaoExtratoFiltro !== 'todas' && (
                <button
                  type="button"
                  onClick={() => setDivisaoExtratoFiltro('todas')}
                  className="text-xs font-bold text-gold hover:underline self-start sm:self-auto"
                >
                  ✕ Limpar filtro ({divisaoExtratoFiltro})
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
              {resumoDivisoes.slice(0, 4).map(div => {
                const isSelected = divisaoExtratoFiltro === div.nome
                return (
                  <button
                    key={div.nome}
                    type="button"
                    onClick={() => {
                      if (isSelected) {
                        setDivisaoExtratoFiltro('todas')
                      } else {
                        setTipoFiltro('receita')
                        setDivisaoExtratoFiltro(div.nome)
                      }
                    }}
                    className={`p-3.5 rounded-xl border text-left transition-all ${
                      isSelected
                        ? 'border-gold bg-gold-muted shadow-gold-glow'
                        : 'border-border bg-surface-elevated/60 hover:border-border-hover'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-text-primary flex items-center gap-1.5 truncate">
                        <span>{div.icone}</span>
                        <span className="truncate">{div.nome}</span>
                      </span>
                      <span
                        className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-surface"
                        style={{ color: div.cor }}
                      >
                        {div.percReceita.toFixed(0)}%
                      </span>
                    </div>

                    <p className="font-display text-lg font-bold mt-2 tabular-nums" style={{ color: div.cor }}>
                      {formatCurrency(div.receitaPeriodo)}
                    </p>

                    <div className="w-full h-1.5 bg-surface rounded-full overflow-hidden mt-2">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${Math.min(100, Math.max(div.receitaPeriodo > 0 ? 4 : 0, div.percReceita))}%`,
                          backgroundColor: div.cor,
                        }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[10px] text-text-secondary mt-2">
                      <span>MRR: <strong>{formatCurrency(div.mrrContratado)}</strong></span>
                      <span>{div.qtdContratos} contrato(s)</span>
                    </div>
                  </button>
                )
              })}
            </div>

            {resumoDivisoes[4] && resumoDivisoes[4].receitaPeriodo > 0 && (
              <div className="flex items-center justify-between pt-2 border-t border-border/60 text-xs text-text-secondary">
                <span>
                  ⚡ Outras Receitas & Projetos Extras (Sistemas, Taxas Avulsas, Contratos ainda sem divisão definida):
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setTipoFiltro('receita')
                    setDivisaoExtratoFiltro(
                      divisaoExtratoFiltro === 'Outras Receitas / Projetos'
                        ? 'todas'
                        : 'Outras Receitas / Projetos'
                    )
                  }}
                  className="font-mono font-bold text-purple-400 hover:underline"
                >
                  {formatCurrency(resumoDivisoes[4].receitaPeriodo)} ({resumoDivisoes[4].percReceita.toFixed(0)}%)
                </button>
              </div>
            )}
          </div>

          {/* CENTRAL GRÁFICA DE BI (4 GRÁFICOS INTERATIVOS) */}
          <FinanceiroGraficos
            lancamentosHistorico={lancamentosHistoricoEmpresa}
            lancamentosPeriodo={lancamentosPeriodo}
            lancamentosPeriodoComPendentes={lancamentosPeriodoTodosStatus}
            categorias={categorias}
            clientes={clientes}
            regime={regime}
            mesEspecifico={filtroPeriodo.modo === 'mes_especifico' ? filtroPeriodo.mesAno : null}
          />

          {/* ═══ EXTRATO OPERACIONAL DE MOVIMENTAÇÕES (COM STATUS, LOTE E TOTALIZADOR) ═══ */}
          <div className="space-y-3">
            {/* Barra de Filtros do Extrato */}
            <div className="flex flex-col xl:flex-row gap-3 xl:items-center justify-between bg-surface border border-border p-4 rounded-xl">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative min-w-[210px] flex-1 sm:flex-initial">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" size={14} />
                  <input
                    type="text"
                    placeholder="Buscar descrição, cliente ou projeto..."
                    value={searchTerm}
                    onChange={e => setSearchTerm(e.target.value)}
                    className="input pl-9 py-1.5 text-xs"
                  />
                </div>

                {/* Tipo */}
                <div className="flex items-center p-0.5 bg-surface-elevated rounded-lg border border-border text-xs">
                  <button
                    type="button"
                    onClick={() => setTipoFiltro('todos')}
                    className={`py-1 px-2.5 rounded font-semibold ${
                      tipoFiltro === 'todos' ? 'bg-surface text-text-primary shadow-sm' : 'text-text-secondary'
                    }`}
                  >
                    Todos
                  </button>
                  <button
                    type="button"
                    onClick={() => setTipoFiltro('receita')}
                    className={`py-1 px-2.5 rounded font-semibold ${
                      tipoFiltro === 'receita' ? 'bg-success text-black font-bold' : 'text-text-secondary'
                    }`}
                  >
                    Entradas
                  </button>
                  <button
                    type="button"
                    onClick={() => setTipoFiltro('despesa')}
                    className={`py-1 px-2.5 rounded font-semibold ${
                      tipoFiltro === 'despesa' ? 'bg-danger text-white font-bold' : 'text-text-secondary'
                    }`}
                  >
                    Saídas
                  </button>
                </div>

                {/* Situação */}
                <div className="flex items-center p-0.5 bg-surface-elevated rounded-lg border border-border text-xs">
                  <button
                    type="button"
                    onClick={() => setStatusExtratoFiltro('todos')}
                    className={`py-1 px-2.5 rounded font-semibold ${
                      statusExtratoFiltro === 'todos' ? 'bg-surface text-text-primary shadow-sm' : 'text-text-secondary'
                    }`}
                  >
                    Pagos + Pend.
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusExtratoFiltro('pago')}
                    className={`py-1 px-2.5 rounded font-semibold ${
                      statusExtratoFiltro === 'pago' ? 'bg-emerald-500/20 text-emerald-400 font-bold' : 'text-text-secondary'
                    }`}
                  >
                    Liquidados
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusExtratoFiltro('pendente')}
                    className={`py-1 px-2.5 rounded font-semibold ${
                      statusExtratoFiltro === 'pendente' ? 'bg-amber-500/20 text-amber-400 font-bold' : 'text-text-secondary'
                    }`}
                  >
                    Pendentes
                  </button>
                </div>

                {/* Divisão de Receita */}
                <select
                  value={divisaoExtratoFiltro}
                  onChange={e => {
                    const v = e.target.value
                    setDivisaoExtratoFiltro(v)
                    if (v !== 'todas') setTipoFiltro('receita')
                  }}
                  className="input py-1.5 pr-7 text-xs bg-surface-elevated font-medium max-w-[185px]"
                >
                  <option value="todas">Divisão: Todas</option>
                  {DIVISOES_RECEITA_OFICIAIS.map(d => (
                    <option key={d.nome} value={d.nome}>
                      {d.icone} {d.nome}
                    </option>
                  ))}
                  <option value="Outras Receitas / Projetos">⚡ Outras / Projetos</option>
                </select>

                {/* Categoria */}
                <select
                  value={categoriaFiltro}
                  onChange={e => setCategoriaFiltro(e.target.value)}
                  className="input py-1.5 pr-7 text-xs bg-surface-elevated font-medium max-w-[170px]"
                >
                  <option value="todos">Categoria: Todas</option>
                  {categorias.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </select>

                {/* Cliente */}
                <select
                  value={clienteExtratoFiltro}
                  onChange={e => setClienteExtratoFiltro(e.target.value)}
                  className="input py-1.5 pr-7 text-xs bg-surface-elevated font-medium max-w-[170px]"
                >
                  <option value="todos">Cliente: Todos</option>
                  {clientes.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </select>
              </div>

              <span className="text-xs text-text-secondary font-mono shrink-0">
                {lancamentosExtrato.length} registro(s)
              </span>
            </div>

            {/* Barra de Ações em Lote quando há seleção */}
            {selectedIds.length > 0 && !isVisualizador && (
              <div className="p-3 rounded-xl bg-gold-muted border border-gold/40 flex flex-wrap items-center justify-between gap-3 animate-fade-in">
                <span className="text-xs font-bold text-gold">
                  ✓ {selectedIds.length} lançamento(s) selecionado(s)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={bulkLoading}
                    onClick={handleQuitarEmLote}
                    className="btn-primary text-xs py-1.5 px-3 flex items-center gap-1.5"
                  >
                    <Check size={13} />
                    <span>Liquidar Selecionados</span>
                  </button>
                  <button
                    type="button"
                    disabled={bulkLoading}
                    onClick={handleExcluirEmLote}
                    className="btn-danger text-xs py-1.5 px-3 flex items-center gap-1.5"
                  >
                    <Trash2 size={13} />
                    <span>Excluir Selecionados</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedIds([])}
                    className="btn-ghost text-xs py-1.5 px-2.5"
                  >
                    Limpar
                  </button>
                </div>
              </div>
            )}

            {/* Tabela de Extrato */}
            <div className="card p-0 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border bg-surface text-[10px] uppercase tracking-wider text-text-secondary">
                      {!isVisualizador && (
                        <th className="py-3.5 pl-4 pr-2 w-8">
                          <input
                            type="checkbox"
                            checked={allVisibleSelected}
                            onChange={toggleSelectAll}
                            className="checkbox"
                          />
                        </th>
                      )}
                      <th className="text-left px-4 py-3.5">Data</th>
                      <th className="text-left px-4 py-3.5">Situação</th>
                      <th className="text-left px-4 py-3.5">Descrição</th>
                      <th className="text-left px-4 py-3.5">Unidade</th>
                      <th className="text-left px-4 py-3.5">Categoria</th>
                      <th className="text-left px-4 py-3.5">Cliente / Projeto</th>
                      <th className="text-right px-4 py-3.5">Valor</th>
                      {!isVisualizador && <th className="text-right px-5 py-3.5">Ações</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {lancamentosExtrato.length === 0 ? (
                      <tr>
                        <td colSpan={isVisualizador ? 7 : 9} className="px-5 py-12 text-center text-text-secondary italic">
                          Nenhum lançamento encontrado para os filtros atuais.
                        </td>
                      </tr>
                    ) : (
                      lancamentosExtrato.map(l => {
                        const emp = l.empresa || 'jota_esportivo'
                        const pago = isLancamentoPago(l)
                        const today = new Date().toISOString().split('T')[0]
                        const venc = l.data_vencimento || l.data_lancamento
                        const atrasado = !pago && venc < today
                        const isSel = selectedIds.includes(l.id)

                        return (
                          <tr
                            key={l.id}
                            className={`hover:bg-surface-elevated/40 transition-colors ${
                              isSel ? 'bg-gold/[0.06]' : !pago ? 'bg-amber-500/[0.02]' : ''
                            }`}
                          >
                            {!isVisualizador && (
                              <td className="py-3 pl-4 pr-2">
                                <input
                                  type="checkbox"
                                  checked={isSel}
                                  onChange={() => toggleSelectOne(l.id)}
                                  className="checkbox"
                                />
                              </td>
                            )}
                            <td className="px-4 py-3 text-text-secondary font-mono whitespace-nowrap">
                              {formatDate(l.data_lancamento)}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              {pago ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                                  <CheckCircle2 size={11} />
                                  <span>Liquidado</span>
                                </span>
                              ) : atrasado ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-danger/15 text-danger border border-danger/30">
                                  <AlertTriangle size={11} />
                                  <span>Vencido</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30">
                                  <Clock size={11} />
                                  <span>Pendente</span>
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 font-medium text-text-primary">
                              <div className="flex items-center gap-1.5">
                                <span>{l.descricao}</span>
                                {l.is_recorrente && (
                                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-300 border border-purple-500/30 font-bold">
                                    Fixo
                                  </span>
                                )}
                                {l.comprovante_url && (
                                  <a
                                    href={l.comprovante_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-gold hover:underline inline-flex items-center"
                                    title="Abrir comprovante"
                                  >
                                    <ExternalLink size={12} />
                                  </a>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              {emp === 'jota_tech' && (
                                <span className="badge border border-cyan-500/30 bg-cyan-500/10 text-cyan-400 text-[10px]">
                                  💻 Tech
                                </span>
                              )}
                              {emp === 'holding' && (
                                <span className="badge border border-purple-500/30 bg-purple-500/10 text-purple-400 text-[10px]">
                                  🏢 Holding
                                </span>
                              )}
                              {emp === 'jota_esportivo' && (
                                <span className="badge border border-gold/30 bg-gold-muted text-gold text-[10px]">
                                  ⚽ Esportivo
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              {l.categoria ? (
                                <span className="flex items-center gap-1.5">
                                  <span
                                    className="w-2 h-2 rounded-full shrink-0"
                                    style={{ backgroundColor: l.categoria.cor || '#C9A84C' }}
                                  />
                                  <span className="text-text-secondary">{l.categoria.nome}</span>
                                </span>
                              ) : (
                                <span className="text-text-secondary/50">—</span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-text-secondary">
                              {l.cliente?.nome || l.projeto?.nome || '—'}
                            </td>
                            <td
                              className={`px-4 py-3 text-right font-display font-bold tabular-nums text-sm whitespace-nowrap ${
                                l.tipo === 'receita' ? 'text-success' : 'text-danger'
                              }`}
                            >
                              {l.tipo === 'despesa' ? '−' : '+'}
                              {formatCurrency(l.valor)}
                            </td>
                            {!isVisualizador && (
                              <td className="px-5 py-3 text-right whitespace-nowrap">
                                <div className="flex items-center justify-end gap-1">
                                  {!pago && (
                                    <button
                                      type="button"
                                      onClick={() => handleDarBaixaRapidaExtrato(l)}
                                      className="p-1.5 text-emerald-400 hover:bg-emerald-500/15 rounded-lg transition-colors"
                                      title="Dar Baixa / Marcar como Liquidado"
                                    >
                                      <Check size={14} />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleEditarLancamento(l)}
                                    className="p-1.5 text-text-secondary hover:text-text-primary rounded-lg hover:bg-surface transition-colors"
                                    title="Editar Lançamento"
                                  >
                                    <Edit2 size={13} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleExcluirLancamento(l.id, l.descricao)}
                                    className="p-1.5 text-text-secondary hover:text-danger rounded-lg hover:bg-danger/10 transition-colors"
                                    title="Excluir Lançamento"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </div>
                              </td>
                            )}
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Rodapé Totalizador Dinâmico da Tabela */}
              {lancamentosExtrato.length > 0 && (
                <div className="px-5 py-3.5 bg-surface-elevated border-t border-border flex flex-wrap items-center justify-between gap-4 text-xs">
                  <span className="text-text-secondary font-medium">
                    Resumo dos <strong>{lancamentosExtrato.length}</strong> lançamentos listados:
                  </span>
                  <div className="flex flex-wrap items-center gap-5 font-mono tabular-nums">
                    <span>
                      Entradas: <strong className="text-success">+{formatCurrency(totaisExtrato.entradas)}</strong>
                    </span>
                    <span>
                      Saídas: <strong className="text-danger">−{formatCurrency(totaisExtrato.saidas)}</strong>
                    </span>
                    <span className="border-l border-border pl-4 font-display text-sm">
                      Saldo Lista:{' '}
                      <strong className={totaisExtrato.saldo >= 0 ? 'text-gold' : 'text-danger'}>
                        {formatCurrency(totaisExtrato.saldo)}
                      </strong>
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ═══ ABA 2: DRE GERENCIAL ═══ */}
      {abaAtiva === 'dre' && (
        <FinanceiroDRE
          lancamentosPeriodo={lancamentosPeriodo}
          lancamentosPeriodoAnterior={lancamentosPeriodoAnterior}
          lancamentosHistoricoEmpresa={lancamentosHistoricoEmpresa}
          clientes={clientes}
          configFiscal={configFiscal}
          empresaFiltro={empresaFiltro}
          periodoLabel={intervalo.label}
          periodoAnteriorLabel={intervalo.labelAnterior}
          regime={regime}
        />
      )}

      {/* ═══ ABA 3: RENTABILIDADE POR CLIENTE & PROJETO ═══ */}
      {abaAtiva === 'rentabilidade' && (
        <FinanceiroRentabilidade
          clientes={clientes}
          lancamentosPeriodo={lancamentosPeriodo}
          projetos={projetos}
          empresaFiltro={empresaFiltro}
          periodoLabel={intervalo.label}
        />
      )}

      {/* ═══ ABA 4: CONTAS A PAGAR & RECEBER (LEMBRETES) ═══ */}
      {abaAtiva === 'lembretes' && (
        <FinanceiroLembretes
          lancamentos={lancamentos}
          clientes={clientes}
          cobrancas={cobrancas}
          categorias={categorias}
          filtroEmpresaGlobal={empresaFiltro}
          currentUserId={currentUserId}
          isVisualizador={isVisualizador}
          onlyEmpresa={onlyEmpresa}
          onLancamentoUpdated={upsertLancamentoLocal}
          onLancamentoSynced={upsertLancamentoLocal}
          onLancamentoDeleted={id => setLancamentos(prev => prev.filter(l => l.id !== id))}
          onCobrancaUpdated={cobrancaSalva => {
            setCobrancas(prev => {
              const exists = prev.some(c => c.id === cobrancaSalva.id)
              return exists ? prev.map(c => (c.id === cobrancaSalva.id ? cobrancaSalva : c)) : [cobrancaSalva, ...prev]
            })
          }}
          onAbrirNovoLancamento={(tipo, st) => handleAbrirNovoLancamento(tipo, st)}
        />
      )}

      {/* ═══ ABA 5: CONTRATOS & CLIENTES (MRR) ═══ */}
      {abaAtiva === 'contratos' && (
        <FinanceiroContratos
          clientes={clientes}
          projetos={projetos}
          cobrancas={cobrancas}
          categorias={categorias}
          filtroEmpresaGlobal={empresaFiltro}
          currentUserId={currentUserId}
          onClientesChange={setClientes}
          onCobrancasChange={setCobrancas}
          onLancamentoCreated={upsertLancamentoLocal}
          onLancamentoSynced={upsertLancamentoLocal}
          onLancamentoRemovedByCobrancaId={cobId =>
            setLancamentos(prev => prev.filter(l => l.cobranca_id !== cobId))
          }
          isVisualizador={isVisualizador}
        />
      )}

      {/* ═══ ABA 6: DESPESAS & CENTROS DE CUSTO ═══ */}
      {abaAtiva === 'despesas' && (
        <FinanceiroDespesas
          lancamentosPeriodo={lancamentosPeriodoTodosStatus}
          categorias={categorias}
          periodoLabel={intervalo.label}
          onNovaDespesa={() => handleAbrirNovoLancamento('despesa', 'pago')}
          onEditarLancamento={handleEditarLancamento}
          isVisualizador={isVisualizador}
        />
      )}

      {/* ═══ ABA 7: PREVISÃO FINANCEIRA & CENÁRIOS (FORECAST) ═══ */}
      {abaAtiva === 'previsao' && (
        <FinanceiroPrevisao
          clientes={clientes}
          lancamentos={lancamentos}
          filtroEmpresaGlobal={empresaFiltro}
        />
      )}

      {/* ═══ ABA 8: CENTRAL FISCAL, REFORMA TRIBUTÁRIA & DANFSe ═══ */}
      {abaAtiva === 'fiscal' && (
        <FinanceiroFiscal
          clientes={clientes}
          lancamentos={lancamentos}
          configFiscal={configFiscal}
          onConfigFiscalChange={setConfigFiscal}
          empresaFiltroGlobal={empresaFiltro}
        />
      )}

      {/* Modais Integrados */}
      <LancamentoModal
        isOpen={isLancamentoModalOpen}
        onClose={() => {
          setIsLancamentoModalOpen(false)
          setLancamentoParaEditar(null)
        }}
        onSuccess={salvo => upsertLancamentoLocal(salvo)}
        categorias={categorias}
        clientes={clientes}
        projetos={projetos}
        currentUserId={currentUserId}
        lancamentoParaEditar={lancamentoParaEditar}
        defaultEmpresa={empresaFiltro === 'todos' ? 'jota_esportivo' : empresaFiltro}
        defaultTipo={modalDefaultTipo}
        defaultStatus={modalDefaultStatus}
      />

      <CategoriasModal
        isOpen={isCategoriasModalOpen}
        onClose={() => setIsCategoriasModalOpen(false)}
        categorias={categorias}
        onCategoriasChange={setCategorias}
      />
    </div>
  )
}

function TabButton({
  active,
  onClick,
  icon,
  label,
  badge,
  badgeClass,
}: {
  active: boolean
  onClick: () => void
  icon: React.ReactNode
  label: string
  badge?: string
  badgeClass?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`py-3.5 px-3.5 text-xs font-bold transition-all border-b-2 whitespace-nowrap flex items-center gap-2 ${
        active
          ? 'border-gold text-gold'
          : 'border-transparent text-text-secondary hover:text-text-primary'
      }`}
    >
      {icon}
      <span>{label}</span>
      {badge && (
        <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold ${badgeClass || ''}`}>
          {badge}
        </span>
      )}
    </button>
  )
}

function DeltaBadge({ delta, invert }: { delta: number | null; invert: boolean }) {
  if (delta === null) {
    return <span className="text-[10px] font-mono text-text-secondary/50">—</span>
  }
  const isGood = invert ? delta <= 0 : delta >= 0
  return (
    <span
      className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${
        delta === 0
          ? 'bg-surface-elevated text-text-secondary'
          : isGood
          ? 'bg-success/15 text-success'
          : 'bg-danger/15 text-danger'
      }`}
    >
      {delta > 0 ? <TrendingUp size={10} /> : delta < 0 ? <TrendingDown size={10} /> : null}
      <span>{delta > 0 ? `+${delta.toFixed(1)}%` : `${delta.toFixed(1)}%`}</span>
    </span>
  )
}
