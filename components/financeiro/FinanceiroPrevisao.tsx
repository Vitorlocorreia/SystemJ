'use client'

import { useMemo, useState } from 'react'
import {
  Calendar,
  Building2,
  AlertTriangle,
  CheckCircle2,
  ArrowUpRight,
  ShieldCheck,
  FileCheck,
  Sliders,
} from 'lucide-react'
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
  ReferenceLine,
} from 'recharts'
import { formatCurrency } from '@/lib/utils'
import {
  calcularBaseDespesaFixaMensal,
  MONTH_SHORT,
  MONTH_FULL,
} from '@/lib/financeiro-utils'
import type { Cliente, Lancamento } from '@/types'

interface FinanceiroPrevisaoProps {
  clientes: Cliente[]
  lancamentos: Lancamento[]
  filtroEmpresaGlobal: string
}

export default function FinanceiroPrevisao({
  clientes,
  lancamentos,
  filtroEmpresaGlobal,
}: FinanceiroPrevisaoProps) {
  const [horizonteMeses, setHorizonteMeses] = useState<3 | 6 | 12>(6)
  const [cenario, setCenario] = useState<'base' | 'otimista' | 'conservador'>('base')
  const [mesSelecionadoDetalhe, setMesSelecionadoDetalhe] = useState<number>(1)

  const clientesFiltrados = useMemo(() => {
    return clientes.filter(c => {
      const emp = c.empresa || 'jota_esportivo'
      return filtroEmpresaGlobal === 'todos' || emp === filtroEmpresaGlobal
    })
  }, [clientes, filtroEmpresaGlobal])

  const lancamentosFiltrados = useMemo(() => {
    return lancamentos.filter(l => {
      const emp = l.empresa || 'jota_esportivo'
      return filtroEmpresaGlobal === 'todos' || emp === filtroEmpresaGlobal
    })
  }, [lancamentos, filtroEmpresaGlobal])

  // Cálculo real de Custo Médio Mensal (sem somar meses históricos duplicados e sem número mágico 8500!)
  const baseCustos = useMemo(() => {
    return calcularBaseDespesaFixaMensal(lancamentosFiltrados)
  }, [lancamentosFiltrados])

  const fatorReceitaCenario = cenario === 'otimista' ? 1.15 : cenario === 'conservador' ? 0.85 : 1.0
  const fatorCustoCenario = cenario === 'otimista' ? 1.05 : cenario === 'conservador' ? 1.08 : 1.0

  const projecaoMeses = useMemo(() => {
    const meses = []
    const now = new Date()

    for (let i = 0; i <= horizonteMeses; i++) {
      const targetDate = new Date(now.getFullYear(), now.getMonth() + i, 1)
      const targetYear = targetDate.getFullYear()
      const targetMonth = targetDate.getMonth()

      const inicioDoMesStr = `${targetYear}-${String(targetMonth + 1).padStart(2, '0')}-01`
      const lastDay = new Date(targetYear, targetMonth + 1, 0).getDate()
      const fimDoMesStr = `${targetYear}-${String(targetMonth + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`
      const mesChave = `${targetYear}-${String(targetMonth + 1).padStart(2, '0')}`

      const contratosVigentes = clientesFiltrados.filter(c => {
        if (c.status !== 'ativo' || !c.valor_contrato || c.valor_contrato <= 0) return false
        if (c.data_inicio_contrato && c.data_inicio_contrato > fimDoMesStr) return false
        if (c.data_fim_contrato && c.data_fim_contrato < inicioDoMesStr) return false
        return true
      })

      const receitaContratadaBase = contratosVigentes.reduce((sum, c) => sum + Number(c.valor_contrato || 0), 0)
      const receitasAvulsasAgendadas = lancamentosFiltrados
        .filter(l => l.tipo === 'receita' && !l.cobranca_id && (l.data_vencimento || l.data_lancamento || '').startsWith(mesChave))
        .reduce((sum, l) => sum + Number(l.valor || 0), 0)

      const receitaContratada =
        i === 0
          ? receitaContratadaBase + receitasAvulsasAgendadas
          : receitaContratadaBase * fatorReceitaCenario + receitasAvulsasAgendadas

      const contratosExpirandoNoMes = contratosVigentes.filter(c => {
        if (!c.data_fim_contrato) return false
        return c.data_fim_contrato >= inicioDoMesStr && c.data_fim_contrato <= fimDoMesStr
      })

      const valorEmRiscoExpiracao = contratosExpirandoNoMes.reduce(
        (sum, c) => sum + Number(c.valor_contrato || 0),
        0
      )

      const despesasAgendadasNoMes = lancamentosFiltrados
        .filter(l => l.tipo === 'despesa' && (l.data_vencimento || l.data_lancamento || '').startsWith(mesChave))
        .reduce((sum, l) => sum + Number(l.valor || 0), 0)

      const custoBaseProjetado = baseCustos.custoTotalMedioMensal * (i === 0 ? 1 : fatorCustoCenario)
      const despesaTotalProjetada = Math.max(custoBaseProjetado, despesasAgendadasNoMes)
      const lucroLiquidoProjetado = receitaContratada - despesaTotalProjetada
      const margemOperacional = receitaContratada > 0 ? (lucroLiquidoProjetado / receitaContratada) * 100 : 0

      meses.push({
        index: i,
        isAtual: i === 0,
        labelCurto: `${MONTH_SHORT[targetMonth]}/${String(targetYear).slice(-2)}`,
        labelCompleto: `${MONTH_FULL[targetMonth]} de ${targetYear}`,
        mesChave,
        contratosVigentes,
        contratosExpirandoNoMes,
        valorEmRiscoExpiracao,
        receitaContratada,
        despesaTotalProjetada,
        lucroLiquidoProjetado,
        margemOperacional,
      })
    }

    return meses
  }, [clientesFiltrados, lancamentosFiltrados, horizonteMeses, baseCustos, fatorReceitaCenario, fatorCustoCenario])

  const mesEmFoco = useMemo(() => {
    return projecaoMeses[mesSelecionadoDetalhe] || projecaoMeses[1] || projecaoMeses[0]
  }, [projecaoMeses, mesSelecionadoDetalhe])

  const chartData = useMemo(() => {
    return projecaoMeses.map(m => ({
      label: m.isAtual ? `${m.labelCurto} (Atual)` : m.labelCurto,
      'Receita Projetada': m.receitaContratada,
      'Custos Estimados': m.despesaTotalProjetada,
      'Lucro Projetado': m.lucroLiquidoProjetado,
    }))
  }, [projecaoMeses])

  const mesAtual = projecaoMeses[0]
  const proximoMes = projecaoMeses[1]
  const em3Meses = projecaoMeses[3] || projecaoMeses[projecaoMeses.length - 1]
  const acumuladoFuturo = projecaoMeses.slice(1).reduce((s, m) => s + m.lucroLiquidoProjetado, 0)

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-surface border border-border p-3 rounded-lg shadow-xl text-xs space-y-1.5 min-w-[200px]">
          <p className="font-bold text-text-primary border-b border-border pb-1">{label}</p>
          {payload.map((entry: any, index: number) => (
            <div key={index} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5" style={{ color: entry.color }}>
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }} />
                <span>{entry.name}:</span>
              </span>
              <span className="font-mono font-bold text-text-primary tabular-nums">
                {formatCurrency(entry.value)}
              </span>
            </div>
          ))}
        </div>
      )
    }
    return null
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header + Simulador de Cenários + Horizonte */}
      <div className="bg-surface border border-border p-4 rounded-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <FileCheck size={20} />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-display text-sm font-bold text-text-primary">
                Forecast & Simulador de Cenários Financeiros
              </h3>
              <span className="badge border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-[10px] font-bold">
                Custo Médio Base: {formatCurrency(baseCustos.custoTotalMedioMensal)}/mês
              </span>
            </div>
            <p className="text-xs text-text-secondary mt-0.5">
              Projeção determinística baseada na vigência real dos contratos e na média mensal histórica de custos
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Simulador de Cenário */}
          <div className="flex items-center p-1 bg-surface-elevated rounded-lg border border-border text-xs">
            <span className="px-2 text-text-secondary flex items-center gap-1 text-[10px] uppercase font-bold">
              <Sliders size={12} className="text-gold" />
              Cenário:
            </span>
            <button
              type="button"
              onClick={() => setCenario('conservador')}
              className={`py-1 px-2.5 rounded font-semibold transition-all ${
                cenario === 'conservador' ? 'bg-amber-500 text-black font-bold' : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              Stress (−15%)
            </button>
            <button
              type="button"
              onClick={() => setCenario('base')}
              className={`py-1 px-2.5 rounded font-semibold transition-all ${
                cenario === 'base' ? 'bg-surface text-text-primary border border-border font-bold' : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              Realista
            </button>
            <button
              type="button"
              onClick={() => setCenario('otimista')}
              className={`py-1 px-2.5 rounded font-semibold transition-all ${
                cenario === 'otimista' ? 'bg-emerald-500 text-black font-bold' : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              Expansão (+15%)
            </button>
          </div>

          {/* Horizonte */}
          <div className="flex items-center p-1 bg-surface-elevated rounded-lg border border-border text-xs">
            {([3, 6, 12] as const).map(h => (
              <button
                key={h}
                type="button"
                onClick={() => setHorizonteMeses(h)}
                className={`py-1 px-2.5 rounded font-semibold transition-all ${
                  horizonteMeses === h ? 'bg-gold text-black font-bold shadow-gold-glow' : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                {h}m
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Cards de Comparativo Temporal */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card border-border">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-text-secondary uppercase tracking-wider">
              {mesAtual?.labelCompleto} (Atual)
            </span>
            <Building2 size={16} className="text-text-secondary" />
          </div>
          <p className="kpi-number text-text-primary mt-2">{formatCurrency(mesAtual?.receitaContratada || 0)}</p>
          <p className="text-[10px] text-text-secondary mt-1">
            {mesAtual?.contratosVigentes.length} contratos ativos vigentes
          </p>
        </div>

        <div className="card border-gold/30 shadow-gold-glow">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-gold uppercase tracking-wider">
              {proximoMes?.labelCompleto} (+1 Mês)
            </span>
            <ArrowUpRight size={16} className="text-gold" />
          </div>
          <p className="kpi-number text-gold mt-2">{formatCurrency(proximoMes?.receitaContratada || 0)}</p>
          <div className="flex items-center justify-between text-[10px] text-text-secondary mt-1 pt-1 border-t border-border/50">
            <span>Lucro: {formatCurrency(proximoMes?.lucroLiquidoProjetado || 0)}</span>
            <span className="text-success font-bold">{proximoMes?.margemOperacional.toFixed(0)}% margem</span>
          </div>
        </div>

        <div className="card border-cyan-500/20">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-cyan-400 uppercase tracking-wider">
              {em3Meses?.labelCompleto} (+3 Meses)
            </span>
            <Calendar size={16} className="text-cyan-400" />
          </div>
          <p className="kpi-number text-cyan-400 mt-2">{formatCurrency(em3Meses?.receitaContratada || 0)}</p>
          <p className="text-[10px] text-text-secondary mt-1">
            Lucro Previsto: {formatCurrency(em3Meses?.lucroLiquidoProjetado || 0)}
          </p>
        </div>

        <div className="card border-purple-500/20">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-purple-400 uppercase tracking-wider">
              Caixa Gerado Acumulado ({horizonteMeses}m)
            </span>
            <ShieldCheck size={16} className="text-purple-400" />
          </div>
          <p className={`kpi-number mt-2 ${acumuladoFuturo >= 0 ? 'text-purple-400' : 'text-danger'}`}>
            {formatCurrency(acumuladoFuturo)}
          </p>
          <p className="text-[10px] text-text-secondary mt-1">
            Soma líquida projetada nos próximos {horizonteMeses} meses
          </p>
        </div>
      </div>

      {/* Gráfico da Curva Contratual Real */}
      <div className="card p-5">
        <div className="mb-6">
          <h3 className="font-display text-sm font-bold text-text-primary">
            Curva Projetada de Receita, Estrutura de Custos & Lucro Líquido
          </h3>
          <p className="text-xs text-text-secondary">
            Considera encerramentos contratuais programados e custo operacional médio mensal real
          </p>
        </div>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#262626" vertical={false} />
              <XAxis dataKey="label" stroke="#888888" fontSize={11} tickLine={false} axisLine={false} />
              <YAxis
                stroke="#888888"
                fontSize={10}
                tickLine={false}
                axisLine={false}
                tickFormatter={(val) => `R$${(val / 1000).toFixed(0)}k`}
              />
              <ReferenceLine y={0} stroke="#444444" strokeDasharray="2 2" />
              <Tooltip content={<CustomTooltip />} />
              <Legend verticalAlign="top" align="right" iconType="circle" wrapperStyle={{ paddingBottom: '10px', fontSize: '11px' }} />
              <Bar dataKey="Receita Projetada" fill="#C9A84C" radius={[4, 4, 0, 0]} maxBarSize={32} />
              <Bar dataKey="Custos Estimados" fill="#EF4444" radius={[4, 4, 0, 0]} maxBarSize={32} />
              <Line type="monotone" dataKey="Lucro Projetado" stroke="#06B6D4" strokeWidth={2.5} dot={{ r: 4, fill: '#06B6D4' }} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Tabela Mês a Mês */}
      <div className="card p-0 overflow-hidden">
        <div className="px-5 py-4 border-b border-border bg-surface-elevated flex items-center justify-between">
          <div>
            <h3 className="font-display text-sm font-bold text-text-primary">
              Projeção Mês a Mês & Radar de Renovação Contratual
            </h3>
            <p className="text-xs text-text-secondary">
              Clique em qualquer mês para inspecionar os contratos ativos e os que expiram
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border bg-surface text-[10px] uppercase text-text-secondary">
                <th className="text-left px-5 py-3.5">Mês</th>
                <th className="text-center px-4 py-3.5">Contratos Vigentes</th>
                <th className="text-left px-4 py-3.5">Risco de Expiração</th>
                <th className="text-right px-4 py-3.5">Receita Projetada</th>
                <th className="text-right px-4 py-3.5">Custos Estimados</th>
                <th className="text-right px-5 py-3.5">Lucro Projetado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {projecaoMeses.map(m => {
                const isSelected = mesSelecionadoDetalhe === m.index
                return (
                  <tr
                    key={m.index}
                    onClick={() => setMesSelecionadoDetalhe(m.index)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-surface-elevated border-l-2 border-gold' : 'hover:bg-surface-elevated/40'
                    }`}
                  >
                    <td className="px-5 py-3.5 font-bold text-text-primary">
                      {m.labelCompleto} {m.isAtual && <span className="text-[10px] text-gold ml-1">(Atual)</span>}
                    </td>
                    <td className="px-4 py-3.5 text-center font-mono">{m.contratosVigentes.length}</td>
                    <td className="px-4 py-3.5">
                      {m.contratosExpirandoNoMes.length === 0 ? (
                        <span className="text-text-secondary/60 italic">Nenhum encerra</span>
                      ) : (
                        <span className="badge border border-amber-500/30 bg-amber-500/10 text-amber-400 font-bold inline-flex items-center gap-1">
                          <AlertTriangle size={11} />
                          <span>
                            {m.contratosExpirandoNoMes.length} ({formatCurrency(m.valorEmRiscoExpiracao)}/mês)
                          </span>
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right font-display font-bold text-success tabular-nums">
                      {formatCurrency(m.receitaContratada)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-danger tabular-nums">
                      −{formatCurrency(m.despesaTotalProjetada)}
                    </td>
                    <td
                      className={`px-5 py-3.5 text-right font-display font-bold tabular-nums ${
                        m.lucroLiquidoProjetado >= 0 ? 'text-gold' : 'text-danger'
                      }`}
                    >
                      {formatCurrency(m.lucroLiquidoProjetado)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Painel do Mês em Foco */}
      {mesEmFoco && (
        <div className="card border-gold/30 bg-surface-elevated p-5">
          <div className="flex items-center justify-between border-b border-border pb-3 mb-4">
            <div>
              <h4 className="font-display text-sm font-bold text-text-primary">
                Carteira Prevista em {mesEmFoco.labelCompleto}
              </h4>
              <p className="text-xs text-text-secondary">
                {mesEmFoco.contratosVigentes.length} contratos sustentando a receita deste mês
              </p>
            </div>
            <span className="font-display text-base font-bold text-gold">
              {formatCurrency(mesEmFoco.receitaContratada)}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <h5 className="text-xs font-bold text-text-primary mb-2 flex items-center gap-1.5">
                <CheckCircle2 size={13} className="text-success" />
                <span>Contratos Vigentes ({mesEmFoco.contratosVigentes.length})</span>
              </h5>
              <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                {mesEmFoco.contratosVigentes.map(c => (
                  <div key={c.id} className="flex items-center justify-between p-2 rounded bg-surface border border-border text-xs">
                    <span className="font-semibold text-text-primary">{c.nome}</span>
                    <span className="font-display font-bold text-success">{formatCurrency(c.valor_contrato || 0)}/mês</span>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h5 className="text-xs font-bold text-text-primary mb-2 flex items-center gap-1.5">
                <AlertTriangle size={13} className="text-amber-400" />
                <span>Expirando em {mesEmFoco.labelCompleto} ({mesEmFoco.contratosExpirandoNoMes.length})</span>
              </h5>
              {mesEmFoco.contratosExpirandoNoMes.length === 0 ? (
                <div className="p-4 rounded-lg bg-surface border border-border text-center text-xs text-text-secondary italic">
                  Nenhum contrato encerra neste mês.
                </div>
              ) : (
                <div className="space-y-2">
                  {mesEmFoco.contratosExpirandoNoMes.map(c => (
                    <div key={c.id} className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs flex justify-between">
                      <span className="font-bold text-text-primary">{c.nome}</span>
                      <span className="font-mono text-amber-400 font-bold">{formatCurrency(c.valor_contrato || 0)}/mês</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
