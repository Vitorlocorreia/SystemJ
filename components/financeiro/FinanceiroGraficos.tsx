'use client'

import { useMemo, useState } from 'react'
import {
  ResponsiveContainer,
  ComposedChart,
  AreaChart,
  Area,
  BarChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
  CartesianGrid,
  ReferenceLine,
} from 'recharts'
import { BarChart3, PieChart as PieIcon, Activity, Building2 } from 'lucide-react'
import { formatCurrency } from '@/lib/utils'
import {
  DISTINCT_CHART_PALETTE,
  DIVISOES_RECEITA_OFICIAIS,
  identificarDivisaoLancamento,
  MONTH_SHORT,
  getDataEfetiva,
  isLancamentoPago,
  isCustoDiretoOperacional,
  type RegimeContabil,
} from '@/lib/financeiro-utils'
import type { Lancamento, CategoriaFinanceiro, Cliente } from '@/types'

interface FinanceiroGraficosProps {
  /** Todos os lançamentos da empresa selecionada (sem corte de mês único, para alimentar o histórico 6/12m) */
  lancamentosHistorico: Lancamento[]
  /** Lançamentos filtrados pelo período e regime selecionados */
  lancamentosPeriodo: Lancamento[]
  /** Todos os lançamentos (pagos + pendentes) dentro do período selecionado para projetar curva diária */
  lancamentosPeriodoComPendentes: Lancamento[]
  categorias: CategoriaFinanceiro[]
  clientes?: Cliente[]
  regime: RegimeContabil
  mesEspecifico?: string | null // YYYY-MM quando o filtro está em um mês específico
}

export default function FinanceiroGraficos({
  lancamentosHistorico,
  lancamentosPeriodo,
  lancamentosPeriodoComPendentes,
  clientes = [],
  regime,
  mesEspecifico,
}: FinanceiroGraficosProps) {
  const [horizonteHistorico, setHorizonteHistorico] = useState<6 | 12>(6)
  const [tipoDonut, setTipoDonut] = useState<'divisoes' | 'despesa' | 'receita'>('divisoes')

  // 1. Evolução Histórica Mensal (6 ou 12 meses — SEMPRE mostra o histórico real, independente do mês selecionado!)
  const monthlyData = useMemo(() => {
    const map: Record<
      string,
      {
        monthKey: string
        label: string
        receitas: number
        despesas: number
        resultado: number
        margemPerc: number
      }
    > = {}

    const refNow = mesEspecifico
      ? new Date(Number(mesEspecifico.split('-')[0]), Number(mesEspecifico.split('-')[1]) - 1, 1)
      : new Date()

    for (let i = horizonteHistorico - 1; i >= 0; i--) {
      const d = new Date(refNow.getFullYear(), refNow.getMonth() - i, 1)
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
      map[key] = {
        monthKey: key,
        label: `${MONTH_SHORT[d.getMonth()]}/${String(d.getFullYear()).slice(-2)}`,
        receitas: 0,
        despesas: 0,
        resultado: 0,
        margemPerc: 0,
      }
    }

    lancamentosHistorico.forEach(l => {
      if (l.status === 'cancelado') return
      if (regime === 'caixa' && !isLancamentoPago(l)) return
      const dRef = getDataEfetiva(l, regime)
      if (!dRef) return
      const key = dRef.slice(0, 7)
      if (map[key]) {
        const val = Number(l.valor || 0)
        if (l.tipo === 'receita') map[key].receitas += val
        else map[key].despesas += val
      }
    })

    return Object.values(map).map(m => {
      const resultado = m.receitas - m.despesas
      const margemPerc = m.receitas > 0 ? (resultado / m.receitas) * 100 : 0
      return { ...m, resultado, margemPerc }
    })
  }, [lancamentosHistorico, horizonteHistorico, regime, mesEspecifico])

  // 2. Distribuição por Divisão de Receita ou Categoria (Despesas / Receitas)
  const categoryData = useMemo(() => {
    if (tipoDonut === 'divisoes') {
      const cliMap = new Map<string, Cliente>()
      clientes.forEach(c => cliMap.set(c.id, c))

      const buckets: Record<string, { name: string; value: number; color: string }> = {}
      DIVISOES_RECEITA_OFICIAIS.forEach(d => {
        buckets[d.nome] = { name: d.nome, value: 0, color: d.cor }
      })
      buckets['Outras Receitas / Projetos'] = {
        name: 'Outras / Projetos',
        value: 0,
        color: '#8B5CF6',
      }

      let total = 0
      lancamentosPeriodo
        .filter(l => l.tipo === 'receita')
        .forEach(l => {
          const val = Number(l.valor || 0)
          total += val
          const div = identificarDivisaoLancamento(l, cliMap)
          buckets[div].value += val
        })

      return Object.values(buckets)
        .filter(b => b.value > 0)
        .sort((a, b) => b.value - a.value)
        .map(b => ({
          ...b,
          perc: total > 0 ? (b.value / total) * 100 : 0,
        }))
    }

    const map: Record<string, { name: string; value: number; rawColor?: string }> = {}
    let total = 0

    lancamentosPeriodo
      .filter(l => l.tipo === tipoDonut)
      .forEach(l => {
        const catName = l.categoria?.nome || 'Sem Categoria'
        const val = Number(l.valor || 0)
        total += val
        if (!map[catName]) {
          map[catName] = { name: catName, value: 0, rawColor: l.categoria?.cor }
        }
        map[catName].value += val
      })

    const sorted = Object.values(map).sort((a, b) => b.value - a.value)
    const usedColors = new Set<string>()

    return sorted.map((item, idx) => {
      let color = item.rawColor || DISTINCT_CHART_PALETTE[idx % DISTINCT_CHART_PALETTE.length]
      if (usedColors.has(color.toUpperCase())) {
        color = DISTINCT_CHART_PALETTE.find(c => !usedColors.has(c.toUpperCase())) || DISTINCT_CHART_PALETTE[idx % DISTINCT_CHART_PALETTE.length]
      }
      usedColors.add(color.toUpperCase())
      return {
        name: item.name,
        value: item.value,
        perc: total > 0 ? (item.value / total) * 100 : 0,
        color,
      }
    })
  }, [lancamentosPeriodo, tipoDonut, clientes])

  // 3. Curva de Caixa Acumulada (Diária quando em mês específico, ou Mensal Acumulada em períodos longos)
  const cumulativeCurveData = useMemo(() => {
    if (mesEspecifico) {
      const [y, m] = mesEspecifico.split('-').map(Number)
      const daysInMonth = new Date(y, m, 0).getDate()
      const dailyRealizado = new Array(daysInMonth).fill(0)
      const dailyProjetado = new Array(daysInMonth).fill(0)

      lancamentosPeriodoComPendentes.forEach(l => {
        if (l.status === 'cancelado') return
        const valSigned = l.tipo === 'receita' ? Number(l.valor || 0) : -Number(l.valor || 0)
        const dRef = getDataEfetiva(l, regime)
        if (!dRef || !dRef.startsWith(mesEspecifico)) return
        const dayIdx = Math.min(daysInMonth - 1, Math.max(0, parseInt(dRef.slice(8, 10), 10) - 1))

        dailyProjetado[dayIdx] += valSigned
        if (isLancamentoPago(l)) {
          dailyRealizado[dayIdx] += valSigned
        }
      })

      let accReal = 0
      let accProj = 0
      const points = []
      for (let d = 0; d < daysInMonth; d++) {
        accReal += dailyRealizado[d]
        accProj += dailyProjetado[d]
        points.push({
          label: `${String(d + 1).padStart(2, '0')}/${String(m).padStart(2, '0')}`,
          realizado: accReal,
          projetado: accProj,
        })
      }
      return { mode: 'diario' as const, points }
    }

    // Caso período amplo -> acumulado mês a mês dos últimos meses
    let acc = 0
    const points = monthlyData.map(m => {
      acc += m.resultado
      return {
        label: m.label,
        realizado: acc,
        projetado: acc,
      }
    })
    return { mode: 'mensal' as const, points }
  }, [mesEspecifico, lancamentosPeriodoComPendentes, regime, monthlyData])

  // 4. Comparativo Unidades da Holding + Estrutura Fixos vs Variáveis
  const holdingAndStructure = useMemo(() => {
    const units: Record<string, { name: string; receitas: number; despesas: number; resultado: number }> = {
      jota_esportivo: { name: 'Jota Esportivo', receitas: 0, despesas: 0, resultado: 0 },
      jota_tech: { name: 'Jota Tech', receitas: 0, despesas: 0, resultado: 0 },
      holding: { name: 'Holding', receitas: 0, despesas: 0, resultado: 0 },
    }

    let custoDireto = 0
    let despesaFixaOpex = 0

    lancamentosPeriodo.forEach(l => {
      const emp = l.empresa === 'jota_tech' ? 'jota_tech' : l.empresa === 'holding' ? 'holding' : 'jota_esportivo'
      const val = Number(l.valor || 0)
      if (l.tipo === 'receita') {
        units[emp].receitas += val
      } else {
        units[emp].despesas += val
        if (isCustoDiretoOperacional(l)) custoDireto += val
        else despesaFixaOpex += val
      }
      units[emp].resultado = units[emp].receitas - units[emp].despesas
    })

    const totalDesp = custoDireto + despesaFixaOpex
    return {
      units: Object.values(units).filter(u => u.receitas > 0 || u.despesas > 0),
      custoDireto,
      despesaFixaOpex,
      percDireto: totalDesp > 0 ? (custoDireto / totalDesp) * 100 : 0,
      percFixo: totalDesp > 0 ? (despesaFixaOpex / totalDesp) * 100 : 0,
    }
  }, [lancamentosPeriodo])

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      const row = payload[0]?.payload
      return (
        <div className="bg-surface border border-border p-3 rounded-xl shadow-2xl text-xs space-y-1.5 min-w-[195px]">
          <div className="flex items-center justify-between border-b border-border pb-1.5">
            <span className="font-bold text-text-primary">{label}</span>
            {typeof row?.margemPerc === 'number' && row?.receitas > 0 && (
              <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${row.margemPerc >= 0 ? 'bg-gold-muted text-gold' : 'bg-danger/15 text-danger'}`}>
                Margem {row.margemPerc.toFixed(1)}%
              </span>
            )}
          </div>
          {payload.map((entry: any, index: number) => (
            <div key={index} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5" style={{ color: entry.color }}>
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }} />
                <span>{entry.name}:</span>
              </span>
              <span className="font-mono font-bold text-text-primary tabular-nums">
                {formatCurrency(Number(entry.value || 0))}
              </span>
            </div>
          ))}
        </div>
      )
    }
    return null
  }

  return (
    <div className="space-y-4">
      {/* LINHA 1: Fluxo Mensal Histórico (2/3) + Donut & Ranking de Categorias (1/3) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Gráfico 1: Evolução Mensal de Receitas, Despesas e Resultado */}
        <div className="lg:col-span-2 card p-5 flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-lg bg-gold-muted text-gold">
                <BarChart3 size={16} />
              </div>
              <div>
                <h3 className="font-display text-sm font-bold text-text-primary">
                  Evolução de Receitas, Despesas & Resultado Líquido
                </h3>
                <p className="text-[11px] text-text-secondary">
                  Comparativo histórico mensal ({regime === 'caixa' ? 'Regime de Caixa' : 'Regime de Competência'})
                </p>
              </div>
            </div>

            <div className="flex items-center p-0.5 bg-surface-elevated rounded-lg border border-border text-[11px] self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setHorizonteHistorico(6)}
                className={`py-1 px-2.5 rounded-md font-bold transition-all ${
                  horizonteHistorico === 6 ? 'bg-text-primary text-background' : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                6 Meses
              </button>
              <button
                type="button"
                onClick={() => setHorizonteHistorico(12)}
                className={`py-1 px-2.5 rounded-md font-bold transition-all ${
                  horizonteHistorico === 12 ? 'bg-text-primary text-background' : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                12 Meses
              </button>
            </div>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={monthlyData} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#242424" vertical={false} />
                <XAxis dataKey="label" stroke="#888888" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis
                  stroke="#888888"
                  fontSize={10}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(value) => `R$${(value / 1000).toFixed(0)}k`}
                />
                <ReferenceLine y={0} stroke="#444444" strokeDasharray="2 2" />
                <Tooltip content={<CustomTooltip />} />
                <Legend
                  verticalAlign="top"
                  align="right"
                  iconType="circle"
                  wrapperStyle={{ paddingBottom: '12px', fontSize: '11px' }}
                />
                <Bar dataKey="receitas" name="Receitas (+)" fill="#10B981" radius={[4, 4, 0, 0]} maxBarSize={32} />
                <Bar dataKey="despesas" name="Despesas (−)" fill="#EF4444" radius={[4, 4, 0, 0]} maxBarSize={32} />
                <Line
                  type="monotone"
                  dataKey="resultado"
                  name="Resultado Líquido"
                  stroke="#E4E4E7"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: '#E4E4E7', strokeWidth: 0 }}
                  activeDot={{ r: 6 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Gráfico 2: Donut + Ranking de Categorias */}
        <div className="card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-surface-elevated text-gold border border-border">
                <PieIcon size={15} />
              </div>
              <div>
                <h3 className="font-display text-sm font-bold text-text-primary">
                  {tipoDonut === 'divisoes' ? 'Mix por Divisão' : 'Mix por Categoria'}
                </h3>
                <p className="text-[11px] text-text-secondary">Participação no período ativo</p>
              </div>
            </div>

            <div className="flex items-center p-0.5 bg-surface-elevated rounded-lg border border-border text-[10px]">
              <button
                type="button"
                onClick={() => setTipoDonut('divisoes')}
                className={`py-1 px-2 rounded font-bold transition-all ${
                  tipoDonut === 'divisoes' ? 'bg-text-primary text-background' : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                Divisões
              </button>
              <button
                type="button"
                onClick={() => setTipoDonut('despesa')}
                className={`py-1 px-2 rounded font-bold transition-all ${
                  tipoDonut === 'despesa' ? 'bg-danger text-white' : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                Custos
              </button>
              <button
                type="button"
                onClick={() => setTipoDonut('receita')}
                className={`py-1 px-2 rounded font-bold transition-all ${
                  tipoDonut === 'receita' ? 'bg-success text-black' : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                Categorias
              </button>
            </div>
          </div>

          {categoryData.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-center">
              <p className="text-xs text-text-secondary opacity-60">
                Sem {tipoDonut === 'despesa' ? 'despesas' : 'receitas'} registradas neste período.
              </p>
            </div>
          ) : (
            <div className="flex flex-col justify-between flex-1">
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryData}
                      cx="50%"
                      cy="50%"
                      innerRadius={44}
                      outerRadius={68}
                      paddingAngle={3}
                      dataKey="value"
                    >
                      {categoryData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} stroke="transparent" />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value: any) => [formatCurrency(Number(value)), tipoDonut === 'despesa' ? 'Saída' : 'Entrada']}
                      contentStyle={{ backgroundColor: '#141414', borderColor: '#2A2A2A', borderRadius: '10px', fontSize: '11px' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              {/* Barras horizontais ranqueadas com % e R$ */}
              <div className="space-y-2 mt-2 max-h-32 overflow-y-auto pr-1">
                {categoryData.slice(0, 5).map(cat => (
                  <div key={cat.name} className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="flex items-center gap-1.5 truncate max-w-[55%]">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: cat.color }} />
                        <span className="text-text-primary font-medium truncate">{cat.name}</span>
                      </span>
                      <span className="font-mono text-text-secondary tabular-nums shrink-0">
                        <strong className="text-text-primary">{formatCurrency(cat.value)}</strong> ({cat.perc.toFixed(0)}%)
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-surface-elevated rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${Math.max(3, cat.perc)}%`, backgroundColor: cat.color }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* LINHA 2: Curva de Caixa Acumulada (1/2) + Unidades da Holding & Estrutura de Custos (1/2) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Gráfico 3: Curva Diária/Acumulada de Geração de Caixa */}
        <div className="card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-lg bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
                <Activity size={16} />
              </div>
              <div>
                <h3 className="font-display text-sm font-bold text-text-primary">
                  {cumulativeCurveData.mode === 'diario'
                    ? 'Curva Diária de Caixa no Mês (Realizado vs Projetado)'
                    : 'Geração de Caixa Acumulada no Período'}
                </h3>
                <p className="text-[11px] text-text-secondary">
                  {cumulativeCurveData.mode === 'diario'
                    ? 'Identifica picos e vales de liquidez ao longo dos dias do mês'
                    : 'Evolução do saldo líquido acumulado mês a mês'}
                </p>
              </div>
            </div>
          </div>

          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={cumulativeCurveData.points} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
                <defs>
                  <linearGradient id="gradRealizado" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#06B6D4" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#06B6D4" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#242424" vertical={false} />
                <XAxis
                  dataKey="label"
                  stroke="#888888"
                  fontSize={10}
                  tickLine={false}
                  axisLine={false}
                  interval={cumulativeCurveData.mode === 'diario' ? 4 : 0}
                />
                <YAxis
                  stroke="#888888"
                  fontSize={10}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => `R$${(v / 1000).toFixed(0)}k`}
                />
                <ReferenceLine y={0} stroke="#EF4444" strokeDasharray="3 3" />
                <Tooltip content={<CustomTooltip />} />
                {cumulativeCurveData.mode === 'diario' && (
                  <Line
                    type="monotone"
                    dataKey="projetado"
                    name="Projetado (c/ Pendentes)"
                    stroke="#E4E4E7"
                    strokeDasharray="4 4"
                    strokeWidth={1.8}
                    dot={false}
                  />
                )}
                <Area
                  type="monotone"
                  dataKey="realizado"
                  name="Saldo Realizado Acumulado"
                  stroke="#06B6D4"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#gradRealizado)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Gráfico 4: Desempenho por Unidade da Holding + Estrutura Fixo vs Variável */}
        <div className="card p-5 flex flex-col justify-between space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-purple-500/10 text-purple-400 border border-purple-500/20">
              <Building2 size={16} />
            </div>
            <div>
              <h3 className="font-display text-sm font-bold text-text-primary">
                Resultado por Unidade & Estrutura de Custos
              </h3>
              <p className="text-[11px] text-text-secondary">
                Comparativo entre empresas do Grupo Jota e perfil de despesas (OPEX vs Produção)
              </p>
            </div>
          </div>

          {holdingAndStructure.units.length === 0 ? (
            <div className="h-36 flex items-center justify-center text-xs text-text-secondary opacity-60">
              Sem movimentações registradas no período.
            </div>
          ) : (
            <div className="h-36 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={holdingAndStructure.units}
                  layout="vertical"
                  margin={{ top: 0, right: 15, left: 10, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#242424" horizontal={false} />
                  <XAxis
                    type="number"
                    stroke="#888888"
                    fontSize={10}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => `R$${(v / 1000).toFixed(0)}k`}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    stroke="#CCCCCC"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    width={105}
                  />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="receitas" name="Receitas" fill="#10B981" radius={[0, 4, 4, 0]} barSize={12} />
                  <Bar dataKey="despesas" name="Despesas" fill="#EF4444" radius={[0, 4, 4, 0]} barSize={12} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Barra de Estrutura de Custos: Fixos/OPEX vs Diretos/Variáveis */}
          <div className="p-3 rounded-xl bg-surface-elevated border border-border space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-text-secondary font-semibold uppercase tracking-wider">
                Estrutura de Saídas no Período
              </span>
              <span className="font-mono text-text-secondary">
                Total: <strong className="text-text-primary">{formatCurrency(holdingAndStructure.custoDireto + holdingAndStructure.despesaFixaOpex)}</strong>
              </span>
            </div>

            <div className="w-full h-2.5 rounded-full bg-surface overflow-hidden flex">
              <div
                className="h-full bg-amber-500 transition-all"
                style={{ width: `${holdingAndStructure.percDireto}%` }}
                title="Custos Diretos de Produção/Atendimento"
              />
              <div
                className="h-full bg-purple-500 transition-all"
                style={{ width: `${holdingAndStructure.percFixo}%` }}
                title="Despesas Fixas & Estrutura (OPEX)"
              />
            </div>

            <div className="flex items-center justify-between text-[11px] pt-0.5">
              <span className="flex items-center gap-1.5 text-amber-400 font-medium">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                <span>Custos Diretos: {formatCurrency(holdingAndStructure.custoDireto)} ({holdingAndStructure.percDireto.toFixed(0)}%)</span>
              </span>
              <span className="flex items-center gap-1.5 text-purple-400 font-medium">
                <span className="w-2 h-2 rounded-full bg-purple-500" />
                <span>Estrutura / OPEX: {formatCurrency(holdingAndStructure.despesaFixaOpex)} ({holdingAndStructure.percFixo.toFixed(0)}%)</span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
