'use client'

import { useMemo, useState } from 'react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts'
import {
  Award,
  AlertTriangle,
  Search,
  ChevronDown,
  ChevronRight,
  PieChart,
  TrendingUp,
  Users,
} from 'lucide-react'
import { formatCurrency, formatDate } from '@/lib/utils'
import { calcularRentabilidadePorCliente } from '@/lib/financeiro-utils'
import type { Cliente, Lancamento, Projeto } from '@/types'

interface FinanceiroRentabilidadeProps {
  clientes: Cliente[]
  lancamentosPeriodo: Lancamento[]
  projetos: Projeto[]
  empresaFiltro: string
  periodoLabel: string
}

export default function FinanceiroRentabilidade({
  clientes,
  lancamentosPeriodo,
  projetos,
  empresaFiltro,
  periodoLabel,
}: FinanceiroRentabilidadeProps) {
  const [search, setSearch] = useState('')
  const [clienteExpandidoId, setClienteExpandidoId] = useState<string | null>(null)

  const dados = useMemo(() => {
    return calcularRentabilidadePorCliente(clientes, lancamentosPeriodo, projetos, empresaFiltro)
  }, [clientes, lancamentosPeriodo, projetos, empresaFiltro])

  const projToCliente = useMemo(() => {
    const m = new Map<string, string>()
    projetos.forEach(p => {
      if (p.id && p.cliente_id) m.set(p.id, p.cliente_id)
    })
    return m
  }, [projetos])

  const itensFiltrados = useMemo(() => {
    return dados.itens.filter(i => {
      if (!search.trim()) return true
      return i.nome.toLowerCase().includes(search.toLowerCase())
    })
  }, [dados.itens, search])

  // KPIs de Carteira
  const resumoCarteira = useMemo(() => {
    const comMovimento = dados.itens.filter(i => i.receitaPeriodo > 0 || i.custosAlocados > 0)
    const melhor = comMovimento[0] || null
    const emAlerta = comMovimento.filter(i => i.saude === 'critico' || i.saude === 'atencao')

    // Concentração Top 3 Clientes
    const top3Rec = [...dados.itens]
      .sort((a, b) => b.receitaPeriodo - a.receitaPeriodo)
      .slice(0, 3)
      .reduce((s, x) => s + x.receitaPeriodo, 0)
    const concentracaoTop3 = dados.totalReceita > 0 ? (top3Rec / dados.totalReceita) * 100 : 0

    const margemTotalClientes = dados.totalReceita - dados.totalCustosAlocados
    const margemMediaPerc = dados.totalReceita > 0 ? (margemTotalClientes / dados.totalReceita) * 100 : 0

    return {
      melhor,
      qtdAlerta: emAlerta.length,
      concentracaoTop3,
      margemTotalClientes,
      margemMediaPerc,
    }
  }, [dados])

  const chartTopClientes = useMemo(() => {
    return dados.itens
      .filter(i => i.receitaPeriodo > 0 || i.custosAlocados > 0)
      .slice(0, 8)
      .map(i => ({
        nome: i.nome.length > 16 ? i.nome.slice(0, 15) + '…' : i.nome,
        Receita: i.receitaPeriodo,
        'Custos Diretos': i.custosAlocados,
        Margem: i.margemContribuicao,
      }))
  }, [dados.itens])

  return (
    <div className="space-y-6 animate-fade-in">
      {/* KPIs de Unit Economics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="card border-gold/30 shadow-gold-glow">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-gold uppercase tracking-wider">Conta Mais Lucrativa</span>
            <Award size={16} className="text-gold" />
          </div>
          <p className="font-display text-lg font-bold text-text-primary mt-2 truncate">
            {resumoCarteira.melhor ? resumoCarteira.melhor.nome : '—'}
          </p>
          <p className="text-[11px] text-success font-semibold mt-1">
            {resumoCarteira.melhor
              ? `${formatCurrency(resumoCarteira.melhor.margemContribuicao)} (${resumoCarteira.melhor.margemPerc.toFixed(0)}% margem)`
              : 'Sem movimentação no período'}
          </p>
        </div>

        <div className="card border-success/25">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-text-secondary uppercase tracking-wider">
              Margem Direta da Carteira
            </span>
            <TrendingUp size={16} className="text-success" />
          </div>
          <p className="kpi-number text-success mt-2">{resumoCarteira.margemMediaPerc.toFixed(1)}%</p>
          <p className="text-[11px] text-text-secondary mt-1">
            Sobram <strong>{formatCurrency(resumoCarteira.margemTotalClientes)}</strong> após custos diretos
          </p>
        </div>

        <div className="card border-cyan-500/25">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-cyan-400 uppercase tracking-wider">
              Concentração Top 3 Clientes
            </span>
            <PieChart size={16} className="text-cyan-400" />
          </div>
          <p className="kpi-number text-cyan-400 mt-2">{resumoCarteira.concentracaoTop3.toFixed(1)}%</p>
          <p className="text-[11px] text-text-secondary mt-1">
            {resumoCarteira.concentracaoTop3 > 55
              ? 'Concentração alta — diversificar carteira'
              : 'Carteira bem distribuída e saudável'}
          </p>
        </div>

        <div className={`card ${resumoCarteira.qtdAlerta > 0 ? 'border-amber-500/35' : 'border-border'}`}>
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-text-secondary uppercase tracking-wider">
              Contas Exigindo Atenção
            </span>
            <AlertTriangle size={16} className={resumoCarteira.qtdAlerta > 0 ? 'text-amber-400' : 'text-text-secondary'} />
          </div>
          <p className={`kpi-number mt-2 ${resumoCarteira.qtdAlerta > 0 ? 'text-amber-400' : 'text-text-primary'}`}>
            {resumoCarteira.qtdAlerta}
          </p>
          <p className="text-[11px] text-text-secondary mt-1">
            Clientes com margem abaixo de 40% ou custo sem receita
          </p>
        </div>
      </div>

      {/* Gráfico Comparativo Receita vs Custos Diretos por Cliente */}
      {chartTopClientes.length > 0 && (
        <div className="card p-5">
          <div className="mb-4">
            <h3 className="font-display text-sm font-bold text-text-primary">
              Top Contas: Receita Gerada vs. Custos Diretos de Atendimento ({periodoLabel})
            </h3>
            <p className="text-xs text-text-secondary">
              Compara o faturamento recebido de cada cliente com os gastos diretos (diárias, viagens, eventos, produção) alocados a ele
            </p>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartTopClientes} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#242424" vertical={false} />
                <XAxis dataKey="nome" stroke="#999999" fontSize={10} tickLine={false} axisLine={false} />
                <YAxis
                  stroke="#888888"
                  fontSize={10}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => `R$${(v / 1000).toFixed(1)}k`}
                />
                <Tooltip
                  formatter={(v: any) => formatCurrency(Number(v || 0))}
                  contentStyle={{ backgroundColor: '#141414', borderColor: '#2A2A2A', borderRadius: '10px', fontSize: '11px' }}
                />
                <Legend verticalAlign="top" align="right" iconType="circle" wrapperStyle={{ fontSize: '11px', paddingBottom: '8px' }} />
                <Bar dataKey="Receita" fill="#10B981" radius={[4, 4, 0, 0]} maxBarSize={28} />
                <Bar dataKey="Custos Diretos" fill="#EF4444" radius={[4, 4, 0, 0]} maxBarSize={28} />
                <Bar dataKey="Margem" fill="#C9A84C" radius={[4, 4, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Tabela Ranking de Rentabilidade por Cliente com Drill-Down */}
      <div className="card p-0 overflow-hidden">
        <div className="px-5 py-4 border-b border-border bg-surface-elevated flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users size={16} className="text-gold" />
            <div>
              <h3 className="font-display text-sm font-bold text-text-primary">
                Ranking de Rentabilidade por Cliente ({itensFiltrados.length})
              </h3>
              <p className="text-[11px] text-text-secondary">
                Clique em qualquer cliente para abrir o extrato detalhado de receitas e custos da conta
              </p>
            </div>
          </div>

          <div className="relative min-w-[220px]">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
            <input
              type="text"
              placeholder="Filtrar cliente..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="input pl-8 py-1.5 text-xs w-full"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border bg-surface text-[10px] uppercase tracking-wider text-text-secondary">
                <th className="text-left py-3.5 px-5">Cliente</th>
                <th className="text-right py-3.5 px-4">Fee Contratual</th>
                <th className="text-right py-3.5 px-4">Receita no Período</th>
                <th className="text-right py-3.5 px-4">Custos Alocados</th>
                <th className="text-right py-3.5 px-4">Margem (R$)</th>
                <th className="text-center py-3.5 px-4">Margem (%)</th>
                <th className="text-right py-3.5 px-5">% Faturamento</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {itensFiltrados.map(item => {
                const isExp = clienteExpandidoId === item.clienteId
                const lancsDoCliente = isExp
                  ? lancamentosPeriodo.filter(
                      l =>
                        l.cliente_id === item.clienteId ||
                        (l.projeto_id && projToCliente.get(l.projeto_id) === item.clienteId)
                    )
                  : []

                return (
                  <ClientProfitRow
                    key={item.clienteId}
                    item={item}
                    isExp={isExp}
                    onToggle={() => setClienteExpandidoId(isExp ? null : item.clienteId)}
                    lancsDoCliente={lancsDoCliente}
                  />
                )
              })}
            </tbody>
          </table>
        </div>

        {/* Rodapé de Conciliação com Despesas Corporativas Não Alocadas */}
        <div className="p-4 bg-surface-elevated border-t border-border flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
          <div className="text-text-secondary">
            <span>Despesas Corporativas Não Alocadas a Clientes (Folha Fixa, Sede, Softwares): </span>
            <strong className="text-danger font-mono">{formatCurrency(dados.despesaCorporativaNaoAlocada)}</strong>
            {dados.receitaSemCliente > 0 && (
              <span className="ml-3">
                • Receitas Avulsas Gerais: <strong className="text-success font-mono">{formatCurrency(dados.receitaSemCliente)}</strong>
              </span>
            )}
          </div>
          <div className="font-display font-bold">
            <span className="text-text-secondary mr-2">Resultado Consolidado Final:</span>
            <span
              className={
                dados.totalReceita - dados.totalCustosAlocados - dados.despesaCorporativaNaoAlocada >= 0
                  ? 'text-gold'
                  : 'text-danger'
              }
            >
              {formatCurrency(dados.totalReceita - dados.totalCustosAlocados - dados.despesaCorporativaNaoAlocada)}
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}

function ClientProfitRow({ item, isExp, onToggle, lancsDoCliente }: any) {
  const badgeSaude =
    item.saude === 'excelente'
      ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
      : item.saude === 'saudavel'
      ? 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30'
      : item.saude === 'atencao'
      ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
      : 'bg-danger/15 text-danger border-danger/30'

  return (
    <>
      <tr onClick={onToggle} className="hover:bg-surface-elevated/50 cursor-pointer transition-colors">
        <td className="py-3.5 px-5">
          <div className="flex items-center gap-2">
            {isExp ? (
              <ChevronDown size={14} className="text-gold shrink-0" />
            ) : (
              <ChevronRight size={14} className="text-text-secondary shrink-0" />
            )}
            <div>
              <span className="font-semibold text-text-primary text-xs block">{item.nome}</span>
              <span className="text-[10px] text-text-secondary">
                {item.empresa === 'jota_tech' ? '💻 Jota Tech' : '⚽ Jota Esportivo'} • {item.qtdLancamentos} mov.
              </span>
            </div>
          </div>
        </td>
        <td className="py-3.5 px-4 text-right font-mono text-text-secondary tabular-nums">
          {item.valorContrato > 0 ? `${formatCurrency(item.valorContrato)}/mês` : '—'}
        </td>
        <td className="py-3.5 px-4 text-right font-display font-bold text-success tabular-nums">
          {formatCurrency(item.receitaPeriodo)}
        </td>
        <td className="py-3.5 px-4 text-right font-mono text-danger tabular-nums">
          {item.custosAlocados > 0 ? `−${formatCurrency(item.custosAlocados)}` : 'R$ 0,00'}
        </td>
        <td
          className={`py-3.5 px-4 text-right font-display font-bold tabular-nums ${
            item.margemContribuicao >= 0 ? 'text-gold' : 'text-danger'
          }`}
        >
          {formatCurrency(item.margemContribuicao)}
        </td>
        <td className="py-3.5 px-4 text-center">
          <span className={`px-2 py-0.5 rounded border text-[10px] font-mono font-bold ${badgeSaude}`}>
            {item.receitaPeriodo > 0 || item.custosAlocados > 0 ? `${item.margemPerc.toFixed(0)}%` : 'Sem baixa'}
          </span>
        </td>
        <td className="py-3.5 px-5 text-right font-mono text-text-secondary tabular-nums">
          {item.participacaoReceitaPerc.toFixed(1)}%
        </td>
      </tr>

      {isExp && (
        <tr className="bg-background/60">
          <td colSpan={7} className="px-8 py-3">
            {lancsDoCliente.length === 0 ? (
              <p className="text-[11px] text-text-secondary italic py-1">
                Nenhum lançamento liquidado neste período para {item.nome}.
              </p>
            ) : (
              <div className="space-y-1.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-gold mb-1">
                  Detalhamento de Movimentações da Conta ({lancsDoCliente.length})
                </p>
                {lancsDoCliente.map((l: Lancamento) => (
                  <div
                    key={l.id}
                    className="flex items-center justify-between text-[11px] py-1.5 px-3 rounded bg-surface border border-border/60"
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-text-secondary">{formatDate(l.data_lancamento)}</span>
                      <span className="font-medium text-text-primary">{l.descricao}</span>
                      {l.categoria?.nome && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-surface-elevated text-text-secondary">
                          {l.categoria.nome}
                        </span>
                      )}
                    </div>
                    <span
                      className={`font-mono font-bold tabular-nums ${
                        l.tipo === 'receita' ? 'text-success' : 'text-danger'
                      }`}
                    >
                      {l.tipo === 'receita' ? '+' : '−'}
                      {formatCurrency(l.valor)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </td>
        </tr>
      )}
    </>
  )
}
