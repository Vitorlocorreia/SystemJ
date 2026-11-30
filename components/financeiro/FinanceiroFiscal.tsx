'use client'

import { useMemo, useState, useRef } from 'react'
import { toast } from 'sonner'
import {
  Landmark,
  Calculator,
  FileCode2,
  Printer,
  Upload,
  Settings2,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  FileDown,
  ShieldCheck,
} from 'lucide-react'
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
import { formatCurrency } from '@/lib/utils'
import { parseCurrencyBR } from '@/lib/financeiro-utils'
import {
  calcularTributosOperacao,
  CURVA_RTC_ANUAL,
  MAPEAMENTO_NBS_DIVISOES,
  saveConfigFiscalLocal,
  type ConfigFiscalGrupo,
  type ConfigFiscalEmpresa,
  type AnexoSimples,
  type DadosNfseXml,
} from '@/lib/fiscal-utils'
import type { Cliente, Lancamento, EmpresaGrupo } from '@/types'

interface FinanceiroFiscalProps {
  clientes: Cliente[]
  lancamentos: Lancamento[]
  configFiscal: ConfigFiscalGrupo
  onConfigFiscalChange: (cfg: ConfigFiscalGrupo) => void
  empresaFiltroGlobal: string
}

export default function FinanceiroFiscal({
  clientes,
  lancamentos,
  configFiscal,
  onConfigFiscalChange,
  empresaFiltroGlobal,
}: FinanceiroFiscalProps) {
  const [subAba, setSubAba] = useState<'simulador' | 'danfse' | 'config'>('simulador')

  // Estado do Simulador Tributário (Simples Nacional + Reforma Tributária CBS/IBS)
  const [empresaSim, setEmpresaSim] = useState<EmpresaGrupo>(
    empresaFiltroGlobal === 'jota_tech' ? 'jota_tech' : 'jota_esportivo'
  )
  const [valorSimInput, setValorSimInput] = useState('2000')
  const [anoSim, setAnoSim] = useState<number>(2026)
  const [divisaoSim, setDivisaoSim] = useState<string>(MAPEAMENTO_NBS_DIVISOES[0].divisao)
  const [anexoSim, setAnexoSim] = useState<AnexoSimples>('anexo_iii')
  const [testandoApiReceita, setTestandoApiReceita] = useState(false)
  const [statusApiReceita, setStatusApiReceita] = useState<string | null>(null)

  // Estado do Gerador / Leitor de DANFSe (XML -> PDF)
  const [xmlInput, setXmlInput] = useState('')
  const [situacaoNota, setSituacaoNota] = useState<'0' | '1' | '2'>('0')
  const [exibirCanhoto, setExibirCanhoto] = useState(true)
  const [gerandoDanfse, setGerandoDanfse] = useState(false)
  const [dadosDanfse, setDadosDanfse] = useState<DadosNfseXml | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Estado local da aba de Configuração Fiscal
  const [empresaConfigTab, setEmpresaConfigTab] = useState<EmpresaGrupo>('jota_esportivo')

  // Receita anualizada automática a partir dos lançamentos reais do banco
  const rbt12Auto = useMemo(() => {
    const recEmpresa = lancamentos
      .filter(l => l.tipo === 'receita' && l.status !== 'cancelado' && (l.empresa || 'jota_esportivo') === empresaSim)
      .reduce((s, l) => s + Number(l.valor || 0), 0)
    const mesesDistintos = new Set(
      lancamentos
        .filter(l => l.tipo === 'receita' && (l.empresa || 'jota_esportivo') === empresaSim)
        .map(l => (l.data_lancamento || '').slice(0, 7))
        .filter(Boolean)
    ).size
    if (mesesDistintos <= 0) return 180_000
    return (recEmpresa / mesesDistintos) * 12
  }, [lancamentos, empresaSim])

  const valorSimNum = useMemo(() => parseCurrencyBR(valorSimInput), [valorSimInput])

  // Se a Jota Tech ainda está como nao_constituida, simula usando Simples Nacional para o gestor comparar cenários
  const configParaSimulacao = useMemo<ConfigFiscalEmpresa>(() => {
    const base = configFiscal[empresaSim]
    if (base.regime === 'nao_constituida') {
      return { ...base, regime: 'simples_nacional' }
    }
    return base
  }, [configFiscal, empresaSim])

  const resultadoSim = useMemo(() => {
    return calcularTributosOperacao({
      valorOperacao: valorSimNum,
      config: configParaSimulacao,
      rbt12Auto,
      anoReferencia: anoSim,
      anexoOverride: anexoSim,
    })
  }, [valorSimNum, configParaSimulacao, rbt12Auto, anoSim, anexoSim])

  // Curva comparativa 2026 -> 2033 para o gráfico
  const curvaTransicaoData = useMemo(() => {
    return Object.keys(CURVA_RTC_ANUAL).map(anoStr => {
      const ano = Number(anoStr)
      const calcPorDentro = calcularTributosOperacao({
        valorOperacao: valorSimNum,
        config: { ...configParaSimulacao, opcaoRtcSimples: 'por_dentro_das' },
        rbt12Auto,
        anoReferencia: ano,
        anexoOverride: anexoSim,
      })
      const calcPorFora = calcularTributosOperacao({
        valorOperacao: valorSimNum,
        config: { ...configParaSimulacao, opcaoRtcSimples: 'por_fora_credito_b2b' },
        rbt12Auto,
        anoReferencia: ano,
        anexoOverride: anexoSim,
      })
      return {
        ano: anoStr,
        'Simples (Por Dentro DAS)': Number(calcPorDentro.totalTributosProvisionado.toFixed(2)),
        'Simples + CBS/IBS Por Fora': Number(calcPorFora.totalTributosProvisionado.toFixed(2)),
      }
    })
  }, [valorSimNum, configParaSimulacao, rbt12Auto, anexoSim])

  const nbsSelecionado = useMemo(() => {
    return MAPEAMENTO_NBS_DIVISOES.find(m => m.divisao === divisaoSim) || MAPEAMENTO_NBS_DIVISOES[0]
  }, [divisaoSim])

  async function handleConsultarApiFiscal() {
    setTestandoApiReceita(true)
    try {
      const res = await fetch('/api/fiscal/calcular', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          valorOperacao: valorSimNum,
          config: configParaSimulacao,
          rbt12Auto,
          anoReferencia: anoSim,
          anexoOverride: anexoSim,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Erro ao consultar motor fiscal')
      setStatusApiReceita(
        json.integracaoReceitaAtiva
          ? 'Conectado à API oficial da Receita Federal (RTC)'
          : 'Motor local LC 123 + LC 214 ativo (pronto para plugar RTC_SIMPLES_API_URL)'
      )
      toast.success('Cálculo fiscal validado pela API interna!')
    } catch (err: any) {
      toast.error(err.message || 'Falha ao consultar API fiscal')
    } finally {
      setTestandoApiReceita(false)
    }
  }

  function handleUploadXmlFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = ev => {
      const content = String(ev.target?.result || '')
      setXmlInput(content)
      toast.success(`XML "${file.name}" carregado! Clique em Gerar DANFSe.`)
    }
    reader.readAsText(file)
  }

  async function handleGerarDanfse() {
    if (!xmlInput.trim()) {
      toast.error('Envie um arquivo XML ou cole o conteúdo XML da NFS-e.')
      return
    }
    setGerandoDanfse(true)
    try {
      const res = await fetch('/api/fiscal/danfse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          xml: xmlInput,
          stc: situacaoNota,
          canhoto: exibirCanhoto,
        }),
      })

      const contentType = res.headers.get('content-type') || ''
      if (res.ok && contentType.includes('application/pdf')) {
        const blob = await res.blob()
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `DANFSe_${Date.now()}.pdf`
        a.click()
        URL.revokeObjectURL(url)
        toast.success('PDF oficial do DANFSe gerado pelo serviço da Receita!')
        return
      }

      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Erro ao interpretar XML da NFS-e.')

      setDadosDanfse(json.dados)
      toast.success('XML lido com sucesso! DANFSe pronto para visualização e impressão em PDF.')
    } catch (err: any) {
      toast.error(err.message || 'Erro ao processar XML da NFS-e.')
    } finally {
      setGerandoDanfse(false)
    }
  }

  function handleImprimirDanfse(d: DadosNfseXml) {
    const win = window.open('', '_blank', 'width=900,height=780')
    if (!win) {
      toast.error('Permita pop-ups no navegador para abrir o PDF de impressão do DANFSe.')
      return
    }
    const statusLabel = d.situacao === '2' ? 'CANCELADA' : d.situacao === '1' ? 'SUBSTITUÍDA' : 'VÁLIDA'
    win.document.write(`
      <!doctype html>
      <html lang="pt-BR">
      <head>
        <meta charset="utf-8" />
        <title>DANFSe Nº ${d.numero}</title>
        <style>
          body { font-family: Arial, sans-serif; color: #111; margin: 24px; font-size: 12px; }
          .box { border: 1px solid #333; padding: 12px; margin-bottom: 12px; border-radius: 4px; }
          .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #111; padding-bottom: 10px; margin-bottom: 14px; }
          .title { font-size: 16px; font-weight: bold; }
          .badge { padding: 4px 10px; border: 1px solid #111; font-weight: bold; font-size: 11px; }
          .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
          .label { font-size: 10px; color: #555; text-transform: uppercase; display: block; }
          .val { font-weight: bold; font-size: 13px; }
          .canhoto { border-bottom: 1px dashed #666; padding-bottom: 10px; margin-bottom: 16px; font-size: 11px; }
          @media print { button { display: none; } }
        </style>
      </head>
      <body>
        ${exibirCanhoto ? `<div class="canhoto"><strong>CANHOTO DE RECEBIMENTO — DANFSe Nº ${d.numero}</strong> | Prestador: ${d.prestadorNome} | Valor: ${formatCurrency(d.valorServicos)} | Data: ____/____/______ | Assinatura: ______________________</div>` : ''}
        <div class="header">
          <div>
            <div class="title">DANFSe — Documento Auxiliar da NFS-e</div>
            <div>Chave / Verificação: ${d.chaveAcesso}</div>
          </div>
          <div style="text-align:right">
            <div class="val">NFS-e Nº ${d.numero}</div>
            <span class="badge">${statusLabel}</span>
          </div>
        </div>
        <div class="box grid">
          <div>
            <span class="label">Prestador de Serviços</span>
            <div class="val">${d.prestadorNome}</div>
            <div>CNPJ/CPF: ${d.prestadorCnpj || '—'}</div>
            <div>Município: ${d.prestadorMunicipio || '—'}</div>
          </div>
          <div>
            <span class="label">Tomador de Serviços</span>
            <div class="val">${d.tomadorNome}</div>
            <div>CNPJ/CPF: ${d.tomadorDoc || '—'}</div>
            <div>E-mail: ${d.tomadorEmail || '—'}</div>
          </div>
        </div>
        <div class="box">
          <span class="label">Discriminação dos Serviços</span>
          <p style="margin-top:6px; white-space: pre-line;">${d.discriminacao}</p>
          <div style="margin-top:8px; font-size:11px; color:#444;">
            Cód. Serviço (LC 116): <strong>${d.codigoServico || '—'}</strong> | NBS: <strong>${d.codigoNbs || '—'}</strong> | Emissão: <strong>${d.dataEmissao}</strong>
          </div>
        </div>
        <div class="box grid">
          <div><span class="label">Valor dos Serviços</span><div class="val">${formatCurrency(d.valorServicos)}</div></div>
          <div><span class="label">Valor Líquido</span><div class="val">${formatCurrency(d.valorLiquido)}</div></div>
          <div><span class="label">ISS (${d.aliquotaIss}%)</span><div class="val">${formatCurrency(d.valorIss)}</div></div>
          <div><span class="label">Reforma Tributária (CBS / IBS)</span><div class="val">CBS ${formatCurrency(d.valorCbs)} • IBS ${formatCurrency(d.valorIbs)}</div></div>
        </div>
        <script>window.onload = function() { window.print(); }</script>
      </body>
      </html>
    `)
    win.document.close()
  }

  function atualizarConfigEmpresa(patch: Partial<ConfigFiscalEmpresa>) {
    const atualizado: ConfigFiscalGrupo = {
      ...configFiscal,
      [empresaConfigTab]: {
        ...configFiscal[empresaConfigTab],
        ...patch,
      },
    }
    onConfigFiscalChange(atualizado)
    saveConfigFiscalLocal(atualizado)
  }

  const cfgEditando = configFiscal[empresaConfigTab]

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header & Navegação das Sub-abas Fiscais */}
      <div className="bg-surface border border-border p-4 rounded-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-cyan-500/15 text-cyan-400 border border-cyan-500/30">
            <Landmark size={20} />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-display text-sm font-bold text-text-primary">
                Central Fiscal, Reforma Tributária (CBS/IBS) & NFS-e
              </h3>
              <span className="badge border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-[10px] font-bold">
                Jota Esportivo: Simples Nacional
              </span>
              <span className="badge border border-border bg-surface-elevated text-text-secondary text-[10px]">
                Jota Tech: Aguardando CNPJ
              </span>
            </div>
            <p className="text-xs text-text-secondary mt-0.5">
              Simulador LC 123 + LC 214/2025, leitor de XML / gerador de PDF DANFSe e configuração de emissão NFS-e
            </p>
          </div>
        </div>

        <div className="flex items-center p-1 bg-surface-elevated rounded-lg border border-border text-xs overflow-x-auto">
          <button
            type="button"
            onClick={() => setSubAba('simulador')}
            className={`py-1.5 px-3 rounded-md font-bold flex items-center gap-1.5 whitespace-nowrap transition-all ${
              subAba === 'simulador' ? 'bg-gold text-black shadow-gold-glow' : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            <Calculator size={14} />
            <span>Simulador DAS & CBS/IBS</span>
          </button>
          <button
            type="button"
            onClick={() => setSubAba('danfse')}
            className={`py-1.5 px-3 rounded-md font-bold flex items-center gap-1.5 whitespace-nowrap transition-all ${
              subAba === 'danfse' ? 'bg-gold text-black shadow-gold-glow' : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            <FileCode2 size={14} />
            <span>XML NFS-e & DANFSe PDF</span>
          </button>
          <button
            type="button"
            onClick={() => setSubAba('config')}
            className={`py-1.5 px-3 rounded-md font-bold flex items-center gap-1.5 whitespace-nowrap transition-all ${
              subAba === 'config' ? 'bg-gold text-black shadow-gold-glow' : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            <Settings2 size={14} />
            <span>Perfil Fiscal & Emissão</span>
          </button>
        </div>
      </div>

      {/* ═══ SUB-ABA 1: SIMULADOR SIMPLES NACIONAL + REFORMA TRIBUTÁRIA ═══ */}
      {subAba === 'simulador' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Formulário de Parâmetros */}
            <div className="card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="font-display text-sm font-bold text-text-primary">Parâmetros da Simulação</h4>
                <Sparkles size={15} className="text-gold" />
              </div>

              <div>
                <label className="label mb-1">Empresa</label>
                <select
                  value={empresaSim}
                  onChange={e => setEmpresaSim(e.target.value as EmpresaGrupo)}
                  className="input text-xs"
                >
                  <option value="jota_esportivo">⚽ Jota Esportivo (Simples Nacional)</option>
                  <option value="jota_tech">💻 Jota Tech (Simulação Futuro CNPJ)</option>
                  <option value="holding">🏢 Holding</option>
                </select>
              </div>

              <div>
                <label className="label mb-1">Divisão / Serviço (Código NBS)</label>
                <select
                  value={divisaoSim}
                  onChange={e => {
                    const div = e.target.value
                    setDivisaoSim(div)
                    const m = MAPEAMENTO_NBS_DIVISOES.find(x => x.divisao === div)
                    if (m) setAnexoSim(m.anexoSugerido)
                  }}
                  className="input text-xs"
                >
                  {MAPEAMENTO_NBS_DIVISOES.map(m => (
                    <option key={m.divisao} value={m.divisao}>
                      {m.divisao} (LC116 {m.itemLc116})
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-text-secondary mt-1">
                  NBS: <strong className="font-mono text-cyan-400">{nbsSelecionado.codigoNbs}</strong> •{' '}
                  {nbsSelecionado.sujeitoFatorR ? 'Sujeito ao Fator R (≥28% cai p/ Anexo III)' : 'Anexo III direto'}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label mb-1">Valor da Nota (R$)</label>
                  <input
                    type="text"
                    value={valorSimInput}
                    onChange={e => setValorSimInput(e.target.value)}
                    className="input font-display font-bold text-sm"
                  />
                </div>
                <div>
                  <label className="label mb-1">Ano RTC</label>
                  <select
                    value={anoSim}
                    onChange={e => setAnoSim(Number(e.target.value))}
                    className="input text-xs font-mono"
                  >
                    {[2026, 2027, 2028, 2029, 2030, 2031, 2032, 2033].map(y => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Atalho rápido de contratos ativos */}
              <div>
                <label className="label mb-1 text-[10px]">Ou testar com um contrato ativo:</label>
                <select
                  defaultValue=""
                  onChange={e => {
                    const cli = clientes.find(c => c.id === e.target.value)
                    if (cli?.valor_contrato) setValorSimInput(String(cli.valor_contrato))
                  }}
                  className="input text-xs bg-surface-elevated"
                >
                  <option value="">Selecionar cliente ativo...</option>
                  {clientes
                    .filter(c => c.status === 'ativo' && Number(c.valor_contrato) > 0)
                    .map(c => (
                      <option key={c.id} value={c.id}>
                        {c.nome} — {formatCurrency(Number(c.valor_contrato))}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="label mb-1">Anexo Simples Nacional</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setAnexoSim('anexo_iii')}
                    className={`py-2 px-2.5 rounded-lg border text-xs font-bold transition-all ${
                      anexoSim === 'anexo_iii'
                        ? 'border-emerald-500 bg-emerald-500/15 text-emerald-400'
                        : 'border-border bg-surface-elevated text-text-secondary'
                    }`}
                  >
                    Anexo III (6%+)
                  </button>
                  <button
                    type="button"
                    onClick={() => setAnexoSim('anexo_v')}
                    className={`py-2 px-2.5 rounded-lg border text-xs font-bold transition-all ${
                      anexoSim === 'anexo_v'
                        ? 'border-amber-500 bg-amber-500/15 text-amber-400'
                        : 'border-border bg-surface-elevated text-text-secondary'
                    }`}
                  >
                    Anexo V (15,5%+)
                  </button>
                </div>
              </div>

              <button
                type="button"
                disabled={testandoApiReceita}
                onClick={handleConsultarApiFiscal}
                className="btn-secondary w-full text-xs py-2 flex items-center justify-center gap-1.5"
              >
                <ShieldCheck size={14} className="text-gold" />
                <span>{testandoApiReceita ? 'Validando...' : 'Validar via API /api/fiscal/calcular'}</span>
              </button>

              {statusApiReceita && (
                <p className="text-[10px] text-cyan-400 bg-cyan-500/10 border border-cyan-500/20 rounded-lg p-2">
                  ✓ {statusApiReceita}
                </p>
              )}
            </div>

            {/* Resultado da Simulação + Gráfico 2026-2033 */}
            <div className="lg:col-span-2 space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="card p-4 border-border">
                  <span className="text-[10px] font-bold uppercase text-text-secondary">Alíquota Efetiva</span>
                  <p className="font-display text-xl font-bold text-gold mt-1">
                    {resultadoSim.aliquotaTotalEfetiva.toFixed(2)}%
                  </p>
                  <span className="text-[10px] text-text-secondary">
                    Faixa {resultadoSim.faixaSimples || 1} • RBT12 {formatCurrency(resultadoSim.rbt12Usado)}
                  </span>
                </div>

                <div className="card p-4 border-danger/30">
                  <span className="text-[10px] font-bold uppercase text-danger">Imposto Provisionado</span>
                  <p className="font-display text-xl font-bold text-danger mt-1 tabular-nums">
                    {formatCurrency(resultadoSim.totalTributosProvisionado)}
                  </p>
                  <span className="text-[10px] text-text-secondary">DAS estimado na operação</span>
                </div>

                <div className="card p-4 border-cyan-500/30">
                  <span className="text-[10px] font-bold uppercase text-cyan-400">CBS + IBS ({anoSim})</span>
                  <p className="font-display text-xl font-bold text-cyan-400 mt-1 tabular-nums">
                    {formatCurrency(resultadoSim.valorCbs + resultadoSim.valorIbs)}
                  </p>
                  <span className="text-[10px] text-text-secondary">
                    CBS {resultadoSim.aliquotaCbs}% • IBS {resultadoSim.aliquotaIbs}%
                  </span>
                </div>

                <div className="card p-4 border-success/30">
                  <span className="text-[10px] font-bold uppercase text-success">Líquido Pós-Imposto</span>
                  <p className="font-display text-xl font-bold text-success mt-1 tabular-nums">
                    {formatCurrency(resultadoSim.receitaLiquidaAposImpostos)}
                  </p>
                  <span className="text-[10px] text-text-secondary">Sobre {formatCurrency(valorSimNum)}</span>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-surface-elevated border border-border text-xs text-text-secondary">
                <strong className="text-gold">Fase {anoSim} — {resultadoSim.faseRtc}:</strong> {resultadoSim.notaRtc}
              </div>

              {/* Gráfico de Transição 2026 -> 2033 */}
              <div className="card p-5">
                <div className="mb-3">
                  <h4 className="font-display text-sm font-bold text-text-primary">
                    Simulação da Transição Tributária (2026 → 2033) para {formatCurrency(valorSimNum)}
                  </h4>
                  <p className="text-[11px] text-text-secondary">
                    Compara recolhimento no Simples Nacional (por dentro do DAS) vs. opção por fora para transferir crédito integral B2B
                  </p>
                </div>
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={curvaTransicaoData} margin={{ top: 5, right: 10, left: -15, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#242424" vertical={false} />
                      <XAxis dataKey="ano" stroke="#888" fontSize={11} tickLine={false} axisLine={false} />
                      <YAxis
                        stroke="#888"
                        fontSize={10}
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={v => `R$${v}`}
                      />
                      <Tooltip
                        formatter={(v: any) => formatCurrency(Number(v || 0))}
                        contentStyle={{ backgroundColor: '#141414', borderColor: '#2A2A2A', borderRadius: '10px', fontSize: '11px' }}
                      />
                      <Legend verticalAlign="top" align="right" wrapperStyle={{ fontSize: '11px', paddingBottom: '8px' }} />
                      <Bar dataKey="Simples (Por Dentro DAS)" fill="#10B981" radius={[4, 4, 0, 0]} maxBarSize={24} />
                      <Bar dataKey="Simples + CBS/IBS Por Fora" fill="#06B6D4" radius={[4, 4, 0, 0]} maxBarSize={24} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>

          {/* Tabela de Enquadramento NBS / LC 116 por Divisão de Receita */}
          <div className="card p-0 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-border bg-surface-elevated">
              <h4 className="font-display text-sm font-bold text-text-primary">
                Enquadramento Fiscal Sugerido por Divisão de Receita (LC 116 & NBS)
              </h4>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border bg-surface text-[10px] uppercase text-text-secondary">
                    <th className="text-left px-5 py-3">Divisão de Receita</th>
                    <th className="text-left px-4 py-3">Item LC 116</th>
                    <th className="text-left px-4 py-3">Código NBS</th>
                    <th className="text-left px-4 py-3">Anexo / Fator R</th>
                    <th className="text-left px-5 py-3">Descrição Fiscal Padrão</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {MAPEAMENTO_NBS_DIVISOES.map(m => (
                    <tr key={m.divisao} className="hover:bg-surface-elevated/40">
                      <td className="px-5 py-3 font-semibold text-text-primary">{m.divisao}</td>
                      <td className="px-4 py-3 font-mono text-gold">{m.itemLc116}</td>
                      <td className="px-4 py-3 font-mono text-cyan-400">{m.codigoNbs}</td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-surface-elevated border border-border">
                          {m.anexoSugerido === 'anexo_iii' ? 'Anexo III' : 'Anexo V (ou III c/ Fator R ≥28%)'}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-text-secondary">{m.descricaoFiscal}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ═══ SUB-ABA 2: LEITOR DE XML NFS-e & GERADOR DE DANFSe PDF ═══ */}
      {subAba === 'danfse' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="font-display text-sm font-bold text-text-primary">
                  Gerador de DANFSe em PDF a partir do XML
                </h4>
                <p className="text-xs text-text-secondary">
                  Compatível com o serviço oficial da Receita (`calculadora-rtc-gerador-danfse`) + leitor nativo imediato
                </p>
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="btn-secondary text-xs py-1.5 px-3 flex items-center gap-1.5"
              >
                <Upload size={13} />
                <span>Subir .XML</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xml,text/xml,application/xml"
                onChange={handleUploadXmlFile}
                className="hidden"
              />
            </div>

            <textarea
              rows={9}
              value={xmlInput}
              onChange={e => setXmlInput(e.target.value)}
              placeholder="Cole aqui o conteúdo do arquivo XML da NFS-e ou clique em 'Subir .XML' acima..."
              className="input font-mono text-[11px] resize-none"
            />

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label mb-1">Situação da Nota (`stc`)</label>
                <select
                  value={situacaoNota}
                  onChange={e => setSituacaoNota(e.target.value as any)}
                  className="input text-xs"
                >
                  <option value="0">0 — Válida</option>
                  <option value="1">1 — Substituída</option>
                  <option value="2">2 — Cancelada</option>
                </select>
              </div>
              <div className="flex items-end pb-2">
                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={exibirCanhoto}
                    onChange={e => setExibirCanhoto(e.target.checked)}
                    className="checkbox"
                  />
                  <span className="text-text-primary font-medium">Incluir canhoto no PDF</span>
                </label>
              </div>
            </div>

            <button
              type="button"
              disabled={gerandoDanfse}
              onClick={handleGerarDanfse}
              className="btn-primary w-full py-2.5 text-xs font-bold flex items-center justify-center gap-2 shadow-gold-glow"
            >
              <FileDown size={15} />
              <span>{gerandoDanfse ? 'Processando XML...' : 'Interpretar XML & Gerar DANFSe PDF'}</span>
            </button>
          </div>

          {/* Preview Estruturado do DANFSe */}
          <div className="card p-5 flex flex-col justify-between">
            {!dadosDanfse ? (
              <div className="h-full min-h-[300px] flex flex-col items-center justify-center text-center text-text-secondary space-y-2">
                <FileCode2 size={36} className="opacity-30 text-gold" />
                <p className="text-sm font-semibold text-text-primary">Nenhum XML carregado ainda</p>
                <p className="text-xs max-w-sm">
                  Envie o XML de qualquer NFS-e (Padrão Nacional ou ABRASF) para visualizar os dados fiscais e gerar o PDF do DANFSe.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-border pb-3">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-gold">DANFSe Extraído do XML</span>
                    <h4 className="font-display text-base font-bold text-text-primary">
                      NFS-e Nº {dadosDanfse.numero}
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleImprimirDanfse(dadosDanfse)}
                    className="btn-primary text-xs py-1.5 px-3 flex items-center gap-1.5"
                  >
                    <Printer size={14} />
                    <span>Imprimir / Salvar PDF</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-surface-elevated border border-border">
                    <span className="text-[10px] uppercase text-text-secondary block">Prestador</span>
                    <strong className="text-text-primary block mt-0.5">{dadosDanfse.prestadorNome}</strong>
                    <span className="font-mono text-[11px] text-text-secondary">{dadosDanfse.prestadorCnpj || '—'}</span>
                  </div>
                  <div className="p-3 rounded-lg bg-surface-elevated border border-border">
                    <span className="text-[10px] uppercase text-text-secondary block">Tomador (Cliente)</span>
                    <strong className="text-text-primary block mt-0.5">{dadosDanfse.tomadorNome}</strong>
                    <span className="font-mono text-[11px] text-text-secondary">{dadosDanfse.tomadorDoc || '—'}</span>
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-surface-elevated border border-border text-xs">
                  <span className="text-[10px] uppercase text-text-secondary block mb-1">Discriminação do Serviço</span>
                  <p className="text-text-primary whitespace-pre-line">{dadosDanfse.discriminacao}</p>
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="p-2.5 rounded-lg bg-surface-elevated border border-border">
                    <span className="text-[10px] text-text-secondary block">Valor Serviços</span>
                    <strong className="font-display text-sm text-success">{formatCurrency(dadosDanfse.valorServicos)}</strong>
                  </div>
                  <div className="p-2.5 rounded-lg bg-surface-elevated border border-border">
                    <span className="text-[10px] text-text-secondary block">ISS</span>
                    <strong className="font-display text-sm text-amber-400">{formatCurrency(dadosDanfse.valorIss)}</strong>
                  </div>
                  <div className="p-2.5 rounded-lg bg-surface-elevated border border-border">
                    <span className="text-[10px] text-text-secondary block">CBS + IBS</span>
                    <strong className="font-display text-sm text-cyan-400">
                      {formatCurrency(dadosDanfse.valorCbs + dadosDanfse.valorIbs)}
                    </strong>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ═══ SUB-ABA 3: PERFIL FISCAL DAS EMPRESAS & PRONTIDÃO EMISSÃO NFS-e (FASE 3) ═══ */}
      {subAba === 'config' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
              <h4 className="font-display text-sm font-bold text-text-primary">
                Configuração Tributária por Empresa do Grupo Jota
              </h4>
              <div className="flex items-center p-0.5 bg-surface-elevated rounded-lg border border-border text-xs">
                {(['jota_esportivo', 'jota_tech', 'holding'] as EmpresaGrupo[]).map(emp => (
                  <button
                    key={emp}
                    type="button"
                    onClick={() => setEmpresaConfigTab(emp)}
                    className={`py-1 px-2.5 rounded font-bold ${
                      empresaConfigTab === emp ? 'bg-gold text-black' : 'text-text-secondary hover:text-text-primary'
                    }`}
                  >
                    {emp === 'jota_esportivo' ? '⚽ Esportivo' : emp === 'jota_tech' ? '💻 Tech' : '🏢 Holding'}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="label mb-1">Razão Social</label>
                <input
                  type="text"
                  value={cfgEditando.razaoSocial}
                  onChange={e => atualizarConfigEmpresa({ razaoSocial: e.target.value })}
                  className="input text-xs"
                />
              </div>
              <div>
                <label className="label mb-1">CNPJ</label>
                <input
                  type="text"
                  placeholder="00.000.000/0001-00"
                  value={cfgEditando.cnpj}
                  onChange={e => atualizarConfigEmpresa({ cnpj: e.target.value })}
                  className="input text-xs font-mono"
                />
              </div>
              <div>
                <label className="label mb-1">Regime Tributário</label>
                <select
                  value={cfgEditando.regime}
                  onChange={e => atualizarConfigEmpresa({ regime: e.target.value as any })}
                  className="input text-xs"
                >
                  <option value="simples_nacional">Simples Nacional (LC 123)</option>
                  <option value="regime_regular">Regime Regular (Lucro Presumido / Real)</option>
                  <option value="nao_constituida">Empresa ainda não constituída (Sem CNPJ)</option>
                </select>
              </div>
              <div>
                <label className="label mb-1">Anexo Padrão (Simples Nacional)</label>
                <select
                  value={cfgEditando.anexoPadrao}
                  onChange={e => atualizarConfigEmpresa({ anexoPadrao: e.target.value as any })}
                  className="input text-xs"
                >
                  <option value="anexo_iii">Anexo III (Fator R ≥ 28% / Mídias)</option>
                  <option value="anexo_v">Anexo V (Serviços intelectuais s/ Fator R)</option>
                </select>
              </div>
              <div>
                <label className="label mb-1">RBT12 Manual (R$ — deixe 0 para automático)</label>
                <input
                  type="number"
                  min={0}
                  value={cfgEditando.rbt12Manual}
                  onChange={e => atualizarConfigEmpresa({ rbt12Manual: Number(e.target.value || 0) })}
                  className="input text-xs font-mono"
                />
              </div>
              <div>
                <label className="label mb-1">Folha + Pró-labore 12m (R$ — p/ Fator R)</label>
                <input
                  type="number"
                  min={0}
                  value={cfgEditando.folha12mManual}
                  onChange={e => atualizarConfigEmpresa({ folha12mManual: Number(e.target.value || 0) })}
                  className="input text-xs font-mono"
                />
              </div>
              <div>
                <label className="label mb-1">Opção Reforma Tributária (Simples)</label>
                <select
                  value={cfgEditando.opcaoRtcSimples}
                  onChange={e => atualizarConfigEmpresa({ opcaoRtcSimples: e.target.value as any })}
                  className="input text-xs"
                >
                  <option value="por_dentro_das">CBS/IBS por dentro do DAS (Padrão)</option>
                  <option value="por_fora_credito_b2b">CBS/IBS por fora (Transferir crédito B2B)</option>
                </select>
              </div>
              <div>
                <label className="label mb-1">Provedor de Emissão NFS-e (Fase 3)</label>
                <select
                  value={cfgEditando.provedorNfse}
                  onChange={e => atualizarConfigEmpresa({ provedorNfse: e.target.value as any })}
                  className="input text-xs"
                >
                  <option value="nuvem_fiscal">Nuvem Fiscal (API + Certificado A1)</option>
                  <option value="focus_nfe">Focus NFe (API + Certificado A1)</option>
                  <option value="padrao_nacional">Padrão Nacional NFS-e Direto</option>
                  <option value="nenhum">Apenas Controle Gerencial</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => toast.success('Perfil fiscal salvo e aplicado na DRE!')}
                className="btn-primary text-xs py-2 px-4 flex items-center gap-1.5"
              >
                <CheckCircle2 size={14} />
                <span>Salvar & Recalcular DRE</span>
              </button>
            </div>
          </div>

          {/* Checklist de Integração Fase 2 (Docker Receita) + Fase 3 (Emissão NFS-e com A1) */}
          <div className="card p-5 space-y-4 border-gold/30">
            <div className="flex items-center gap-2">
              <AlertTriangle size={16} className="text-gold" />
              <h4 className="font-display text-sm font-bold text-text-primary">
                Prontidão de Integrações Externas
              </h4>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-lg bg-surface-elevated border border-border">
                <p className="font-bold text-text-primary">1. Calculadoras Oficiais Receita (Docker)</p>
                <p className="text-[11px] text-text-secondary mt-1">
                  Defina <code className="text-cyan-400">RTC_SIMPLES_API_URL</code> e/ou{' '}
                  <code className="text-cyan-400">RTC_REGULAR_API_URL</code> na Vercel para a rota{' '}
                  <code>/api/fiscal/calcular</code> consultar os containers Java 25 oficiais.
                </p>
              </div>

              <div className="p-3 rounded-lg bg-surface-elevated border border-border">
                <p className="font-bold text-text-primary">2. Gerador DANFSe Oficial (Go)</p>
                <p className="text-[11px] text-text-secondary mt-1">
                  Defina <code className="text-cyan-400">DANFSE_SERVICE_URL</code> para gerar o PDF oficial direto do container Go; sem ela, o leitor/impressão nativa já funciona automaticamente.
                </p>
              </div>

              <div className="p-3 rounded-lg bg-gold-muted border border-gold/30">
                <p className="font-bold text-gold">3. Emissão Real de NFS-e (Fase 3)</p>
                <p className="text-[11px] text-text-secondary mt-1">
                  Quando tiver o <strong>Certificado Digital A1 (.pfx)</strong> da Jota Esportivo e a conta na{' '}
                  <strong>Nuvem Fiscal</strong> ou <strong>Focus NFe</strong>, ativamos o botão{' '}
                  <em>&quot;Emitir NFS-e&quot;</em> em 1 clique direto em cada cobrança!
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
