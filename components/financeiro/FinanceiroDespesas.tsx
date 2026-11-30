'use client'

import { useMemo, useState } from 'react'
import {
  TrendingDown,
  Search,
  Plus,
  Layers,
  Repeat,
  Zap,
  CheckCircle2,
  Clock,
} from 'lucide-react'
import { formatCurrency, formatDate } from '@/lib/utils'
import {
  DISTINCT_CHART_PALETTE,
  isCustoDiretoOperacional,
  isLancamentoPago,
} from '@/lib/financeiro-utils'
import type { Lancamento, CategoriaFinanceiro } from '@/types'

interface FinanceiroDespesasProps {
  lancamentosPeriodo: Lancamento[]
  categorias: CategoriaFinanceiro[]
  periodoLabel: string
  onNovaDespesa: () => void
  onEditarLancamento: (l: Lancamento) => void
  isVisualizador?: boolean
}

export default function FinanceiroDespesas({
  lancamentosPeriodo,
  categorias,
  periodoLabel,
  onNovaDespesa,
  onEditarLancamento,
  isVisualizador = false,
}: FinanceiroDespesasProps) {
  const [searchTerm, setSearchTerm] = useState('')
  const [categoriaFiltro, setCategoriaFiltro] = useState('todas')
  const [naturezaFiltro, setNaturezaFiltro] = useState<'todas' | 'fixa' | 'variavel'>('todas')

  const todasDespesas = useMemo(() => {
    return lancamentosPeriodo.filter(l => l.tipo === 'despesa' && l.status !== 'cancelado')
  }, [lancamentosPeriodo])

  // Métricas analíticas de saídas no período
  const resumo = useMemo(() => {
    let total = 0
    let fixasOpex = 0
    let diretasVariaveis = 0
    let esportivo = 0
    let tech = 0
    let holding = 0

    const porCategoria: Record<string, { id: string; nome: string; valor: number; qtd: number; cor?: string }> = {}

    todasDespesas.forEach(d => {
      const val = Number(d.valor || 0)
      total += val

      if (d.is_recorrente || !isCustoDiretoOperacional(d)) {
        fixasOpex += val
      } else {
        diretasVariaveis += val
      }

      const emp = d.empresa || 'jota_esportivo'
      if (emp === 'jota_tech') tech += val
      else if (emp === 'holding') holding += val
      else esportivo += val

      const catKey = d.categoria_id || 'sem_cat'
      const catNome = d.categoria?.nome || 'Sem Categoria'
      if (!porCategoria[catKey]) {
        porCategoria[catKey] = { id: catKey, nome: catNome, valor: 0, qtd: 0, cor: d.categoria?.cor }
      }
      porCategoria[catKey].valor += val
      porCategoria[catKey].qtd += 1
    })

    const rankingCategorias = Object.values(porCategoria)
      .sort((a, b) => b.valor - a.valor)
      .map((c, idx) => ({
        ...c,
        perc: total > 0 ? (c.valor / total) * 100 : 0,
        corFinal: DISTINCT_CHART_PALETTE[idx % DISTINCT_CHART_PALETTE.length],
      }))

    const topMaioresGastos = [...todasDespesas]
      .sort((a, b) => Number(b.valor || 0) - Number(a.valor || 0))
      .slice(0, 5)

    return {
      total,
      fixasOpex,
      diretasVariaveis,
      esportivo,
      tech,
      holding,
      rankingCategorias,
      topMaioresGastos,
    }
  }, [todasDespesas])

  const despesasFiltradas = useMemo(() => {
    return todasDespesas
      .filter(d => {
        const matchSearch =
          d.descricao.toLowerCase().includes(searchTerm.toLowerCase()) ||
          (d.categoria?.nome && d.categoria.nome.toLowerCase().includes(searchTerm.toLowerCase())) ||
          (d.cliente?.nome && d.cliente.nome.toLowerCase().includes(searchTerm.toLowerCase()))
        const matchCat = categoriaFiltro === 'todas' || d.categoria_id === categoriaFiltro
        const isFixa = Boolean(d.is_recorrente) || !isCustoDiretoOperacional(d)
        const matchNat =
          naturezaFiltro === 'todas' ||
          (naturezaFiltro === 'fixa' && isFixa) ||
          (naturezaFiltro === 'variavel' && !isFixa)

        return matchSearch && matchCat && matchNat
      })
      .sort((a, b) => {
        const dateA = a.data_lancamento ? new Date(a.data_lancamento).getTime() : 0
        const dateB = b.data_lancamento ? new Date(b.data_lancamento).getTime() : 0
        return dateB - dateA
      })
  }, [todasDespesas, searchTerm, categoriaFiltro, naturezaFiltro])

  const categoriasDespesa = useMemo(() => categorias.filter(c => c.tipo === 'despesa'), [categorias])

  return (
    <div className="space-y-6 animate-fade-in">
      {/* KPIs de Custos do Período */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card border-danger/25">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-text-secondary uppercase tracking-wider">
              Saídas no Período ({periodoLabel})
            </span>
            <TrendingDown size={16} className="text-danger" />
          </div>
          <p className="kpi-number text-danger mt-2">{formatCurrency(resumo.total)}</p>
          <p className="text-[11px] text-text-secondary mt-1">{todasDespesas.length} lançamentos de saída</p>
        </div>

        <div className="card border-purple-500/25">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-purple-400 uppercase tracking-wider">
              Despesas Fixas & OPEX
            </span>
            <Repeat size={15} className="text-purple-400" />
          </div>
          <p className="kpi-number text-purple-400 mt-2">{formatCurrency(resumo.fixasOpex)}</p>
          <p className="text-[11px] text-text-secondary mt-1">
            {resumo.total > 0 ? ((resumo.fixasOpex / resumo.total) * 100).toFixed(0) : 0}% do total (folha, software, sede)
          </p>
        </div>

        <div className="card border-amber-500/25">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wider">
              Custos Diretos / Variáveis
            </span>
            <Zap size={15} className="text-amber-400" />
          </div>
          <p className="kpi-number text-amber-400 mt-2">{formatCurrency(resumo.diretasVariaveis)}</p>
          <p className="text-[11px] text-text-secondary mt-1">
            {resumo.total > 0 ? ((resumo.diretasVariaveis / resumo.total) * 100).toFixed(0) : 0}% do total (diárias, eventos, viagens)
          </p>
        </div>

        <div className="card border-border">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-text-secondary uppercase tracking-wider">
              Divisão na Holding
            </span>
            <Layers size={15} className="text-gold" />
          </div>
          <div className="mt-2 space-y-1 text-xs">
            <div className="flex justify-between">
              <span className="text-text-primary">Esportivo:</span>
              <strong className="font-mono">{formatCurrency(resumo.esportivo)}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-text-secondary">Tech:</span>
              <strong className="font-mono">{formatCurrency(resumo.tech)}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-text-secondary">Holding:</span>
              <strong className="font-mono">{formatCurrency(resumo.holding)}</strong>
            </div>
          </div>
        </div>
      </div>

      {/* Painel Duplo: Centros de Custo Ranqueados + Top 5 Maiores Despesas */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="card p-5 space-y-3">
          <div>
            <h3 className="font-display text-sm font-bold text-text-primary">Ranking por Centro de Custo</h3>
            <p className="text-[11px] text-text-secondary">Onde o orçamento está sendo consumido em {periodoLabel}</p>
          </div>

          {resumo.rankingCategorias.length === 0 ? (
            <p className="text-xs text-text-secondary italic py-6 text-center">Sem despesas no período.</p>
          ) : (
            <div className="space-y-2.5">
              {resumo.rankingCategorias.map(cat => (
                <div key={cat.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-text-primary flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: cat.corFinal }} />
                      <span>{cat.nome}</span>
                      <span className="text-[10px] text-text-secondary">({cat.qtd})</span>
                    </span>
                    <span className="font-mono tabular-nums">
                      <strong className="text-text-primary">{formatCurrency(cat.valor)}</strong>{' '}
                      <span className="text-text-secondary text-[11px]">({cat.perc.toFixed(1)}%)</span>
                    </span>
                  </div>
                  <div className="w-full h-2 bg-surface-elevated rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${Math.max(3, cat.perc)}%`, backgroundColor: cat.corFinal }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card p-5 space-y-3">
          <div>
            <h3 className="font-display text-sm font-bold text-text-primary">Top 5 Maiores Desembolsos</h3>
            <p className="text-[11px] text-text-secondary">Maiores saídas individuais registradas no período</p>
          </div>

          {resumo.topMaioresGastos.length === 0 ? (
            <p className="text-xs text-text-secondary italic py-6 text-center">Sem despesas no período.</p>
          ) : (
            <div className="divide-y divide-border/60">
              {resumo.topMaioresGastos.map((g, idx) => (
                <div
                  key={g.id}
                  onClick={() => onEditarLancamento(g)}
                  className="py-2.5 flex items-center justify-between gap-3 text-xs cursor-pointer hover:bg-surface-elevated/40 px-2 rounded transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-5 h-5 rounded-full bg-danger/15 text-danger font-mono text-[10px] font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="font-semibold text-text-primary truncate">{g.descricao}</p>
                      <p className="text-[10px] text-text-secondary">
                        {formatDate(g.data_lancamento)} • {g.categoria?.nome || 'Sem Categoria'}
                        {g.cliente?.nome ? ` • ${g.cliente.nome}` : ''}
                      </p>
                    </div>
                  </div>
                  <span className="font-display font-bold text-danger tabular-nums shrink-0">
                    −{formatCurrency(g.valor)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Filtros & Ação */}
      <div className="flex flex-col md:flex-row gap-3 items-center justify-between bg-surface border border-border p-4 rounded-xl">
        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          <div className="relative flex-1 min-w-[200px] md:flex-initial">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" size={14} />
            <input
              type="text"
              placeholder="Buscar despesa, fornecedor ou cliente..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="input pl-9 py-1.5 text-xs"
            />
          </div>

          <div className="flex items-center p-1 bg-surface-elevated rounded-lg border border-border text-xs">
            <button
              type="button"
              onClick={() => setNaturezaFiltro('todas')}
              className={`py-1 px-2.5 rounded font-semibold transition-all ${
                naturezaFiltro === 'todas' ? 'bg-surface text-text-primary shadow-sm' : 'text-text-secondary'
              }`}
            >
              Todas
            </button>
            <button
              type="button"
              onClick={() => setNaturezaFiltro('fixa')}
              className={`py-1 px-2.5 rounded font-semibold transition-all ${
                naturezaFiltro === 'fixa' ? 'bg-purple-500/20 text-purple-300' : 'text-text-secondary'
              }`}
            >
              Fixas / OPEX
            </button>
            <button
              type="button"
              onClick={() => setNaturezaFiltro('variavel')}
              className={`py-1 px-2.5 rounded font-semibold transition-all ${
                naturezaFiltro === 'variavel' ? 'bg-amber-500/20 text-amber-300' : 'text-text-secondary'
              }`}
            >
              Diretas / Variáveis
            </button>
          </div>

          <select
            value={categoriaFiltro}
            onChange={e => setCategoriaFiltro(e.target.value)}
            className="input py-1.5 pr-8 text-xs bg-surface-elevated font-medium"
          >
            <option value="todas">Categoria: Todas</option>
            {categoriasDespesa.map(c => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
        </div>

        {!isVisualizador && (
          <button
            type="button"
            onClick={onNovaDespesa}
            className="btn-danger flex items-center gap-1.5 text-xs py-2 px-3.5 w-full md:w-auto justify-center font-bold"
          >
            <Plus size={14} />
            <span>Registrar Despesa</span>
          </button>
        )}
      </div>

      {/* Tabela Detalhada de Despesas */}
      <div className="card p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border bg-surface text-[10px] uppercase tracking-wider text-text-secondary">
                <th className="text-left px-5 py-3.5">Data</th>
                <th className="text-left px-4 py-3.5">Descrição / Destino</th>
                <th className="text-left px-4 py-3.5">Natureza</th>
                <th className="text-left px-4 py-3.5">Categoria</th>
                <th className="text-left px-4 py-3.5">Cliente / Projeto</th>
                <th className="text-center px-4 py-3.5">Situação</th>
                <th className="text-right px-5 py-3.5">Valor Saída</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {despesasFiltradas.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center text-text-secondary italic">
                    Nenhuma despesa encontrada com os filtros selecionados.
                  </td>
                </tr>
              ) : (
                despesasFiltradas.map(d => {
                  const isFixa = Boolean(d.is_recorrente) || !isCustoDiretoOperacional(d)
                  const pago = isLancamentoPago(d)

                  return (
                    <tr
                      key={d.id}
                      onClick={() => onEditarLancamento(d)}
                      className="hover:bg-surface-elevated/40 transition-colors cursor-pointer group"
                    >
                      <td className="px-5 py-3.5 text-text-secondary font-mono">{formatDate(d.data_lancamento)}</td>
                      <td className="px-4 py-3.5">
                        <span className="font-medium text-text-primary group-hover:text-gold transition-colors">
                          {d.descricao}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        {isFixa ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-purple-500/15 text-purple-300 border border-purple-500/30">
                            Fixo / OPEX
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                            Direto / Produção
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-text-secondary">{d.categoria?.nome || '—'}</td>
                      <td className="px-4 py-3.5 text-text-secondary">{d.cliente?.nome || d.projeto?.nome || '—'}</td>
                      <td className="px-4 py-3.5 text-center">
                        {pago ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-400">
                            <CheckCircle2 size={11} />
                            <span>Pago</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-400">
                            <Clock size={11} />
                            <span>Pendente</span>
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right font-display font-bold tabular-nums text-danger text-sm">
                        −{formatCurrency(d.valor)}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
