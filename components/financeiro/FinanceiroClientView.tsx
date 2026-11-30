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
      {/* ═══ CABEÇALHO ERP DE CONTROLADORIA ═══ */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-1">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-text-secondary">
            <span>Controladoria</span>
            <span className="text-border">/</span>
            <span>{empresaFiltro === 'todos' ? 'Consolidado Holding' : getEmpresaLabel(empresaFiltro)}</span>
            <span className="text-border">/</span>
            <span>{regime === 'caixa' ? 'Regime de Caixa' : 'Competência'}</span>
          </div>
          <h1 className="text-xl font-semibold text-text-primary tracking-tight mt-1">
            Gestão Financeira
          </h1>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {!isVisualizador && (
            <>
              <button
                type="button"
                onClick={() => setIsCategoriasModalOpen(true)}
                className="btn-secondary flex items-center gap-1.5"
              >
                <Layers size={13} className="text-text-secondary" />
                <span>Plano de Contas</span>
              </button>
              <Link href="/financeiro/importar" className="btn-secondary flex items-center gap-1.5">
                <Upload size={13} className="text-text-secondary" />
                <span>Importar</span>
              </Link>
            </>
          )}

          <button
            type="button"
            onClick={handleExportarExcelCFO}
            className="btn-secondary flex items-center gap-1.5"
            title="Exporta planilha Excel com 5 abas: DRE, Extrato, Rentabilidade por Cliente, Contratos MRR e Divisões de Receita"
          >
            <Download size={13} className="text-text-secondary" />
            <span>Exportar .xlsx</span>
          </button>

          {!isVisualizador && (
            <>
              <button
                type="button"
                onClick={() => handleAbrirNovoLancamento('despesa', 'pago')}
                className="btn-secondary flex items-center gap-1.5 border-border hover:border-danger/50 hover:text-danger"
              >
                <Plus size={13} />
                <span>Lançar Saída</span>
              </button>
              <button
                type="button"
                onClick={() => handleAbrirNovoLancamento('receita', 'pago')}
                className="btn-primary flex items-center gap-1.5"
              >
                <Plus size={13} />
                <span>Lançar Entrada</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* ═══ BARRA DE PARÂMETROS ERP (UNIDADE | REGIME | PERÍODO) ═══ */}
      <div className="bg-surface border border-border rounded-md divide-y xl:divide-y-0 xl:divide-x divide-border grid grid-cols-1 xl:grid-cols-[auto_auto_1fr]">
        {/* Bloco 1: Unidade */}
        <div className="px-3.5 py-2.5 flex items-center gap-2.5 overflow-x-auto">
          <span className="text-[10px] font-mono uppercase tracking-wider text-text-secondary shrink-0">
            Unidade
          </span>
          <div className="flex items-center gap-0.5 p-0.5 bg-background rounded border border-border">
            {onlyEmpresa === 'jota_esportivo' ? (
              <span className="py-1 px-2.5 rounded text-xs font-medium bg-surface-elevated text-text-primary whitespace-nowrap">
                Jota Esportivo
              </span>
            ) : (
              <>
                {(
                  [
                    { id: 'todos', label: 'Consolidado' },
                    { id: 'jota_esportivo', label: 'Esportivo' },
                    { id: 'jota_tech', label: 'Tech' },
                    { id: 'holding', label: 'Holding' },
                  ] as const
                ).map(item => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setEmpresaFiltro(item.id)}
                    className={`py-1 px-2.5 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                      empresaFiltro === item.id
                        ? 'bg-text-primary text-background'
                        : 'text-text-secondary hover:text-text-primary'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </>
            )}
          </div>
        </div>

        {/* Bloco 2: Regime */}
        <div className="px-3.5 py-2.5 flex items-center gap-2.5">
          <span className="text-[10px] font-mono uppercase tracking-wider text-text-secondary shrink-0">
            Regime
          </span>
          <div
            className="flex items-center p-0.5 bg-background rounded border border-border text-xs"
            title="Regime de Caixa considera apenas valores liquidados; Competência inclui contas pendentes do período."
          >
            <button
              type="button"
              onClick={() => setRegime('caixa')}
              className={`py-1 px-2.5 rounded font-medium transition-colors ${
                regime === 'caixa'
                  ? 'bg-surface-elevated text-text-primary border border-border'
                  : 'text-text-secondary border border-transparent hover:text-text-primary'
              }`}
            >
              Caixa
            </button>
            <button
              type="button"
              onClick={() => setRegime('competencia')}
              className={`py-1 px-2.5 rounded font-medium transition-colors ${
                regime === 'competencia'
                  ? 'bg-surface-elevated text-text-primary border border-border'
                  : 'text-text-secondary border border-transparent hover:text-text-primary'
              }`}
            >
              Competência
            </button>
          </div>
        </div>

        {/* Bloco 3: Período */}
        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2.5 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] font-mono uppercase tracking-wider text-text-secondary shrink-0">
              Período
            </span>

            <div className="flex items-center bg-background border border-border rounded p-0.5">
              <button
                type="button"
                onClick={() => navegarMesGlobal(-1)}
                className="p-1 rounded hover:bg-surface-elevated text-text-secondary hover:text-text-primary transition-colors"
                title="Mês Anterior"
              >
                <ChevronLeft size={13} />
              </button>
              <button
                type="button"
                onClick={() => setFiltroPeriodo(prev => ({ ...prev, modo: 'mes_especifico' }))}
                className={`px-2.5 py-1 rounded text-xs font-medium flex items-center gap-1.5 transition-colors min-w-[132px] justify-center ${
                  filtroPeriodo.modo === 'mes_especifico'
                    ? 'bg-text-primary text-background'
                    : 'text-text-primary'
                }`}
              >
                <Calendar size={12} />
                <span>
                  {filtroPeriodo.modo === 'mes_especifico'
                    ? intervalo.label
                    : filtroPeriodo.mesAno}
                </span>
              </button>
              <button
                type="button"
                onClick={() => navegarMesGlobal(1)}
                className="p-1 rounded hover:bg-surface-elevated text-text-secondary hover:text-text-primary transition-colors"
                title="Próximo Mês"
              >
                <ChevronRight size={13} />
              </button>
            </div>

            <div className="flex items-center p-0.5 bg-background rounded border border-border text-xs overflow-x-auto">
              <button
                type="button"
                onClick={() => setFiltroPeriodo(p => ({ ...p, modo: 'mes_especifico', mesAno: defaultMesAno }))}
                className={`py-1 px-2 rounded font-medium transition-colors whitespace-nowrap ${
                  filtroPeriodo.modo === 'mes_especifico' && filtroPeriodo.mesAno === defaultMesAno
                    ? 'bg-surface-elevated text-text-primary'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                Atual
              </button>
              <button
                type="button"
                onClick={() => setFiltroPeriodo(p => ({ ...p, modo: 'trimestre' }))}
                className={`py-1 px-2 rounded font-medium transition-colors whitespace-nowrap ${
                  filtroPeriodo.modo === 'trimestre'
                    ? 'bg-surface-elevated text-text-primary'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                3M
              </button>
              <button
                type="button"
                onClick={() => setFiltroPeriodo(p => ({ ...p, modo: 'semestre' }))}
                className={`py-1 px-2 rounded font-medium transition-colors whitespace-nowrap ${
                  filtroPeriodo.modo === 'semestre'
                    ? 'bg-surface-elevated text-text-primary'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                6M
              </button>
              <button
                type="button"
                onClick={() => setFiltroPeriodo(p => ({ ...p, modo: 'ano', ano: now.getFullYear() }))}
                className={`py-1 px-2 rounded font-medium transition-colors whitespace-nowrap ${
                  filtroPeriodo.modo === 'ano'
                    ? 'bg-surface-elevated text-text-primary'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                {now.getFullYear()}
              </button>
              <button
                type="button"
                onClick={() => setFiltroPeriodo(p => ({ ...p, modo: 'personalizado' }))}
                className={`py-1 px-2 rounded font-medium transition-colors whitespace-nowrap ${
                  filtroPeriodo.modo === 'personalizado'
                    ? 'bg-surface-elevated text-text-primary'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                Custom
              </button>
              <button
                type="button"
                onClick={() => setFiltroPeriodo(p => ({ ...p, modo: 'todos' }))}
                className={`py-1 px-2 rounded font-medium transition-colors whitespace-nowrap ${
                  filtroPeriodo.modo === 'todos'
                    ? 'bg-surface-elevated text-text-primary'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                Tudo
              </button>
            </div>

            {filtroPeriodo.modo === 'personalizado' && (
              <div className="flex items-center gap-1.5 text-xs">
                <input
                  type="date"
                  value={filtroPeriodo.dataInicio}
                  onChange={e => setFiltroPeriodo(p => ({ ...p, dataInicio: e.target.value }))}
                  className="input py-1 px-2 text-xs w-32"
                />
                <span className="text-text-secondary">–</span>
                <input
                  type="date"
                  value={filtroPeriodo.dataFim}
                  onChange={e => setFiltroPeriodo(p => ({ ...p, dataFim: e.target.value }))}
                  className="input py-1 px-2 text-xs w-32"
                />
              </div>
            )}
          </div>

          <span className="text-[11px] text-text-secondary font-mono hidden 2xl:inline">
            {intervalo.label}
          </span>
        </div>
      </div>

      {/* ═══ NAVEGAÇÃO DE MÓDULOS DO ERP FINANCEIRO ═══ */}
      <div className="flex items-center border-b border-border overflow-x-auto gap-0.5">
        <TabButton
          active={abaAtiva === 'visao_geral'}
          onClick={() => setAbaAtiva('visao_geral')}
          icon={<TrendingUp size={13} />}
          label="Visão Geral & Razão"
        />
        <TabButton
          active={abaAtiva === 'dre'}
          onClick={() => setAbaAtiva('dre')}
          icon={<FileSpreadsheet size={13} />}
          label="DRE Gerencial"
        />
        <TabButton
          active={abaAtiva === 'rentabilidade'}
          onClick={() => setAbaAtiva('rentabilidade')}
          icon={<Award size={13} />}
          label="Rentabilidade"
        />
        <TabButton
          active={abaAtiva === 'lembretes'}
          onClick={() => setAbaAtiva('lembretes')}
          icon={<Bell size={13} />}
          label="Contas a Pagar & Receber"
          badge={alertaPendencias.totalUrgente > 0 ? String(alertaPendencias.totalUrgente) : undefined}
          badgeClass="bg-danger/15 text-danger border border-danger/30"
        />
        <TabButton
          active={abaAtiva === 'contratos'}
          onClick={() => setAbaAtiva('contratos')}
          icon={<FileText size={13} />}
          label="Contratos & MRR"
          badge={String(kpisExecutivos.qtdContratosAtivos)}
          badgeClass="bg-surface-elevated text-text-secondary border border-border"
        />
        <TabButton
          active={abaAtiva === 'despesas'}
          onClick={() => setAbaAtiva('despesas')}
          icon={<TrendingDown size={13} />}
          label="Centros de Custo"
        />
        <TabButton
          active={abaAtiva === 'previsao'}
          onClick={() => setAbaAtiva('previsao')}
          icon={<Calendar size={13} />}
          label="Forecast"
        />
        <TabButton
          active={abaAtiva === 'fiscal'}
          onClick={() => setAbaAtiva('fiscal')}
          icon={<Landmark size={13} />}
          label="Fiscal & NFS-e"
        />
      </div>

      {/* ═══ ABA 1: PAINEL EXECUTIVO ERP & RAZÃO OPERACIONAL ═══ */}
      {abaAtiva === 'visao_geral' && (
        <div className="space-y-4 animate-fade-in">
          {/* Alerta Operacional Discreto */}
          {alertaPendencias.totalUrgente > 0 && (
            <div className="px-4 py-2.5 rounded-md border border-border bg-surface flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-2 h-2 rounded-full bg-danger shrink-0" />
                <div className="text-xs flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="font-medium text-text-primary">
                    {alertaPendencias.totalUrgente} vencimento(s) requerem liquidação:
                  </span>
                  <span className="font-mono text-text-secondary tabular-nums">
                    {alertaPendencias.atrasadasQtd > 0 && (
                      <span className="text-danger">
                        {alertaPendencias.atrasadasQtd} em atraso ({formatCurrency(alertaPendencias.atrasadasValor)})
                      </span>
                    )}
                    {alertaPendencias.atrasadasQtd > 0 && alertaPendencias.hojeQtd > 0 && <span> • </span>}
                    {alertaPendencias.hojeQtd > 0 && (
                      <span className="text-warning">
                        {alertaPendencias.hojeQtd} vencem hoje ({formatCurrency(alertaPendencias.hojeValor)})
                      </span>
                    )}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAbaAtiva('lembretes')}
                className="text-xs font-medium text-text-primary hover:underline whitespace-nowrap shrink-0"
              >
                Abrir Contas &rarr;
              </button>
            </div>
          )}

          {/* FAIXA CONTÍNUA DE INDICADORES ERP (METRIC STRIP — 4 PRINCIPAIS + 4 SECUNDÁRIOS) */}
          <div className="bg-surface border border-border rounded-md overflow-hidden">
            {/* Linha Principal: 4 Macro KPIs com divisores 1px */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-border">
              {/* 1. Receita */}
              <div className="p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono font-medium text-text-secondary uppercase tracking-wider">
                    {regime === 'caixa' ? 'Receita Realizada' : 'Receita Competência'}
                  </span>
                  <DeltaBadge delta={kpisExecutivos.deltaReceita} invert={false} />
                </div>
                <p className="kpi-number mt-2">{formatCurrency(kpisExecutivos.receitas)}</p>
                <div className="text-[11px] text-text-secondary mt-2 flex items-center justify-between gap-2">
                  <span className="truncate">
                    {kpisExecutivos.pendentesReceita > 0
                      ? `+ ${formatCurrency(kpisExecutivos.pendentesReceita)} a receber`
                      : '100% liquidado'}
                  </span>
                  {intervalo.labelAnterior && (
                    <span className="text-[10px] font-mono opacity-70 shrink-0">vs {intervalo.labelAnterior}</span>
                  )}
                </div>
              </div>

              {/* 2. Despesa */}
              <div className="p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono font-medium text-text-secondary uppercase tracking-wider">
                    {regime === 'caixa' ? 'Despesa Realizada' : 'Despesa Competência'}
                  </span>
                  <DeltaBadge delta={kpisExecutivos.deltaDespesa} invert={true} />
                </div>
                <p className="kpi-number mt-2">{formatCurrency(kpisExecutivos.despesas)}</p>
                <div className="text-[11px] text-text-secondary mt-2 flex items-center justify-between gap-2">
                  <span className="truncate">
                    {kpisExecutivos.pendentesDespesa > 0
                      ? `+ ${formatCurrency(kpisExecutivos.pendentesDespesa)} a pagar`
                      : 'Sem pendências'}
                  </span>
                  {intervalo.labelAnterior && (
                    <span className="text-[10px] font-mono opacity-70 shrink-0">vs {intervalo.labelAnterior}</span>
                  )}
                </div>
              </div>

              {/* 3. Resultado Líquido & Margem */}
              <div className="p-4 sm:p-5 bg-surface-elevated/30">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono font-medium text-text-secondary uppercase tracking-wider">
                    Resultado Líquido
                  </span>
                  <span
                    className={`text-[10px] font-mono font-medium px-1.5 py-0.5 rounded border ${
                      kpisExecutivos.resultado >= 0
                        ? 'bg-success/10 text-success border-success/20'
                        : 'bg-danger/10 text-danger border-danger/20'
                    }`}
                  >
                    {kpisExecutivos.margemPerc.toFixed(1)}%
                  </span>
                </div>
                <p
                  className={`kpi-number mt-2 ${
                    kpisExecutivos.resultado >= 0 ? 'text-text-primary' : 'text-danger'
                  }`}
                >
                  {formatCurrency(kpisExecutivos.resultado)}
                </p>
                <p className="text-[11px] text-text-secondary mt-2 truncate">
                  Projetado:{' '}
                  <span className="text-text-primary font-mono">
                    {formatCurrency(
                      kpisExecutivos.resultado +
                        kpisExecutivos.pendentesReceita -
                        kpisExecutivos.pendentesDespesa
                    )}
                  </span>
                </p>
              </div>

              {/* 4. MRR & ARR */}
              <div className="p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono font-medium text-text-secondary uppercase tracking-wider">
                    Receita Recorrente (MRR)
                  </span>
                  <span className="text-[10px] font-mono text-text-secondary bg-surface-elevated border border-border px-1.5 py-0.5 rounded">
                    {kpisExecutivos.qtdContratosAtivos} ativos
                  </span>
                </div>
                <p className="kpi-number mt-2">{formatCurrency(kpisExecutivos.mrr)}</p>
                <p className="text-[11px] text-text-secondary mt-2">
                  ARR Anual:{' '}
                  <span className="text-text-primary font-mono">{formatCurrency(kpisExecutivos.arr)}</span>
                </p>
              </div>
            </div>

            {/* Faixa Secundária Acoplada: 4 Indicadores de Saúde Financeira */}
            <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-border border-t border-border bg-background/40">
              <div className="px-4 py-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-text-secondary">
                    Ponto de Equilíbrio
                  </p>
                  <p className="text-sm font-mono font-semibold text-text-primary mt-0.5 tabular-nums">
                    {formatCurrency(kpisExecutivos.pontoEquilibrio)}
                  </p>
                </div>
                <span
                  className={`text-[11px] font-mono shrink-0 ${
                    kpisExecutivos.percBreakEven >= 100 ? 'text-success' : 'text-warning'
                  }`}
                >
                  {kpisExecutivos.percBreakEven.toFixed(0)}%
                </span>
              </div>

              <div className="px-4 py-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-text-secondary">
                    Ticket Médio / Contrato
                  </p>
                  <p className="text-sm font-mono font-semibold text-text-primary mt-0.5 tabular-nums">
                    {formatCurrency(kpisExecutivos.ticketMedioContrato)}
                  </p>
                </div>
                <DollarSign size={13} className="text-text-secondary shrink-0" />
              </div>

              <div className="px-4 py-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-text-secondary">
                    Inadimplência Atual
                  </p>
                  <p
                    className={`text-sm font-mono font-semibold mt-0.5 tabular-nums ${
                      alertaPendencias.aReceberAtrasado > 0 ? 'text-danger' : 'text-text-primary'
                    }`}
                  >
                    {formatCurrency(alertaPendencias.aReceberAtrasado)}
                  </p>
                </div>
                <span className="text-[11px] font-mono text-text-secondary shrink-0">
                  {kpisExecutivos.taxaInadimplencia.toFixed(1)}%
                </span>
              </div>

              <div className="px-4 py-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-text-secondary">
                    Estrutura de Custos
                  </p>
                  <p className="text-sm font-mono font-semibold text-text-primary mt-0.5 tabular-nums">
                    {kpisExecutivos.despesas > 0
                      ? `${((kpisExecutivos.despesaFixa / kpisExecutivos.despesas) * 100).toFixed(0)}% OPEX Fixo`
                      : '0% OPEX'}
                  </p>
                </div>
                <span className="text-[10px] font-mono text-text-secondary truncate">
                  Dir. {formatCurrency(kpisExecutivos.custoDireto)}
                </span>
              </div>
            </div>
          </div>

          {/* PAINEL DE DIVISÕES DE RECEITA (GRADE ERP CONTÍNUA) */}
          <div className="bg-surface border border-border rounded-md overflow-hidden">
            <div className="px-4 py-3 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-surface-elevated/40">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-semibold text-text-primary uppercase tracking-wider">
                  Divisões de Receita
                </h3>
                <span className="text-[11px] text-text-secondary hidden sm:inline">
                  — Faturamento e MRR por vertical (clique para filtrar o razão)
                </span>
              </div>
              {divisaoExtratoFiltro !== 'todas' && (
                <button
                  type="button"
                  onClick={() => setDivisaoExtratoFiltro('todas')}
                  className="text-xs font-medium text-text-primary hover:underline self-start sm:self-auto"
                >
                  Limpar filtro ({divisaoExtratoFiltro})
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-border">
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
                    className={`p-4 text-left transition-colors ${
                      isSelected
                        ? 'bg-surface-elevated'
                        : 'hover:bg-surface-elevated/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-text-primary flex items-center gap-2 truncate">
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: div.cor }} />
                        <span className="truncate">{div.nome}</span>
                      </span>
                      <span className="text-[11px] font-mono text-text-secondary">
                        {div.percReceita.toFixed(0)}%
                      </span>
                    </div>

                    <p className="text-base font-mono font-semibold text-text-primary mt-2 tabular-nums">
                      {formatCurrency(div.receitaPeriodo)}
                    </p>

                    <div className="w-full h-1 bg-background rounded-full overflow-hidden mt-2.5">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${Math.min(100, Math.max(div.receitaPeriodo > 0 ? 4 : 0, div.percReceita))}%`,
                          backgroundColor: div.cor,
                        }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-text-secondary mt-2">
                      <span>MRR <strong className="text-text-primary font-mono font-medium">{formatCurrency(div.mrrContratado)}</strong></span>
                      <span>{div.qtdContratos} contr.</span>
                    </div>
                  </button>
                )
              })}
            </div>

            {resumoDivisoes[4] && resumoDivisoes[4].receitaPeriodo > 0 && (
              <div className="px-4 py-2.5 border-t border-border bg-background/40 flex items-center justify-between text-xs text-text-secondary">
                <span>Outras Receitas & Projetos Extras (sem vertical vinculada):</span>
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
                  className="font-mono font-medium text-text-primary hover:underline"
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

          {/* ═══ RAZÃO / EXTRATO OPERACIONAL DE MOVIMENTAÇÕES ═══ */}
          <div className="bg-surface border border-border rounded-md overflow-hidden">
            {/* Barra de Filtros Acoplada ao Razão */}
            <div className="px-4 py-3 border-b border-border bg-surface-elevated/40 flex flex-col xl:flex-row gap-2.5 xl:items-center justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-[210px] flex-1 sm:flex-initial">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-text-secondary" size={13} />
                  <input
                    type="text"
                    placeholder="Filtrar descrição, cliente ou projeto..."
                    value={searchTerm}
                    onChange={e => setSearchTerm(e.target.value)}
                    className="input pl-8 py-1 text-xs"
                  />
                </div>

                {/* Tipo */}
                <div className="flex items-center p-0.5 bg-background rounded border border-border text-xs">
                  <button
                    type="button"
                    onClick={() => setTipoFiltro('todos')}
                    className={`py-1 px-2 rounded font-medium ${
                      tipoFiltro === 'todos' ? 'bg-surface-elevated text-text-primary' : 'text-text-secondary'
                    }`}
                  >
                    Todos
                  </button>
                  <button
                    type="button"
                    onClick={() => setTipoFiltro('receita')}
                    className={`py-1 px-2 rounded font-medium ${
                      tipoFiltro === 'receita' ? 'bg-surface-elevated text-success' : 'text-text-secondary'
                    }`}
                  >
                    Entradas
                  </button>
                  <button
                    type="button"
                    onClick={() => setTipoFiltro('despesa')}
                    className={`py-1 px-2 rounded font-medium ${
                      tipoFiltro === 'despesa' ? 'bg-surface-elevated text-danger' : 'text-text-secondary'
                    }`}
                  >
                    Saídas
                  </button>
                </div>

                {/* Situação */}
                <div className="flex items-center p-0.5 bg-background rounded border border-border text-xs">
                  <button
                    type="button"
                    onClick={() => setStatusExtratoFiltro('todos')}
                    className={`py-1 px-2 rounded font-medium ${
                      statusExtratoFiltro === 'todos' ? 'bg-surface-elevated text-text-primary' : 'text-text-secondary'
                    }`}
                  >
                    Todos
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusExtratoFiltro('pago')}
                    className={`py-1 px-2 rounded font-medium ${
                      statusExtratoFiltro === 'pago' ? 'bg-surface-elevated text-text-primary' : 'text-text-secondary'
                    }`}
                  >
                    Liquidados
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusExtratoFiltro('pendente')}
                    className={`py-1 px-2 rounded font-medium ${
                      statusExtratoFiltro === 'pendente' ? 'bg-surface-elevated text-warning' : 'text-text-secondary'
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
                  className="input py-1 pr-7 text-xs bg-background max-w-[175px]"
                >
                  <option value="todas">Divisão: Todas</option>
                  {DIVISOES_RECEITA_OFICIAIS.map(d => (
                    <option key={d.nome} value={d.nome}>
                      {d.nome}
                    </option>
                  ))}
                  <option value="Outras Receitas / Projetos">Outras / Projetos</option>
                </select>

                {/* Categoria */}
                <select
                  value={categoriaFiltro}
                  onChange={e => setCategoriaFiltro(e.target.value)}
                  className="input py-1 pr-7 text-xs bg-background max-w-[160px]"
                >
                  <option value="todos">Conta: Todas</option>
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
                  className="input py-1 pr-7 text-xs bg-background max-w-[160px]"
                >
                  <option value="todos">Cliente: Todos</option>
                  {clientes.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </select>
              </div>

              <span className="text-[11px] text-text-secondary font-mono shrink-0">
                {lancamentosExtrato.length} lançamento(s)
              </span>
            </div>

            {/* Barra de Ações em Lote quando há seleção */}
            {selectedIds.length > 0 && !isVisualizador && (
              <div className="px-4 py-2.5 bg-surface-elevated border-b border-border flex flex-wrap items-center justify-between gap-3 animate-fade-in">
                <span className="text-xs font-medium text-text-primary font-mono">
                  {selectedIds.length} selecionado(s)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={bulkLoading}
                    onClick={handleQuitarEmLote}
                    className="btn-primary py-1 px-2.5 flex items-center gap-1.5"
                  >
                    <Check size={12} />
                    <span>Liquidar</span>
                  </button>
                  <button
                    type="button"
                    disabled={bulkLoading}
                    onClick={handleExcluirEmLote}
                    className="btn-danger py-1 px-2.5 flex items-center gap-1.5"
                  >
                    <Trash2 size={12} />
                    <span>Excluir</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedIds([])}
                    className="btn-ghost py-1 px-2"
                  >
                    Limpar
                  </button>
                </div>
              </div>
            )}

            {/* Tabela de Extrato (Estilo Razão Contábil) */}
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border bg-background/60 text-[10px] font-mono uppercase tracking-wider text-text-secondary">
                    {!isVisualizador && (
                      <th className="py-2.5 pl-4 pr-2 w-8">
                        <input
                          type="checkbox"
                          checked={allVisibleSelected}
                          onChange={toggleSelectAll}
                          className="checkbox"
                        />
                      </th>
                    )}
                    <th className="text-left px-3 py-2.5">Data</th>
                    <th className="text-left px-3 py-2.5">Status</th>
                    <th className="text-left px-3 py-2.5">Histórico / Descrição</th>
                    <th className="text-left px-3 py-2.5">Unidade</th>
                    <th className="text-left px-3 py-2.5">Plano de Contas</th>
                    <th className="text-left px-3 py-2.5">Entidade</th>
                    <th className="text-right px-4 py-2.5">Valor (R$)</th>
                    {!isVisualizador && <th className="text-right px-4 py-2.5">Ações</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {lancamentosExtrato.length === 0 ? (
                    <tr>
                      <td colSpan={isVisualizador ? 7 : 9} className="px-5 py-12 text-center text-text-secondary">
                        Nenhum lançamento encontrado para os filtros aplicados.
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
                          className={`hover:bg-surface-elevated/60 transition-colors ${
                            isSel ? 'bg-surface-elevated' : ''
                          }`}
                        >
                          {!isVisualizador && (
                            <td className="py-2.5 pl-4 pr-2">
                              <input
                                type="checkbox"
                                checked={isSel}
                                onChange={() => toggleSelectOne(l.id)}
                                className="checkbox"
                              />
                            </td>
                          )}
                          <td className="px-3 py-2.5 text-text-secondary font-mono whitespace-nowrap">
                            {formatDate(l.data_lancamento)}
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            {pago ? (
                              <span className="inline-flex items-center gap-1.5 text-[11px] text-text-secondary">
                                <span className="w-1.5 h-1.5 rounded-full bg-success" />
                                <span>Liquidado</span>
                              </span>
                            ) : atrasado ? (
                              <span className="inline-flex items-center gap-1.5 text-[11px] text-danger font-medium">
                                <span className="w-1.5 h-1.5 rounded-full bg-danger" />
                                <span>Vencido</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 text-[11px] text-warning">
                                <span className="w-1.5 h-1.5 rounded-full bg-warning" />
                                <span>Pendente</span>
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 font-medium text-text-primary">
                            <div className="flex items-center gap-1.5">
                              <span>{l.descricao}</span>
                              {l.is_recorrente && (
                                <span className="text-[10px] px-1.5 py-0.2 rounded bg-surface-elevated text-text-secondary border border-border font-mono">
                                  FIXO
                                </span>
                              )}
                              {l.comprovante_url && (
                                <a
                                  href={l.comprovante_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-text-secondary hover:text-text-primary inline-flex items-center"
                                  title="Abrir comprovante"
                                >
                                  <ExternalLink size={11} />
                                </a>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            <span className="text-[11px] text-text-secondary">
                              {emp === 'jota_tech' ? 'Jota Tech' : emp === 'holding' ? 'Holding' : 'Jota Esportivo'}
                            </span>
                          </td>
                          <td className="px-3 py-2.5">
                            {l.categoria ? (
                              <span className="flex items-center gap-1.5">
                                <span
                                  className="w-1.5 h-1.5 rounded-full shrink-0"
                                  style={{ backgroundColor: l.categoria.cor || '#A1A1AA' }}
                                />
                                <span className="text-text-secondary">{l.categoria.nome}</span>
                              </span>
                            ) : (
                              <span className="text-text-secondary/50">—</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-text-secondary">
                            {l.cliente?.nome || l.projeto?.nome || '—'}
                          </td>
                          <td
                            className={`px-4 py-2.5 text-right font-mono font-medium tabular-nums text-xs whitespace-nowrap ${
                              l.tipo === 'receita' ? 'text-success' : 'text-text-primary'
                            }`}
                          >
                            {l.tipo === 'despesa' ? '−' : '+'}
                            {formatCurrency(l.valor)}
                          </td>
                          {!isVisualizador && (
                            <td className="px-4 py-2.5 text-right whitespace-nowrap">
                              <div className="flex items-center justify-end gap-0.5">
                                {!pago && (
                                  <button
                                    type="button"
                                    onClick={() => handleDarBaixaRapidaExtrato(l)}
                                    className="p-1.5 text-success hover:bg-success/10 rounded transition-colors"
                                    title="Liquidar Lançamento"
                                  >
                                    <Check size={13} />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleEditarLancamento(l)}
                                  className="p-1.5 text-text-secondary hover:text-text-primary rounded hover:bg-surface-elevated transition-colors"
                                  title="Editar"
                                >
                                  <Edit2 size={12} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleExcluirLancamento(l.id, l.descricao)}
                                  className="p-1.5 text-text-secondary hover:text-danger rounded hover:bg-danger/10 transition-colors"
                                  title="Excluir"
                                >
                                  <Trash2 size={12} />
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

            {/* Rodapé Totalizador Contábil */}
            {lancamentosExtrato.length > 0 && (
              <div className="px-4 py-2.5 bg-surface-elevated/50 border-t border-border flex flex-wrap items-center justify-between gap-4 text-xs">
                <span className="text-text-secondary font-mono text-[11px]">
                  {lancamentosExtrato.length} REGISTRO(S) LISTADO(S)
                </span>
                <div className="flex flex-wrap items-center gap-5 font-mono tabular-nums text-xs">
                  <span className="text-text-secondary">
                    Entradas: <strong className="text-success font-medium">+{formatCurrency(totaisExtrato.entradas)}</strong>
                  </span>
                  <span className="text-text-secondary">
                    Saídas: <strong className="text-text-primary font-medium">−{formatCurrency(totaisExtrato.saidas)}</strong>
                  </span>
                  <span className="border-l border-border pl-4 text-text-secondary">
                    Saldo:{' '}
                    <strong className={totaisExtrato.saldo >= 0 ? 'text-text-primary font-semibold' : 'text-danger font-semibold'}>
                      {formatCurrency(totaisExtrato.saldo)}
                    </strong>
                  </span>
                </div>
              </div>
            )}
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
      className={`py-2.5 px-3 text-xs font-medium transition-colors border-b-2 whitespace-nowrap flex items-center gap-1.5 ${
        active
          ? 'border-text-primary text-text-primary'
          : 'border-transparent text-text-secondary hover:text-text-primary'
      }`}
    >
      <span className={active ? 'text-text-primary' : 'text-text-secondary'}>{icon}</span>
      <span>{label}</span>
      {badge && (
        <span className={`text-[10px] px-1.5 py-0.5 rounded font-mono font-medium ${badgeClass || ''}`}>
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
