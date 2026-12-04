import type { Lancamento, CategoriaFinanceiro, Cliente, Projeto, Cobranca, EmpresaGrupo } from '@/types'

export type RegimeContabil = 'caixa' | 'competencia'

export type DivisaoReceitaNome =
  | 'Gestão de Tráfego'
  | 'Gestão de Redes Sociais'
  | 'Sistemas'
  | 'Gestão de Atletas'

export const DIVISOES_RECEITA_OFICIAIS: {
  nome: DivisaoReceitaNome
  cor: string
  icone: string
  curto: string
}[] = [
  { nome: 'Gestão de Tráfego', cor: '#FAFAFA', icone: '', curto: 'Tráfego' },
  { nome: 'Gestão de Redes Sociais', cor: '#D4D4D8', icone: '', curto: 'Redes Sociais' },
  { nome: 'Sistemas', cor: '#A1A1AA', icone: '', curto: 'Sistemas' },
  { nome: 'Gestão de Atletas', cor: '#71717A', icone: '', curto: 'Atletas' },
]

function normalizarTexto(s?: string | null): string {
  if (!s) return ''
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

export function matchDivisaoOficial(texto?: string | null): DivisaoReceitaNome | null {
  const n = normalizarTexto(texto)
  if (!n) return null
  if (n.includes('trafego')) return 'Gestão de Tráfego'
  if (n.includes('redes sociais') || n.includes('rede social')) return 'Gestão de Redes Sociais'
  if (n.includes('sistema') || n.includes('gestao de midia') || n === 'midias' || n === 'midia') return 'Sistemas'
  if (n.includes('atleta')) return 'Gestão de Atletas'
  return null
}

/**
 * Extrai o segmento comercial limpo e a Divisão de Receita de um cliente
 * (suportando tanto coluna dedicada `divisao_receita` quanto fallback embutido em `segmento`).
 */
export function extrairDivisaoDoCliente(cliente?: Partial<Cliente> | null): {
  divisao: DivisaoReceitaNome | null
  segmentoLimpo: string
} {
  if (!cliente) return { divisao: null, segmentoLimpo: '' }
  const rawSeg = cliente.segmento || ''

  // Tag explícita [DIV:...] caso coluna divisao_receita ainda não exista no banco
  const tagMatch = rawSeg.match(/\[DIV:([^\]]+)\]/i)
  const segSemTag = rawSeg.replace(/\s*\[DIV:[^\]]+\]/gi, '').trim()

  const divCol = matchDivisaoOficial((cliente as any).divisao_receita)
  if (divCol) return { divisao: divCol, segmentoLimpo: segSemTag }

  if (tagMatch?.[1]) {
    const divTag = matchDivisaoOficial(tagMatch[1])
    if (divTag) return { divisao: divTag, segmentoLimpo: segSemTag }
  }

  const divSeg = matchDivisaoOficial(segSemTag)
  return { divisao: divSeg, segmentoLimpo: segSemTag }
}

export function empacotarDivisaoNoSegmento(
  segmentoOriginal: string | null | undefined,
  divisao: DivisaoReceitaNome | '' | null
): string | null {
  const base = (segmentoOriginal || '').replace(/\s*\[DIV:[^\]]+\]/gi, '').trim()
  if (!divisao) return base || null
  return base ? `${base} [DIV:${divisao}]` : `[DIV:${divisao}]`
}

/**
 * Identifica a qual Divisão de Receita pertence um lançamento de receita.
 */
export function identificarDivisaoLancamento(
  l: Lancamento,
  clientesMap?: Map<string, Cliente>
): DivisaoReceitaNome | 'Outras Receitas / Projetos' {
  const fromCat = matchDivisaoOficial(l.categoria?.nome)
  if (fromCat) return fromCat

  if (l.cliente_id && clientesMap?.has(l.cliente_id)) {
    const cli = clientesMap.get(l.cliente_id)!
    const { divisao } = extrairDivisaoDoCliente(cli)
    // Se for recebimento contratual/mensalidade do cliente, herda a divisão do contrato dele
    if (divisao && (l.cobranca_id || /mensalidade/i.test(l.descricao || ''))) {
      return divisao
    }
  }

  return 'Outras Receitas / Projetos'
}

export interface ResumoDivisaoItem {
  nome: DivisaoReceitaNome | 'Outras Receitas / Projetos'
  cor: string
  icone: string
  receitaPeriodo: number
  percReceita: number
  mrrContratado: number
  qtdContratos: number
  qtdLancamentos: number
  categoriaId?: string
}

export function calcularResumoDivisoesReceita(
  lancamentosPeriodo: Lancamento[],
  clientes: Cliente[],
  categorias: CategoriaFinanceiro[],
  empresaFiltro: string
): ResumoDivisaoItem[] {
  const cliMap = new Map<string, Cliente>()
  clientes.forEach(c => cliMap.set(c.id, c))

  const recLancs = lancamentosPeriodo.filter(l => l.tipo === 'receita' && l.status !== 'cancelado')
  const totalReceita = recLancs.reduce((s, l) => s + Number(l.valor || 0), 0)

  const buckets = new Map<string, ResumoDivisaoItem>()
  DIVISOES_RECEITA_OFICIAIS.forEach(d => {
    const cat = categorias.find(c => c.tipo === 'receita' && matchDivisaoOficial(c.nome) === d.nome)
    buckets.set(d.nome, {
      nome: d.nome,
      cor: d.cor,
      icone: d.icone,
      receitaPeriodo: 0,
      percReceita: 0,
      mrrContratado: 0,
      qtdContratos: 0,
      qtdLancamentos: 0,
      categoriaId: cat?.id,
    })
  })

  buckets.set('Outras Receitas / Projetos', {
    nome: 'Outras Receitas / Projetos',
    cor: '#64748B',
    icone: '',
    receitaPeriodo: 0,
    percReceita: 0,
    mrrContratado: 0,
    qtdContratos: 0,
    qtdLancamentos: 0,
  })

  recLancs.forEach(l => {
    const div = identificarDivisaoLancamento(l, cliMap)
    const item = buckets.get(div)!
    item.receitaPeriodo += Number(l.valor || 0)
    item.qtdLancamentos += 1
  })

  clientes.forEach(c => {
    if (c.status !== 'ativo' || !c.valor_contrato || c.valor_contrato <= 0) return
    const emp = c.empresa || 'jota_esportivo'
    if (empresaFiltro !== 'todos' && emp !== empresaFiltro) return
    const { divisao } = extrairDivisaoDoCliente(c)
    const key = divisao || 'Outras Receitas / Projetos'
    const item = buckets.get(key)!
    item.mrrContratado += Number(c.valor_contrato || 0)
    item.qtdContratos += 1
  })

  return Array.from(buckets.values()).map(item => ({
    ...item,
    percReceita: totalReceita > 0 ? (item.receitaPeriodo / totalReceita) * 100 : 0,
  }))
}

export type ModoPeriodo =
  | 'mes_especifico'
  | 'trimestre'
  | 'semestre'
  | 'ano'
  | 'personalizado'
  | 'todos'

export interface FiltroPeriodoState {
  modo: ModoPeriodo
  mesAno: string // YYYY-MM (usado quando modo === 'mes_especifico')
  ano: number // YYYY (usado quando modo === 'ano')
  dataInicio: string // YYYY-MM-DD (usado quando modo === 'personalizado')
  dataFim: string // YYYY-MM-DD (usado quando modo === 'personalizado')
}

export const MONTH_SHORT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
export const MONTH_FULL = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
]

export const DISTINCT_CHART_PALETTE = [
  '#FAFAFA', // Pure White
  '#D4D4D8', // Platinum
  '#A1A1AA', // Silver
  '#71717A', // Graphite
  '#52525B', // Zinc Dark
  '#22C55E', // Accounting Green
  '#EF4444', // Accounting Red
  '#E4E4E7', // Light Silver
  '#94A3B8', // Cool Slate
  '#64748B', // Slate
  '#3F3F46', // Charcoal
  '#D97706', // Muted Amber
]

/**
 * Faz o parse seguro de valores monetários em formato brasileiro ou internacional.
 * Ex: "1.450,00" -> 1450 | "1.450" -> 1450 | "299,90" -> 299.9 | "299.9" -> 299.9
 */
export function parseCurrencyBR(raw: string | number | null | undefined): number {
  if (typeof raw === 'number') return isNaN(raw) ? 0 : raw
  if (!raw) return 0
  let s = String(raw).trim().replace(/[R$\s]/g, '')
  if (!s) return 0

  if (s.includes(',') && s.includes('.')) {
    // Formato 1.450,50 -> ponto é milhar, vírgula é decimal
    s = s.replace(/\./g, '').replace(',', '.')
  } else if (s.includes(',')) {
    // Formato 1450,50 -> vírgula é decimal
    s = s.replace(',', '.')
  } else if (s.includes('.')) {
    // Se tiver ponto seguido de exatamente 3 dígitos no final (ex: "1.450" ou "12.000"), trata como milhar brasileiro
    const parts = s.split('.')
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3 && parts[0].length >= 1)) {
      s = s.replace(/\./g, '')
    }
  }

  const num = parseFloat(s)
  return isNaN(num) ? 0 : num
}

export function getEmpresaLabel(emp?: string | null): string {
  if (emp === 'jota_tech') return 'Jota Tech'
  if (emp === 'holding') return 'Holding'
  return 'Jota Esportivo'
}

/**
 * Verifica se o lançamento já foi efetivamente liquidado (pago/recebido).
 * Lançamentos antigos sem campo status explícito e sem vencimento pendente são considerados pagos.
 */
export function isLancamentoPago(l: Lancamento): boolean {
  if (l.status === 'cancelado') return false
  if (l.status === 'pendente') return false
  return true
}

/**
 * Retorna a data de referência contábil de um lançamento conforme o regime escolhido.
 */
export function getDataEfetiva(l: Lancamento, regime: RegimeContabil): string {
  if (regime === 'caixa') {
    if (isLancamentoPago(l)) {
      return (l.data_pagamento ? l.data_pagamento.slice(0, 10) : l.data_lancamento) || ''
    }
    return l.data_vencimento || l.data_lancamento || ''
  }
  return l.data_lancamento || l.data_vencimento || ''
}

/**
 * Calcula o intervalo [inicio, fim] (YYYY-MM-DD) do período selecionado e do período imediatamente anterior equivalente.
 */
export function getIntervaloPeriodo(filtro: FiltroPeriodoState): {
  inicio: string | null
  fim: string | null
  inicioAnterior: string | null
  fimAnterior: string | null
  label: string
  labelAnterior: string
} {
  const now = new Date()

  if (filtro.modo === 'todos') {
    return {
      inicio: null,
      fim: null,
      inicioAnterior: null,
      fimAnterior: null,
      label: 'Histórico Completo',
      labelAnterior: ''
    }
  }

  if (filtro.modo === 'mes_especifico') {
    const [y, m] = filtro.mesAno.split('-').map(Number)
    const inicio = `${y}-${String(m).padStart(2, '0')}-01`
    const lastDay = new Date(y, m, 0).getDate()
    const fim = `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`

    const prevDate = new Date(y, m - 2, 1)
    const py = prevDate.getFullYear()
    const pm = prevDate.getMonth() + 1
    const prevLast = new Date(py, pm, 0).getDate()
    const inicioAnterior = `${py}-${String(pm).padStart(2, '0')}-01`
    const fimAnterior = `${py}-${String(pm).padStart(2, '0')}-${String(prevLast).padStart(2, '0')}`

    return {
      inicio,
      fim,
      inicioAnterior,
      fimAnterior,
      label: `${MONTH_FULL[m - 1]} de ${y}`,
      labelAnterior: `${MONTH_SHORT[pm - 1]}/${String(py).slice(-2)}`
    }
  }

  if (filtro.modo === 'trimestre') {
    const endY = now.getFullYear()
    const endM = now.getMonth() + 1
    const startD = new Date(endY, endM - 3, 1)
    const inicio = `${startD.getFullYear()}-${String(startD.getMonth() + 1).padStart(2, '0')}-01`
    const lastDay = new Date(endY, endM, 0).getDate()
    const fim = `${endY}-${String(endM).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`

    const prevStart = new Date(endY, endM - 6, 1)
    const prevEnd = new Date(endY, endM - 3, 0)
    const inicioAnterior = prevStart.toISOString().slice(0, 10)
    const fimAnterior = prevEnd.toISOString().slice(0, 10)

    return {
      inicio,
      fim,
      inicioAnterior,
      fimAnterior,
      label: 'Últimos 3 Meses',
      labelAnterior: 'Trimestre anterior'
    }
  }

  if (filtro.modo === 'semestre') {
    const endY = now.getFullYear()
    const endM = now.getMonth() + 1
    const startD = new Date(endY, endM - 6, 1)
    const inicio = `${startD.getFullYear()}-${String(startD.getMonth() + 1).padStart(2, '0')}-01`
    const lastDay = new Date(endY, endM, 0).getDate()
    const fim = `${endY}-${String(endM).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`

    const prevStart = new Date(endY, endM - 12, 1)
    const prevEnd = new Date(endY, endM - 6, 0)
    return {
      inicio,
      fim,
      inicioAnterior: prevStart.toISOString().slice(0, 10),
      fimAnterior: prevEnd.toISOString().slice(0, 10),
      label: 'Últimos 6 Meses',
      labelAnterior: 'Semestre anterior'
    }
  }

  if (filtro.modo === 'ano') {
    const y = filtro.ano
    return {
      inicio: `${y}-01-01`,
      fim: `${y}-12-31`,
      inicioAnterior: `${y - 1}-01-01`,
      fimAnterior: `${y - 1}-12-31`,
      label: `Ano ${y}`,
      labelAnterior: `Ano ${y - 1}`
    }
  }

  // Personalizado
  const ini = filtro.dataInicio || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`
  const fim = filtro.dataFim || now.toISOString().slice(0, 10)
  const dIni = new Date(ini + 'T00:00:00')
  const dFim = new Date(fim + 'T00:00:00')
  const spanDays = Math.max(1, Math.round((dFim.getTime() - dIni.getTime()) / 86400000) + 1)
  const prevFim = new Date(dIni.getTime() - 86400000)
  const prevIni = new Date(prevFim.getTime() - (spanDays - 1) * 86400000)

  return {
    inicio: ini,
    fim,
    inicioAnterior: prevIni.toISOString().slice(0, 10),
    fimAnterior: prevFim.toISOString().slice(0, 10),
    label: `${ini.split('-').reverse().join('/')} até ${fim.split('-').reverse().join('/')}`,
    labelAnterior: 'Período anterior'
  }
}

export function filtrarLancamentosIntervalo(
  lancamentos: Lancamento[],
  inicio: string | null,
  fim: string | null,
  empresaFiltro: string,
  regime: RegimeContabil,
  incluirPendentesNoPeriodo = false
): Lancamento[] {
  return lancamentos.filter(l => {
    if (l.status === 'cancelado') return false
    const emp = l.empresa || 'jota_esportivo'
    if (empresaFiltro !== 'todos' && emp !== empresaFiltro) return false

    if (regime === 'caixa' && !incluirPendentesNoPeriodo && !isLancamentoPago(l)) {
      return false
    }

    if (!inicio || !fim) return true
    const dataRef = getDataEfetiva(l, regime)
    if (!dataRef) return true
    return dataRef >= inicio && dataRef <= fim
  })
}

export function calcVariacaoPerc(atual: number, anterior: number): number | null {
  if (anterior === 0) return atual > 0 ? 100 : null
  return ((atual - anterior) / Math.abs(anterior)) * 100
}

/**
 * Classifica se uma despesa é Custo Direto Operacional (CSP) ou Despesa Operacional/Fixa (OPEX).
 */
export function isCustoDiretoOperacional(l: Lancamento): boolean {
  if (l.tipo !== 'despesa') return false
  const catNome = (l.categoria?.nome || '').toLowerCase()
  const desc = (l.descricao || '').toLowerCase()

  // Categorias tipicamente ligadas à entrega/produção/eventos/viagens
  if (
    catNome.includes('produção') ||
    catNome.includes('producao') ||
    catNome.includes('evento') ||
    catNome.includes('viagen') ||
    catNome.includes('transporte')
  ) {
    return true
  }

  // Diárias e captações diretas para clientes/projetos (exceto software/assinaturas/salários fixos)
  if (
    !l.is_recorrente &&
    (l.cliente_id || l.projeto_id) &&
    !catNome.includes('software') &&
    !catNome.includes('salário') &&
    !catNome.includes('salario') &&
    !desc.includes('assinatura') &&
    !desc.includes('apple')
  ) {
    return true
  }

  return false
}

export function isReceitaRecorrente(l: Lancamento): boolean {
  if (l.tipo !== 'receita') return false
  if (l.cobranca_id || l.is_recorrente) return true
  const desc = (l.descricao || '').toLowerCase()
  const cat = (l.categoria?.nome || '').toLowerCase()
  return desc.includes('mensalidade') || cat.includes('assessoria') || cat.includes('patrocínio')
}

export interface DRELinha {
  codigo: string
  titulo: string
  valor: number
  percReceita: number
  tipo: 'receita' | 'deducao' | 'subtotal' | 'despesa' | 'resultado'
  destaque?: boolean
  subitens?: { nome: string; valor: number; percReceita: number; cor?: string }[]
}

export interface DREResumo {
  receitaRecorrente: number
  receitaAvulsa: number
  receitaBruta: number
  receitaPorDivisao: Record<string, number>
  custosDiretos: number
  margemContribuicao: number
  margemContribuicaoPerc: number
  despesasFixasEOpex: number
  resultadoLiquido: number
  margemLiquidaPerc: number
  linhas: DRELinha[]
}

export function calcularDRE(lancamentos: Lancamento[], clientes?: Cliente[]): DREResumo {
  const cliMap = new Map<string, Cliente>()
  ;(clientes || []).forEach(c => cliMap.set(c.id, c))

  const receitas = lancamentos.filter(l => l.tipo === 'receita')
  const despesas = lancamentos.filter(l => l.tipo === 'despesa')

  let receitaRecorrente = 0
  let receitaAvulsa = 0
  const receitaPorDivisao: Record<string, number> = {
    'Gestão de Tráfego': 0,
    'Gestão de Redes Sociais': 0,
    'Gestão de Mídias': 0,
    'Gestão de Atletas': 0,
    'Outras Receitas / Projetos': 0,
  }

  receitas.forEach(r => {
    const val = Number(r.valor || 0)
    if (isReceitaRecorrente(r)) receitaRecorrente += val
    else receitaAvulsa += val

    const div = identificarDivisaoLancamento(r, cliMap)
    receitaPorDivisao[div] = (receitaPorDivisao[div] || 0) + val
  })

  const receitaBruta = receitaRecorrente + receitaAvulsa
  const pct = (v: number) => (receitaBruta > 0 ? (v / receitaBruta) * 100 : 0)

  let custosDiretos = 0
  let despesasFixasEOpex = 0
  const mapCustoDireto: Record<string, { nome: string; valor: number; cor?: string }> = {}
  const mapOpex: Record<string, { nome: string; valor: number; cor?: string }> = {}

  despesas.forEach(d => {
    const val = Number(d.valor || 0)
    const cName = d.categoria?.nome || 'Outras Despesas'
    if (isCustoDiretoOperacional(d)) {
      custosDiretos += val
      if (!mapCustoDireto[cName]) mapCustoDireto[cName] = { nome: cName, valor: 0, cor: d.categoria?.cor }
      mapCustoDireto[cName].valor += val
    } else {
      despesasFixasEOpex += val
      if (!mapOpex[cName]) mapOpex[cName] = { nome: cName, valor: 0, cor: d.categoria?.cor }
      mapOpex[cName].valor += val
    }
  })

  const margemContribuicao = receitaBruta - custosDiretos
  const margemContribuicaoPerc = pct(margemContribuicao)
  const resultadoLiquido = margemContribuicao - despesasFixasEOpex
  const margemLiquidaPerc = pct(resultadoLiquido)

  const subitensReceita = [
    ...DIVISOES_RECEITA_OFICIAIS.map(d => ({
      nome: `${d.icone} ${d.nome}`,
      valor: receitaPorDivisao[d.nome] || 0,
      percReceita: pct(receitaPorDivisao[d.nome] || 0),
      cor: d.cor,
    })),
    ...(receitaPorDivisao['Outras Receitas / Projetos'] > 0
      ? [
          {
            nome: '⚡ Outras Receitas & Projetos Extras',
            valor: receitaPorDivisao['Outras Receitas / Projetos'],
            percReceita: pct(receitaPorDivisao['Outras Receitas / Projetos']),
            cor: '#8B5CF6',
          },
        ]
      : []),
  ]

  const linhas: DRELinha[] = [
    {
      codigo: '1',
      titulo: '(+) Receita Operacional Bruta (por Divisão)',
      valor: receitaBruta,
      percReceita: receitaBruta > 0 ? 100 : 0,
      tipo: 'receita',
      destaque: true,
      subitens: subitensReceita,
    },
    {
      codigo: '2',
      titulo: '(−) Custos Diretos de Produção & Atendimento (CSP)',
      valor: -custosDiretos,
      percReceita: pct(custosDiretos),
      tipo: 'deducao',
      subitens: Object.values(mapCustoDireto)
        .sort((a, b) => b.valor - a.valor)
        .map(s => ({ ...s, percReceita: pct(s.valor) }))
    },
    {
      codigo: '3',
      titulo: '(=) Margem de Contribuição (Lucro Bruto)',
      valor: margemContribuicao,
      percReceita: margemContribuicaoPerc,
      tipo: 'subtotal',
      destaque: true
    },
    {
      codigo: '4',
      titulo: '(−) Despesas Operacionais, Pessoal & Estrutura (OPEX)',
      valor: -despesasFixasEOpex,
      percReceita: pct(despesasFixasEOpex),
      tipo: 'despesa',
      subitens: Object.values(mapOpex)
        .sort((a, b) => b.valor - a.valor)
        .map(s => ({ ...s, percReceita: pct(s.valor) }))
    },
    {
      codigo: '5',
      titulo: '(=) Resultado Operacional Líquido (Caixa / EBITDA)',
      valor: resultadoLiquido,
      percReceita: margemLiquidaPerc,
      tipo: 'resultado',
      destaque: true
    }
  ]

  return {
    receitaRecorrente,
    receitaAvulsa,
    receitaBruta,
    receitaPorDivisao,
    custosDiretos,
    margemContribuicao,
    margemContribuicaoPerc,
    despesasFixasEOpex,
    resultadoLiquido,
    margemLiquidaPerc,
    linhas
  }
}

export interface RentabilidadeClienteItem {
  clienteId: string
  nome: string
  empresa: string
  status: string
  valorContrato: number
  receitaPeriodo: number
  custosAlocados: number
  margemContribuicao: number
  margemPerc: number
  participacaoReceitaPerc: number
  qtdLancamentos: number
  saude: 'excelente' | 'saudavel' | 'atencao' | 'critico'
}

export function calcularRentabilidadePorCliente(
  clientes: Cliente[],
  lancamentosNoPeriodo: Lancamento[],
  projetos: Projeto[],
  empresaFiltro: string
): {
  itens: RentabilidadeClienteItem[]
  receitaSemCliente: number
  despesaCorporativaNaoAlocada: number
  totalReceita: number
  totalCustosAlocados: number
} {
  const projToCliente = new Map<string, string>()
  projetos.forEach(p => {
    if (p.id && p.cliente_id) projToCliente.set(p.id, p.cliente_id)
  })

  const clienteMap = new Map<string, Cliente>()
  clientes.forEach(c => clienteMap.set(c.id, c))

  const stats = new Map<string, { receita: number; custo: number; qtd: number }>()
  let receitaSemCliente = 0
  let despesaCorporativaNaoAlocada = 0

  const totalReceita = lancamentosNoPeriodo
    .filter(l => l.tipo === 'receita')
    .reduce((s, l) => s + Number(l.valor || 0), 0)

  lancamentosNoPeriodo.forEach(l => {
    const val = Number(l.valor || 0)
    const cid = l.cliente_id || (l.projeto_id ? projToCliente.get(l.projeto_id) : undefined) || null

    if (cid) {
      const cur = stats.get(cid) || { receita: 0, custo: 0, qtd: 0 }
      if (l.tipo === 'receita') cur.receita += val
      else cur.custo += val
      cur.qtd += 1
      stats.set(cid, cur)
    } else {
      if (l.tipo === 'receita') receitaSemCliente += val
      else despesaCorporativaNaoAlocada += val
    }
  })

  // Incluir também clientes ativos com contrato mesmo que ainda não tenham tido baixa neste mês
  clientes.forEach(c => {
    const emp = c.empresa || 'jota_esportivo'
    if (empresaFiltro !== 'todos' && emp !== empresaFiltro) return
    if (c.status === 'ativo' && !stats.has(c.id)) {
      stats.set(c.id, { receita: 0, custo: 0, qtd: 0 })
    }
  })

  const itens: RentabilidadeClienteItem[] = []
  let totalCustosAlocados = 0

  stats.forEach((st, cid) => {
    const cli = clienteMap.get(cid)
    if (!cli) return
    const emp = cli.empresa || 'jota_esportivo'
    if (empresaFiltro !== 'todos' && emp !== empresaFiltro) return

    totalCustosAlocados += st.custo
    const margem = st.receita - st.custo
    const margemPerc = st.receita > 0 ? (margem / st.receita) * 100 : (st.custo > 0 ? -100 : 0)
    const part = totalReceita > 0 ? (st.receita / totalReceita) * 100 : 0

    let saude: RentabilidadeClienteItem['saude'] = 'saudavel'
    if (st.receita === 0 && st.custo > 0) saude = 'critico'
    else if (margemPerc >= 70) saude = 'excelente'
    else if (margemPerc >= 40) saude = 'saudavel'
    else if (margemPerc >= 15) saude = 'atencao'
    else if (st.receita > 0) saude = 'critico'
    else saude = 'atencao'

    itens.push({
      clienteId: cid,
      nome: cli.nome,
      empresa: emp,
      status: cli.status,
      valorContrato: Number(cli.valor_contrato || 0),
      receitaPeriodo: st.receita,
      custosAlocados: st.custo,
      margemContribuicao: margem,
      margemPerc,
      participacaoReceitaPerc: part,
      qtdLancamentos: st.qtd,
      saude
    })
  })

  itens.sort((a, b) => {
    if (b.margemContribuicao !== a.margemContribuicao) return b.margemContribuicao - a.margemContribuicao
    return b.valorContrato - a.valorContrato
  })

  return {
    itens,
    receitaSemCliente,
    despesaCorporativaNaoAlocada,
    totalReceita,
    totalCustosAlocados
  }
}

/**
 * Calcula a base mensal real de despesas fixas/recorrentes sem multiplicar meses históricos.
 */
export function calcularBaseDespesaFixaMensal(lancamentosEmpresa: Lancamento[]): {
  custoFixoMensal: number
  custoVariavelMedioMensal: number
  custoTotalMedioMensal: number
} {
  const despesas = lancamentosEmpresa.filter(l => l.tipo === 'despesa' && l.status !== 'cancelado')
  if (despesas.length === 0) {
    return { custoFixoMensal: 0, custoVariavelMedioMensal: 0, custoTotalMedioMensal: 0 }
  }

  const mesesSet = new Set<string>()
  const fixasPorMes: Record<string, number> = {}
  const varPorMes: Record<string, number> = {}

  despesas.forEach(d => {
    const mes = (d.data_lancamento || d.data_vencimento || '').slice(0, 7)
    if (!mes) return
    mesesSet.add(mes)
    const isFixa = Boolean(d.is_recorrente) || !isCustoDiretoOperacional(d)
    if (isFixa) {
      fixasPorMes[mes] = (fixasPorMes[mes] || 0) + Number(d.valor || 0)
    } else {
      varPorMes[mes] = (varPorMes[mes] || 0) + Number(d.valor || 0)
    }
  })

  const qtdMeses = Math.max(1, mesesSet.size)
  const somaFixas = Object.values(fixasPorMes).reduce((s, v) => s + v, 0)
  const somaVar = Object.values(varPorMes).reduce((s, v) => s + v, 0)

  const custoFixoMensal = somaFixas / qtdMeses
  const custoVariavelMedioMensal = somaVar / qtdMeses
  return {
    custoFixoMensal,
    custoVariavelMedioMensal,
    custoTotalMedioMensal: custoFixoMensal + custoVariavelMedioMensal
  }
}

/**
 * Sincroniza um pagamento ou estorno de cobrança contratual com a tabela `lancamentos` sem duplicar registros.
 */
export async function sincronizarCobrancaComCaixa(params: {
  supabase: any
  cobranca: Cobranca
  cliente: Cliente
  categorias: CategoriaFinanceiro[]
  currentUserId?: string
  acao: 'pagar' | 'estornar'
  valorSessao?: number
  dataPagamento?: string
  divisaoReceita?: string | null
}): Promise<{ lancamentoSalvo?: Lancamento | null; lancamentoRemovidoCobrancaId?: string | null }> {
  const { supabase, cobranca, cliente, categorias, currentUserId, acao, dataPagamento, divisaoReceita } = params

  if (acao === 'estornar') {
    const { error } = await supabase
      .from('lancamentos')
      .delete()
      .eq('cobranca_id', cobranca.id)
    if (!error) {
      return { lancamentoRemovidoCobrancaId: cobranca.id }
    }
    return {}
  }

  // Resolver categoria com base na Divisão de Receita do contrato (ou escolha no modal)
  const divisaoAlvo = matchDivisaoOficial(divisaoReceita) || extrairDivisaoDoCliente(cliente).divisao
  const catDivisao = divisaoAlvo
    ? categorias.find(c => c.tipo === 'receita' && matchDivisaoOficial(c.nome) === divisaoAlvo)
    : null

  const catMrr =
    catDivisao ||
    categorias.find(c => c.tipo === 'receita' && /assessoria|contrato|mensalidade/i.test(c.nome)) ||
    categorias.find(c => c.tipo === 'receita') ||
    null

  const refStr = cobranca.mes_referencia || cobranca.data_vencimento
  const [yStr, mStr] = refStr.split('-')
  const mesLabel = `${MONTH_FULL[Math.max(0, parseInt(mStr, 10) - 1)]} de ${yStr}`
  const payDate = dataPagamento || (cobranca.data_pagamento ? cobranca.data_pagamento.slice(0, 10) : new Date().toISOString().slice(0, 10))
  const valorTotalPago = Number(cobranca.valor_pago || params.valorSessao || 0)
  const descricao = `Mensalidade ${mesLabel} - ${cliente.nome.trim()} (${cobranca.status === 'pago' ? 'Integral' : 'Parcial'})`

  // Verificar se já existe um lançamento espelho para esta cobrança
  const { data: existente } = await supabase
    .from('lancamentos')
    .select('id')
    .eq('cobranca_id', cobranca.id)
    .maybeSingle()

  if (existente?.id) {
    const { data: atualizado, error } = await supabase
      .from('lancamentos')
      .update({
        descricao,
        valor: valorTotalPago,
        categoria_id: catMrr?.id || null,
        empresa: cliente.empresa || cobranca.empresa || 'jota_esportivo',
        data_lancamento: payDate,
        data_vencimento: cobranca.data_vencimento || payDate,
        data_pagamento: payDate,
        status: 'pago'
      })
      .eq('id', existente.id)
      .select('*, categoria:categorias_financeiro(nome, cor), cliente:clientes(id, nome, empresa), projeto:projetos(id, nome, empresa)')
      .single()

    if (!error && atualizado) {
      return { lancamentoSalvo: atualizado }
    }
    return {}
  }

  // Resolver profile id válido para criado_por
  let validProfileId: string | null = null
  if (currentUserId) {
    const { data: prof } = await supabase
      .from('profiles')
      .select('id')
      .or(`id.eq.${currentUserId},user_id.eq.${currentUserId}`)
      .maybeSingle()
    if (prof?.id) validProfileId = prof.id
  }

  const { data: criado, error } = await supabase
    .from('lancamentos')
    .insert({
      tipo: 'receita',
      descricao,
      valor: valorTotalPago,
      categoria_id: catMrr?.id || null,
      cliente_id: cliente.id,
      empresa: cliente.empresa || cobranca.empresa || 'jota_esportivo',
      data_lancamento: payDate,
      data_vencimento: cobranca.data_vencimento || payDate,
      data_pagamento: payDate,
      status: 'pago',
      cobranca_id: cobranca.id,
      criado_por: validProfileId
    })
    .select('*, categoria:categorias_financeiro(nome, cor), cliente:clientes(id, nome, empresa), projeto:projetos(id, nome, empresa)')
    .single()

  if (!error && criado) {
    return { lancamentoSalvo: criado }
  }
  return {}
}
