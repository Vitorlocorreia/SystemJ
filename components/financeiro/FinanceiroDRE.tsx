'use client'

import { useMemo, useState } from 'react'
import {
  FileSpreadsheet,
  TrendingUp,
  TrendingDown,
  ChevronDown,
  ChevronRight,
  Target,
  Scale,
  Columns,
  ListTree,
} from 'lucide-react'
import { formatCurrency } from '@/lib/utils'
import {
  calcularDRE,
  calcVariacaoPerc,
  MONTH_SHORT,
  getDataEfetiva,
  isLancamentoPago,
  DIVISOES_RECEITA_OFICIAIS,
  type RegimeContabil,
} from '@/lib/financeiro-utils'
import {
  calcularTributosOperacao,
  DEFAULT_CONFIG_FISCAL_GRUPO,
  type ConfigFiscalGrupo,
} from '@/lib/fiscal-utils'
import type { Lancamento, Cliente } from '@/types'

interface FinanceiroDREProps {
  lancamentosPeriodo: Lancamento[]
  lancamentosPeriodoAnterior: Lancamento[]
  lancamentosHistoricoEmpresa: Lancamento[]
  clientes?: Cliente[]
  configFiscal?: ConfigFiscalGrupo
  empresaFiltro?: string
  periodoLabel: string
  periodoAnteriorLabel: string
  regime: RegimeContabil
}

export default function FinanceiroDRE({
  lancamentosPeriodo,
  lancamentosPeriodoAnterior,
  lancamentosHistoricoEmpresa,
  clientes = [],
  configFiscal = DEFAULT_CONFIG_FISCAL_GRUPO,
  empresaFiltro = 'todos',
  periodoLabel,
  periodoAnteriorLabel,
  regime,
}: FinanceiroDREProps) {
  const [visao, setVisao] = useState<'comparativa' | 'mensal_6m'>('comparativa')
  const [exibirProvisaoFiscal, setExibirProvisaoFiscal] = useState(true)
  const [expandedCodes, setExpandedCodes] = useState<Record<string, boolean>>({
    '1': true,
    '2': true,
    '4': true,
  })

  function toggleExpand(code: string) {
    setExpandedCodes(prev => ({ ...prev, [code]: !prev[code] }))
  }

  const dreAtual = useMemo(() => calcularDRE(lancamentosPeriodo, clientes), [lancamentosPeriodo, clientes])
  const dreAnterior = useMemo(() => calcularDRE(lancamentosPeriodoAnterior, clientes), [lancamentosPeriodoAnterior, clientes])

  // Cálculo de Provisão Tributária (Simples Nacional DAS + Reforma Tributária CBS/IBS) sobre a Receita do Período
  const provisaoFiscal = useMemo(() => {
    const empKey =
      empresaFiltro === 'jota_tech'
        ? 'jota_tech'
        : empresaFiltro === 'holding'
        ? 'holding'
        : 'jota_esportivo'
    const cfg = configFiscal[empKey]
    const receitaAnualizadaAuto = lancamentosHistoricoEmpresa
      .filter(l => l.tipo === 'receita' && l.status !== 'cancelado')
      .reduce((s, l) => s + Number(l.valor || 0), 0)

    const calc = calcularTributosOperacao({
      valorOperacao: dreAtual.receitaBruta,
      config: cfg,
      rbt12Auto: Math.max(180_000, receitaAnualizadaAuto),
    })

    const resultadoPosImpostos = dreAtual.resultadoLiquido - calc.totalTributosProvisionado
    const margemPosImpostos = dreAtual.receitaBruta > 0 ? (resultadoPosImpostos / dreAtual.receitaBruta) * 100 : 0

    return { calc, cfg, resultadoPosImpostos, margemPosImpostos }
  }, [dreAtual, configFiscal, empresaFiltro, lancamentosHistoricoEmpresa])

  // Ponto de Equilíbrio Contábil (Break-Even = Despesas Fixas / Índice de Margem de Contribuição)
  const breakEven = useMemo(() => {
    const indiceMC = dreAtual.receitaBruta > 0 ? dreAtual.margemContribuicao / dreAtual.receitaBruta : 0
    if (indiceMC <= 0) {
      return {
        valor: dreAtual.despesasFixasEOpex + dreAtual.custosDiretos,
        atingidoPerc: 0,
      }
    }
    const ponto = dreAtual.despesasFixasEOpex / indiceMC
    const atingidoPerc = ponto > 0 ? (dreAtual.receitaBruta / ponto) * 100 : 100
    return { valor: ponto, atingidoPerc }
  }, [dreAtual])

  // Matriz DRE Mês a Mês (Últimos 6 meses)
  const matrizMensal = useMemo(() => {
    const now = new Date()
    const cols: { key: string; label: string; lancs: Lancamento[] }[] = []

    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
      cols.push({
        key,
        label: `${MONTH_SHORT[d.getMonth()]}/${String(d.getFullYear()).slice(-2)}`,
        lancs: [],
      })
    }

    lancamentosHistoricoEmpresa.forEach(l => {
      if (l.status === 'cancelado') return
      if (regime === 'caixa' && !isLancamentoPago(l)) return
      const dRef = getDataEfetiva(l, regime)
      if (!dRef) return
      const mKey = dRef.slice(0, 7)
      const col = cols.find(c => c.key === mKey)
      if (col) col.lancs.push(l)
    })

    const dres = cols.map(c => ({
      key: c.key,
      label: c.label,
      dre: calcularDRE(c.lancs, clientes),
    }))

    const acumulado = calcularDRE(cols.flatMap(c => c.lancs), clientes)
    return { dres, acumulado }
  }, [lancamentosHistoricoEmpresa, regime, clientes])

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header & Seletor de Visão da DRE */}
      <div className="bg-surface border border-border p-4 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-gold-muted text-gold border border-gold/30">
            <FileSpreadsheet size={20} />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-display text-sm font-bold text-text-primary">
                DRE Gerencial — Demonstrativo de Resultado do Exercício
              </h3>
              <span className="badge border border-gold/30 bg-gold-muted text-gold text-[10px] font-bold">
                {regime === 'caixa' ? 'Regime de Caixa (Realizado)' : 'Regime de Competência'}
              </span>
            </div>
            <p className="text-xs text-text-secondary mt-0.5">
              Análise Vertical (% sobre Receita Bruta) e Horizontal (comparativo temporal) • {periodoLabel}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
          <button
            type="button"
            onClick={() => setExibirProvisaoFiscal(v => !v)}
            className={`py-1.5 px-3 rounded-lg border text-xs font-bold transition-all ${
              exibirProvisaoFiscal
                ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300'
                : 'border-border bg-surface-elevated text-text-secondary hover:text-text-primary'
            }`}
          >
            🧾 Provisão Fiscal: {exibirProvisaoFiscal ? 'Ativa' : 'Oculta'}
          </button>

          <div className="flex items-center p-1 bg-surface-elevated rounded-lg border border-border text-xs">
            <button
              type="button"
              onClick={() => setVisao('comparativa')}
              className={`py-1.5 px-3 rounded-md font-bold flex items-center gap-1.5 transition-all ${
                visao === 'comparativa' ? 'bg-gold text-black shadow-gold-glow' : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              <ListTree size={14} />
              <span>DRE Analítica ({periodoLabel})</span>
            </button>
            <button
              type="button"
              onClick={() => setVisao('mensal_6m')}
              className={`py-1.5 px-3 rounded-md font-bold flex items-center gap-1.5 transition-all ${
                visao === 'mensal_6m' ? 'bg-gold text-black shadow-gold-glow' : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              <Columns size={14} />
              <span>Matriz 6 Meses</span>
            </button>
          </div>
        </div>
      </div>

      {/* Faixa de Impacto Tributário (Simples Nacional DAS + Reforma Tributária CBS/IBS) */}
      {exibirProvisaoFiscal && provisaoFiscal.calc.regime !== 'nao_constituida' && dreAtual.receitaBruta > 0 && (
        <div className="p-4 rounded-xl bg-surface border border-cyan-500/30 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold text-cyan-400 uppercase tracking-wider">
                🧾 Provisão Fiscal Estimada ({provisaoFiscal.cfg.regime === 'simples_nacional' ? 'Simples Nacional' : 'Regime Regular'})
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-300 border border-cyan-500/20">
                Alíquota Efetiva: {provisaoFiscal.calc.aliquotaTotalEfetiva.toFixed(2)}%
              </span>
              {provisaoFiscal.calc.anexoAplicado && (
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-surface-elevated text-text-secondary border border-border">
                  {provisaoFiscal.calc.anexoAplicado === 'anexo_iii' ? 'Anexo III' : 'Anexo V'} • Faixa {provisaoFiscal.calc.faixaSimples}
                </span>
              )}
            </div>
            <p className="text-[11px] text-text-secondary">
              Referência RTC {provisaoFiscal.calc.anoReferencia}: CBS ({provisaoFiscal.calc.aliquotaCbs}%) = {formatCurrency(provisaoFiscal.calc.valorCbs)} • IBS ({provisaoFiscal.calc.aliquotaIbs}%) = {formatCurrency(provisaoFiscal.calc.valorIbs)} ({provisaoFiscal.calc.faseRtc})
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs shrink-0">
            <div>
              <span className="text-[10px] text-text-secondary uppercase block">Tributos Provisionados</span>
              <strong className="font-display text-sm text-danger tabular-nums">
                −{formatCurrency(provisaoFiscal.calc.totalTributosProvisionado)}
              </strong>
            </div>
            <div className="border-l border-border pl-4">
              <span className="text-[10px] text-text-secondary uppercase block">Receita Líquida Real</span>
              <strong className="font-display text-sm text-success tabular-nums">
                {formatCurrency(provisaoFiscal.calc.receitaLiquidaAposImpostos)}
              </strong>
            </div>
            <div className="border-l border-border pl-4">
              <span className="text-[10px] text-gold uppercase block font-bold">Lucro Pós-Impostos</span>
              <strong className={`font-display text-base tabular-nums ${provisaoFiscal.resultadoPosImpostos >= 0 ? 'text-gold' : 'text-danger'}`}>
                {formatCurrency(provisaoFiscal.resultadoPosImpostos)} ({provisaoFiscal.margemPosImpostos.toFixed(1)}%)
              </strong>
            </div>
          </div>
        </div>
      )}

      {/* Cards Executivos da DRE: Margem Bruta, OPEX, EBITDA e Ponto de Equilíbrio */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="card border-success/25">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-text-secondary uppercase tracking-wider">Receita Bruta</span>
            <span className="text-[10px] font-mono font-bold text-success bg-success/10 px-2 py-0.5 rounded">100% AV</span>
          </div>
          <p className="kpi-number text-success mt-2">{formatCurrency(dreAtual.receitaBruta)}</p>
          <p className="text-[11px] text-text-secondary mt-1">
            Recorrente: <strong>{formatCurrency(dreAtual.receitaRecorrente)}</strong> • Avulsa: <strong>{formatCurrency(dreAtual.receitaAvulsa)}</strong>
          </p>
        </div>

        <div className="card border-cyan-500/25">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-cyan-400 uppercase tracking-wider">Margem de Contribuição</span>
            <span className="text-[10px] font-mono font-bold text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded">
              {dreAtual.margemContribuicaoPerc.toFixed(1)}% AV
            </span>
          </div>
          <p className="kpi-number text-cyan-400 mt-2">{formatCurrency(dreAtual.margemContribuicao)}</p>
          <p className="text-[11px] text-text-secondary mt-1">
            Após deduzir {formatCurrency(dreAtual.custosDiretos)} de custos diretos
          </p>
        </div>

        <div className={`card ${dreAtual.resultadoLiquido >= 0 ? 'border-gold/35 shadow-gold-glow' : 'border-danger/35'}`}>
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-gold uppercase tracking-wider">Resultado Líquido (EBITDA)</span>
            <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded ${dreAtual.resultadoLiquido >= 0 ? 'bg-gold-muted text-gold' : 'bg-danger/15 text-danger'}`}>
              {dreAtual.margemLiquidaPerc.toFixed(1)}% Margem
            </span>
          </div>
          <p className={`kpi-number mt-2 ${dreAtual.resultadoLiquido >= 0 ? 'text-gold' : 'text-danger'}`}>
            {formatCurrency(dreAtual.resultadoLiquido)}
          </p>
          <p className="text-[11px] text-text-secondary mt-1">
            Estrutura/OPEX: {formatCurrency(dreAtual.despesasFixasEOpex)}
          </p>
        </div>

        <div className="card border-border">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-text-secondary uppercase tracking-wider">Ponto de Equilíbrio</span>
            <Target size={15} className="text-gold" />
          </div>
          <p className="kpi-number text-text-primary mt-2">{formatCurrency(breakEven.valor)}</p>
          <div className="mt-2 space-y-1">
            <div className="w-full h-1.5 bg-surface-elevated rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full ${breakEven.atingidoPerc >= 100 ? 'bg-success' : 'bg-amber-400'}`}
                style={{ width: `${Math.min(100, Math.max(0, breakEven.atingidoPerc))}%` }}
              />
            </div>
            <p className="text-[10px] text-text-secondary flex justify-between">
              <span>Break-even operacional</span>
              <strong className={breakEven.atingidoPerc >= 100 ? 'text-success' : 'text-amber-400'}>
                {breakEven.atingidoPerc.toFixed(0)}% coberto
              </strong>
            </p>
          </div>
        </div>
      </div>

      {visao === 'comparativa' ? (
        /* VISÃO 1: DRE ANALÍTICA COM ANÁLISE VERTICAL E HORIZONTAL */
        <div className="card p-0 overflow-hidden">
          <div className="px-5 py-4 border-b border-border bg-surface-elevated flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Scale size={15} className="text-gold" />
              <h4 className="font-display text-sm font-bold text-text-primary">
                Estrutura Contábil Detalhada — {periodoLabel}
              </h4>
            </div>
            <span className="text-[11px] text-text-secondary">
              Clique nas linhas com seta para expandir as categorias
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border bg-surface text-[10px] uppercase tracking-wider text-text-secondary">
                  <th className="text-left py-3.5 px-5">Conta / Rubrica Gerencial</th>
                  <th className="text-right py-3.5 px-4">{periodoLabel}</th>
                  <th className="text-right py-3.5 px-4">AV (% Receita)</th>
                  {periodoAnteriorLabel && (
                    <>
                      <th className="text-right py-3.5 px-4">{periodoAnteriorLabel}</th>
                      <th className="text-right py-3.5 px-5">AH (Variação)</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {dreAtual.linhas.map((linha, idx) => {
                  const hasSub = Boolean(linha.subitens && linha.subitens.length > 0)
                  const isOpen = Boolean(expandedCodes[linha.codigo])
                  const linhaAnt = dreAnterior.linhas[idx]
                  const valorAnt = linhaAnt ? linhaAnt.valor : 0
                  const delta = calcVariacaoPerc(Math.abs(linha.valor), Math.abs(valorAnt))

                  const rowStyle =
                    linha.tipo === 'resultado'
                      ? 'bg-gold/[0.08] font-bold border-t-2 border-gold/40'
                      : linha.tipo === 'subtotal'
                      ? 'bg-surface-elevated/80 font-bold'
                      : linha.destaque
                      ? 'bg-surface-elevated/40 font-semibold'
                      : ''

                  const valColor =
                    linha.tipo === 'resultado'
                      ? linha.valor >= 0
                        ? 'text-gold text-sm'
                        : 'text-danger text-sm'
                      : linha.tipo === 'receita'
                      ? 'text-success'
                      : linha.tipo === 'subtotal'
                      ? 'text-cyan-400'
                      : 'text-danger'

                  return (
                    <FragmentRow
                      key={linha.codigo}
                      linha={linha}
                      hasSub={hasSub}
                      isOpen={isOpen}
                      onToggle={() => toggleExpand(linha.codigo)}
                      rowStyle={rowStyle}
                      valColor={valColor}
                      periodoAnteriorLabel={periodoAnteriorLabel}
                      valorAnt={valorAnt}
                      delta={delta}
                    />
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* VISÃO 2: MATRIZ DRE MÊS A MÊS (6 MESES + ACUMULADO) */
        <div className="card p-0 overflow-hidden">
          <div className="px-5 py-4 border-b border-border bg-surface-elevated flex items-center justify-between">
            <div>
              <h4 className="font-display text-sm font-bold text-text-primary">
                Evolução da DRE Mês a Mês (Últimos 6 Meses + Consolidado)
              </h4>
              <p className="text-xs text-text-secondary">
                Comparação horizontal direta de faturamento, custos diretos, OPEX e margem líquida
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border bg-surface text-[10px] uppercase tracking-wider text-text-secondary">
                  <th className="text-left py-3.5 px-4 min-w-[210px]">Indicador DRE</th>
                  {matrizMensal.dres.map(col => (
                    <th key={col.key} className="text-right py-3.5 px-3 font-mono">
                      {col.label}
                    </th>
                  ))}
                  <th className="text-right py-3.5 px-4 bg-surface-elevated text-gold font-bold">
                    Acumulado 6m
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {/* Divisões Oficiais de Receita */}
                {DIVISOES_RECEITA_OFICIAIS.map(div => (
                  <tr key={div.nome} className="hover:bg-surface-elevated/30">
                    <td className="py-2.5 px-4 text-text-secondary pl-6 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: div.cor }} />
                      <span>{div.icone} {div.nome}</span>
                    </td>
                    {matrizMensal.dres.map(c => (
                      <td key={c.key} className="py-2.5 px-3 text-right font-mono tabular-nums text-text-secondary">
                        {formatCurrency(c.dre.receitaPorDivisao[div.nome] || 0)}
                      </td>
                    ))}
                    <td className="py-2.5 px-4 text-right font-mono font-semibold bg-surface-elevated/50 tabular-nums">
                      {formatCurrency(matrizMensal.acumulado.receitaPorDivisao[div.nome] || 0)}
                    </td>
                  </tr>
                ))}

                {/* Outras Receitas / Projetos Extras */}
                <tr className="hover:bg-surface-elevated/30">
                  <td className="py-2.5 px-4 text-text-secondary pl-6 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full shrink-0 bg-purple-500" />
                    <span>⚡ Outras Receitas & Projetos Extras</span>
                  </td>
                  {matrizMensal.dres.map(c => (
                    <td key={c.key} className="py-2.5 px-3 text-right font-mono tabular-nums text-text-secondary">
                      {formatCurrency(c.dre.receitaPorDivisao['Outras Receitas / Projetos'] || 0)}
                    </td>
                  ))}
                  <td className="py-2.5 px-4 text-right font-mono font-semibold bg-surface-elevated/50 tabular-nums">
                    {formatCurrency(matrizMensal.acumulado.receitaPorDivisao['Outras Receitas / Projetos'] || 0)}
                  </td>
                </tr>

                {/* Receita Bruta */}
                <tr className="bg-surface-elevated/50 font-bold">
                  <td className="py-3.5 px-4 text-success">(+) Receita Operacional Bruta</td>
                  {matrizMensal.dres.map(c => (
                    <td key={c.key} className="py-3.5 px-3 text-right font-display tabular-nums text-success">
                      {formatCurrency(c.dre.receitaBruta)}
                    </td>
                  ))}
                  <td className="py-3.5 px-4 text-right font-display tabular-nums text-success bg-surface-elevated">
                    {formatCurrency(matrizMensal.acumulado.receitaBruta)}
                  </td>
                </tr>

                {/* Custos Diretos */}
                <tr className="hover:bg-surface-elevated/30">
                  <td className="py-3 px-4 text-danger">(−) Custos Diretos Operacionais</td>
                  {matrizMensal.dres.map(c => (
                    <td key={c.key} className="py-3 px-3 text-right font-mono tabular-nums text-danger">
                      −{formatCurrency(c.dre.custosDiretos)}
                    </td>
                  ))}
                  <td className="py-3 px-4 text-right font-mono font-semibold text-danger bg-surface-elevated/50 tabular-nums">
                    −{formatCurrency(matrizMensal.acumulado.custosDiretos)}
                  </td>
                </tr>

                {/* Margem de Contribuição */}
                <tr className="bg-surface-elevated/60 font-bold">
                  <td className="py-3 px-4 text-cyan-400">(=) Margem de Contribuição</td>
                  {matrizMensal.dres.map(c => (
                    <td key={c.key} className="py-3 px-3 text-right font-display tabular-nums text-cyan-400">
                      {formatCurrency(c.dre.margemContribuicao)}
                    </td>
                  ))}
                  <td className="py-3 px-4 text-right font-display tabular-nums text-cyan-400 bg-surface-elevated">
                    {formatCurrency(matrizMensal.acumulado.margemContribuicao)}
                  </td>
                </tr>

                {/* Despesas OPEX */}
                <tr className="hover:bg-surface-elevated/30">
                  <td className="py-3 px-4 text-danger">(−) Despesas Fixas & OPEX</td>
                  {matrizMensal.dres.map(c => (
                    <td key={c.key} className="py-3 px-3 text-right font-mono tabular-nums text-danger">
                      −{formatCurrency(c.dre.despesasFixasEOpex)}
                    </td>
                  ))}
                  <td className="py-3 px-4 text-right font-mono font-semibold text-danger bg-surface-elevated/50 tabular-nums">
                    −{formatCurrency(matrizMensal.acumulado.despesasFixasEOpex)}
                  </td>
                </tr>

                {/* Resultado Líquido */}
                <tr className="bg-gold/[0.08] font-bold border-t-2 border-gold/40">
                  <td className="py-4 px-4 text-gold">(=) Resultado Líquido (R$)</td>
                  {matrizMensal.dres.map(c => (
                    <td
                      key={c.key}
                      className={`py-4 px-3 text-right font-display text-sm tabular-nums ${
                        c.dre.resultadoLiquido >= 0 ? 'text-gold' : 'text-danger'
                      }`}
                    >
                      {formatCurrency(c.dre.resultadoLiquido)}
                    </td>
                  ))}
                  <td
                    className={`py-4 px-4 text-right font-display text-sm tabular-nums bg-gold/15 ${
                      matrizMensal.acumulado.resultadoLiquido >= 0 ? 'text-gold' : 'text-danger'
                    }`}
                  >
                    {formatCurrency(matrizMensal.acumulado.resultadoLiquido)}
                  </td>
                </tr>

                {/* Margem Líquida % */}
                <tr className="bg-surface">
                  <td className="py-2.5 px-4 text-text-secondary font-semibold">Margem Líquida (%)</td>
                  {matrizMensal.dres.map(c => (
                    <td key={c.key} className="py-2.5 px-3 text-right font-mono text-[11px] text-text-secondary">
                      {c.dre.receitaBruta > 0 ? `${c.dre.margemLiquidaPerc.toFixed(1)}%` : '—'}
                    </td>
                  ))}
                  <td className="py-2.5 px-4 text-right font-mono font-bold text-gold bg-surface-elevated">
                    {matrizMensal.acumulado.receitaBruta > 0
                      ? `${matrizMensal.acumulado.margemLiquidaPerc.toFixed(1)}%`
                      : '—'}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}

function FragmentRow({
  linha,
  hasSub,
  isOpen,
  onToggle,
  rowStyle,
  valColor,
  periodoAnteriorLabel,
  valorAnt,
  delta,
}: any) {
  const isCostLine = linha.tipo === 'deducao' || linha.tipo === 'despesa'

  return (
    <>
      <tr
        onClick={hasSub ? onToggle : undefined}
        className={`${rowStyle} ${hasSub ? 'cursor-pointer hover:bg-surface-elevated' : ''} transition-colors`}
      >
        <td className="py-3.5 px-5">
          <div className="flex items-center gap-2">
            {hasSub ? (
              isOpen ? (
                <ChevronDown size={14} className="text-gold shrink-0" />
              ) : (
                <ChevronRight size={14} className="text-text-secondary shrink-0" />
              )
            ) : (
              <span className="w-3.5 shrink-0" />
            )}
            <span className={linha.destaque ? 'font-bold text-text-primary' : 'font-medium text-text-primary'}>
              {linha.titulo}
            </span>
          </div>
        </td>

        <td className={`py-3.5 px-4 text-right font-display font-bold tabular-nums ${valColor}`}>
          {formatCurrency(linha.valor)}
        </td>

        <td className="py-3.5 px-4 text-right font-mono text-text-secondary tabular-nums">
          {linha.percReceita.toFixed(1)}%
        </td>

        {periodoAnteriorLabel && (
          <>
            <td className="py-3.5 px-4 text-right font-mono text-text-secondary tabular-nums">
              {formatCurrency(valorAnt)}
            </td>
            <td className="py-3.5 px-5 text-right">
              {delta === null ? (
                <span className="text-text-secondary/50">—</span>
              ) : (
                <span
                  className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                    delta === 0
                      ? 'bg-surface-elevated text-text-secondary'
                      : (delta > 0 && !isCostLine) || (delta < 0 && isCostLine)
                      ? 'bg-success/15 text-success'
                      : 'bg-danger/15 text-danger'
                  }`}
                >
                  {delta > 0 ? <TrendingUp size={11} /> : delta < 0 ? <TrendingDown size={11} /> : null}
                  <span>{delta > 0 ? `+${delta.toFixed(1)}%` : `${delta.toFixed(1)}%`}</span>
                </span>
              )}
            </td>
          </>
        )}
      </tr>

      {hasSub &&
        isOpen &&
        linha.subitens.map((sub: any) => (
          <tr key={sub.nome} className="bg-background/40 text-[11px] hover:bg-surface-elevated/20">
            <td className="py-2.5 px-5 pl-12 text-text-secondary flex items-center gap-2">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: sub.cor || '#888888' }}
              />
              <span>{sub.nome}</span>
            </td>
            <td className="py-2.5 px-4 text-right font-mono text-text-primary tabular-nums">
              {isCostLine ? `−${formatCurrency(sub.valor)}` : formatCurrency(sub.valor)}
            </td>
            <td className="py-2.5 px-4 text-right font-mono text-text-secondary tabular-nums">
              {sub.percReceita.toFixed(1)}%
            </td>
            {periodoAnteriorLabel && (
              <>
                <td className="py-2.5 px-4 text-right text-text-secondary/40">—</td>
                <td className="py-2.5 px-5 text-right text-text-secondary/40">—</td>
              </>
            )}
          </tr>
        ))}
    </>
  )
}
