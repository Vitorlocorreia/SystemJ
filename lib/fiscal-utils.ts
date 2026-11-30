import type { EmpresaGrupo } from '@/types'

export type RegimeTributarioEmpresa =
  | 'simples_nacional'
  | 'regime_regular'
  | 'nao_constituida'

export type AnexoSimples = 'anexo_iii' | 'anexo_v'

export type OpcaoRtcSimples = 'por_dentro_das' | 'por_fora_credito_b2b'

export interface ConfigFiscalEmpresa {
  empresa: EmpresaGrupo
  razaoSocial: string
  cnpj: string
  inscricaoMunicipal: string
  municipioNome: string
  municipioIbge: string
  uf: string
  regime: RegimeTributarioEmpresa
  anexoPadrao: AnexoSimples
  /** Se 0, o sistema estima automaticamente usando a receita anualizada do caixa */
  rbt12Manual: number
  /** Folha de pagamento + pró-labore últimos 12 meses para cálculo automático do Fator R */
  folha12mManual: number
  opcaoRtcSimples: OpcaoRtcSimples
  aliquotaIssMunicipal: number // ex: 5 (%) para Recife/SP/etc quando fora do DAS
  provedorNfse: 'nuvem_fiscal' | 'focus_nfe' | 'padrao_nacional' | 'nenhum'
}

export interface ConfigFiscalGrupo {
  jota_esportivo: ConfigFiscalEmpresa
  jota_tech: ConfigFiscalEmpresa
  holding: ConfigFiscalEmpresa
}

export const DEFAULT_CONFIG_FISCAL_GRUPO: ConfigFiscalGrupo = {
  jota_esportivo: {
    empresa: 'jota_esportivo',
    razaoSocial: 'Jota Esportivo Ltda',
    cnpj: '',
    inscricaoMunicipal: '',
    municipioNome: 'Recife',
    municipioIbge: '2611606',
    uf: 'PE',
    regime: 'simples_nacional',
    anexoPadrao: 'anexo_iii',
    rbt12Manual: 0,
    folha12mManual: 0,
    opcaoRtcSimples: 'por_dentro_das',
    aliquotaIssMunicipal: 5,
    provedorNfse: 'nuvem_fiscal',
  },
  jota_tech: {
    empresa: 'jota_tech',
    razaoSocial: 'Jota Tech (CNPJ em abertura)',
    cnpj: '',
    inscricaoMunicipal: '',
    municipioNome: 'Recife',
    municipioIbge: '2611606',
    uf: 'PE',
    regime: 'nao_constituida',
    anexoPadrao: 'anexo_iii',
    rbt12Manual: 0,
    folha12mManual: 0,
    opcaoRtcSimples: 'por_dentro_das',
    aliquotaIssMunicipal: 5,
    provedorNfse: 'nenhum',
  },
  holding: {
    empresa: 'holding',
    razaoSocial: 'Grupo Jota Holding',
    cnpj: '',
    inscricaoMunicipal: '',
    municipioNome: 'Recife',
    municipioIbge: '2611606',
    uf: 'PE',
    regime: 'simples_nacional',
    anexoPadrao: 'anexo_iii',
    rbt12Manual: 0,
    folha12mManual: 0,
    opcaoRtcSimples: 'por_dentro_das',
    aliquotaIssMunicipal: 5,
    provedorNfse: 'nenhum',
  },
}

export const CONFIG_FISCAL_STORAGE_KEY = 'systemj_config_fiscal_v1'
export const NFSE_HISTORY_STORAGE_KEY = 'systemj_nfse_xml_history_v1'

export interface MapeamentoServicoNBS {
  divisao: string
  itemLc116: string
  codigoNbs: string
  descricaoFiscal: string
  anexoSugerido: AnexoSimples
  sujeitoFatorR: boolean
}

export const MAPEAMENTO_NBS_DIVISOES: MapeamentoServicoNBS[] = [
  {
    divisao: 'Gestão de Tráfego',
    itemLc116: '17.06',
    codigoNbs: '1.1401.11.00',
    descricaoFiscal: 'Planejamento, gestão e otimização de campanhas de tráfego pago e mídia digital',
    anexoSugerido: 'anexo_v',
    sujeitoFatorR: true,
  },
  {
    divisao: 'Gestão de Redes Sociais',
    itemLc116: '17.06',
    codigoNbs: '1.1401.19.00',
    descricaoFiscal: 'Gestão estratégica de redes sociais, posicionamento e comunicação digital',
    anexoSugerido: 'anexo_v',
    sujeitoFatorR: true,
  },
  {
    divisao: 'Gestão de Mídias',
    itemLc116: '13.03',
    codigoNbs: '1.2501.21.00',
    descricaoFiscal: 'Produção audiovisual, captação, edição e gestão de mídias esportivas',
    anexoSugerido: 'anexo_iii',
    sujeitoFatorR: false,
  },
  {
    divisao: 'Gestão de Atletas',
    itemLc116: '17.01',
    codigoNbs: '1.1402.11.00',
    descricaoFiscal: 'Assessoria, gestão de imagem, carreira e marketing esportivo para atletas',
    anexoSugerido: 'anexo_v',
    sujeitoFatorR: true,
  },
  {
    divisao: 'Projetos & Sistemas (Tech)',
    itemLc116: '01.01',
    codigoNbs: '1.1502.10.00',
    descricaoFiscal: 'Análise, desenvolvimento e licenciamento de sistemas e software sob encomenda',
    anexoSugerido: 'anexo_v',
    sujeitoFatorR: true,
  },
]

// ─── TABELAS OFICIAIS SIMPLES NACIONAL (LC 123/2006) ────────────────────────
interface FaixaSimples {
  faixa: number
  limite: number
  aliquotaNominal: number // em %
  parcelaDeduzir: number // em R$
}

const FAIXAS_ANEXO_III: FaixaSimples[] = [
  { faixa: 1, limite: 180_000, aliquotaNominal: 6.0, parcelaDeduzir: 0 },
  { faixa: 2, limite: 360_000, aliquotaNominal: 11.2, parcelaDeduzir: 9_360 },
  { faixa: 3, limite: 720_000, aliquotaNominal: 13.5, parcelaDeduzir: 17_640 },
  { faixa: 4, limite: 1_800_000, aliquotaNominal: 16.0, parcelaDeduzir: 35_640 },
  { faixa: 5, limite: 3_600_000, aliquotaNominal: 21.0, parcelaDeduzir: 125_640 },
  { faixa: 6, limite: 4_800_000, aliquotaNominal: 33.0, parcelaDeduzir: 648_000 },
]

const FAIXAS_ANEXO_V: FaixaSimples[] = [
  { faixa: 1, limite: 180_000, aliquotaNominal: 15.5, parcelaDeduzir: 0 },
  { faixa: 2, limite: 360_000, aliquotaNominal: 18.0, parcelaDeduzir: 4_500 },
  { faixa: 3, limite: 720_000, aliquotaNominal: 19.5, parcelaDeduzir: 9_900 },
  { faixa: 4, limite: 1_800_000, aliquotaNominal: 20.5, parcelaDeduzir: 17_100 },
  { faixa: 5, limite: 3_600_000, aliquotaNominal: 23.0, parcelaDeduzir: 62_100 },
  { faixa: 6, limite: 4_800_000, aliquotaNominal: 30.5, parcelaDeduzir: 540_000 },
]

// ─── CURVA OFICIAL DE TRANSIÇÃO REFORMA TRIBUTÁRIA (LC 214/2025) ────────────
export const CURVA_RTC_ANUAL: Record<
  number,
  { cbsAliquota: number; ibsAliquota: number; fase: string; nota: string }
> = {
  2026: {
    cbsAliquota: 0.9,
    ibsAliquota: 0.1,
    fase: 'Ano-Teste (Compensável)',
    nota: 'Alíquotas teste de 0,9% CBS + 0,1% IBS (LC 214/2025). Compensáveis com PIS/COFINS ou dispensadas de recolhimento mediante cumprimento das obrigações acessórias.',
  },
  2027: {
    cbsAliquota: 8.8,
    ibsAliquota: 0.1,
    fase: 'Entrada da CBS (Extinção PIS/COFINS)',
    nota: 'CBS passa a vigorar com alíquota cheia de referência (~8,8%) substituindo PIS/COFINS; IBS segue em alíquota teste de 0,1%.',
  },
  2028: {
    cbsAliquota: 8.8,
    ibsAliquota: 0.1,
    fase: 'Consolidação CBS',
    nota: 'Segundo ano de CBS cheia com IBS em 0,1% antes do escalonamento estadual/municipal.',
  },
  2029: {
    cbsAliquota: 8.8,
    ibsAliquota: 1.77,
    fase: 'Transição IBS (10%)',
    nota: 'IBS sobe para 10% da alíquota de referência (~1,77%) com redução proporcional de 10% no ISS/ICMS.',
  },
  2030: {
    cbsAliquota: 8.8,
    ibsAliquota: 3.54,
    fase: 'Transição IBS (20%)',
    nota: 'IBS em 20% da referência (~3,54%) e redução de 20% no ISS/ICMS.',
  },
  2031: {
    cbsAliquota: 8.8,
    ibsAliquota: 5.31,
    fase: 'Transição IBS (30%)',
    nota: 'IBS em 30% da referência (~5,31%) e redução de 30% no ISS/ICMS.',
  },
  2032: {
    cbsAliquota: 8.8,
    ibsAliquota: 7.08,
    fase: 'Transição IBS (40%)',
    nota: 'IBS em 40% da referência (~7,08%) e redução de 40% no ISS/ICMS.',
  },
  2033: {
    cbsAliquota: 8.8,
    ibsAliquota: 17.7,
    fase: 'Vigência Plena IVA Dual (100%)',
    nota: 'Extinção definitiva do ISS e ICMS; CBS (~8,8%) + IBS (~17,7%) em vigor pleno.',
  },
}

export interface ResultadoCalculoFiscal {
  regime: RegimeTributarioEmpresa
  anoReferencia: number
  valorOperacao: number
  rbt12Usado: number
  anexoAplicado: AnexoSimples | null
  faixaSimples: number | null
  fatorRPerc: number | null
  aliquotaEfetivaDas: number // %
  valorDasEstimado: number // R$
  aliquotaCbs: number // %
  aliquotaIbs: number // %
  valorCbs: number // R$
  valorIbs: number // R$
  totalTributosProvisionado: number // R$ efetivo para DRE
  aliquotaTotalEfetiva: number // %
  receitaLiquidaAposImpostos: number // R$
  faseRtc: string
  notaRtc: string
  origemCalculo: 'motor_local_lc214' | 'api_receita_federal'
}

export function calcularTributosOperacao(params: {
  valorOperacao: number
  config: ConfigFiscalEmpresa
  rbt12Auto?: number
  folha12mAuto?: number
  anoReferencia?: number
  anexoOverride?: AnexoSimples
}): ResultadoCalculoFiscal {
  const { valorOperacao, config, rbt12Auto = 0, folha12mAuto = 0, anexoOverride } = params
  const ano = Math.min(2033, Math.max(2026, params.anoReferencia || new Date().getFullYear()))
  const rtcInfo = CURVA_RTC_ANUAL[ano] || CURVA_RTC_ANUAL[2026]

  if (config.regime === 'nao_constituida' || valorOperacao <= 0) {
    return {
      regime: config.regime,
      anoReferencia: ano,
      valorOperacao,
      rbt12Usado: 0,
      anexoAplicado: null,
      faixaSimples: null,
      fatorRPerc: null,
      aliquotaEfetivaDas: 0,
      valorDasEstimado: 0,
      aliquotaCbs: 0,
      aliquotaIbs: 0,
      valorCbs: 0,
      valorIbs: 0,
      totalTributosProvisionado: 0,
      aliquotaTotalEfetiva: 0,
      receitaLiquidaAposImpostos: valorOperacao,
      faseRtc: rtcInfo.fase,
      notaRtc: config.regime === 'nao_constituida' ? 'Empresa ainda sem CNPJ constituído.' : rtcInfo.nota,
      origemCalculo: 'motor_local_lc214',
    }
  }

  if (config.regime === 'simples_nacional') {
    const rbt12 = Math.max(1, config.rbt12Manual > 0 ? config.rbt12Manual : rbt12Auto || 180_000)
    const folha12m = config.folha12mManual > 0 ? config.folha12mManual : folha12mAuto
    const fatorRPerc = rbt12 > 0 && folha12m > 0 ? (folha12m / rbt12) * 100 : null

    // Se há Fator R >= 28%, o contribuinte do Anexo V migra automaticamente para o Anexo III!
    let anexoAplicado: AnexoSimples = anexoOverride || config.anexoPadrao
    if (fatorRPerc !== null && fatorRPerc >= 28) {
      anexoAplicado = 'anexo_iii'
    }

    const tabela = anexoAplicado === 'anexo_iii' ? FAIXAS_ANEXO_III : FAIXAS_ANEXO_V
    const faixaObj = tabela.find(f => rbt12 <= f.limite) || tabela[tabela.length - 1]
    const aliquotaEfetivaDas =
      rbt12 <= 180_000
        ? faixaObj.aliquotaNominal
        : Math.max(0, ((rbt12 * (faixaObj.aliquotaNominal / 100) - faixaObj.parcelaDeduzir) / rbt12) * 100)

    const valorDasEstimado = valorOperacao * (aliquotaEfetivaDas / 100)

    // No Simples Nacional:
    // - 'por_dentro_das': CBS/IBS já embutidos na guia DAS (em 2026 teste = 0,9% + 0,1% apenas informativo/compensável)
    // - 'por_fora_credito_b2b': recolhe CBS/IBS no regime regular separado (transferindo crédito integral ao cliente PJ) + DAS reduzido (~65% do DAS sem PIS/COFINS/ISS)
    const valorCbs = valorOperacao * (rtcInfo.cbsAliquota / 100)
    const valorIbs = valorOperacao * (rtcInfo.ibsAliquota / 100)

    let totalTributosProvisionado = valorDasEstimado
    if (config.opcaoRtcSimples === 'por_fora_credito_b2b' && ano >= 2027) {
      // Estima DAS residual (IRPJ/CSLL/CPP ~ 62% do DAS) + CBS/IBS por fora
      totalTributosProvisionado = valorDasEstimado * 0.62 + valorCbs + valorIbs
    }

    const aliquotaTotalEfetiva = valorOperacao > 0 ? (totalTributosProvisionado / valorOperacao) * 100 : 0

    return {
      regime: 'simples_nacional',
      anoReferencia: ano,
      valorOperacao,
      rbt12Usado: rbt12,
      anexoAplicado,
      faixaSimples: faixaObj.faixa,
      fatorRPerc,
      aliquotaEfetivaDas,
      valorDasEstimado,
      aliquotaCbs: rtcInfo.cbsAliquota,
      aliquotaIbs: rtcInfo.ibsAliquota,
      valorCbs,
      valorIbs,
      totalTributosProvisionado,
      aliquotaTotalEfetiva,
      receitaLiquidaAposImpostos: valorOperacao - totalTributosProvisionado,
      faseRtc: rtcInfo.fase,
      notaRtc: rtcInfo.nota,
      origemCalculo: 'motor_local_lc214',
    }
  }

  // Regime Regular (Lucro Presumido base de serviços: PIS 0,65% + COFINS 3,0% + ISS + IRPJ/CSLL ~ 7,68%)
  const issAliq = config.aliquotaIssMunicipal || 5
  const pisCofins = ano >= 2027 ? 0 : 3.65
  const irpjCsllPresumido = 7.68
  const cbsEfetiva = ano === 2026 ? 0 : rtcInfo.cbsAliquota // em 2026 é compensável
  const ibsEfetiva = ano <= 2028 ? 0 : rtcInfo.ibsAliquota
  const issReducao = ano >= 2033 ? 0 : ano >= 2029 ? issAliq * (1 - (ano - 2028) * 0.1) : issAliq

  const aliquotaTotalEfetiva = pisCofins + irpjCsllPresumido + issReducao + cbsEfetiva + ibsEfetiva
  const valorCbs = valorOperacao * (rtcInfo.cbsAliquota / 100)
  const valorIbs = valorOperacao * (rtcInfo.ibsAliquota / 100)
  const totalTributosProvisionado = valorOperacao * (aliquotaTotalEfetiva / 100)

  return {
    regime: 'regime_regular',
    anoReferencia: ano,
    valorOperacao,
    rbt12Usado: config.rbt12Manual || rbt12Auto,
    anexoAplicado: null,
    faixaSimples: null,
    fatorRPerc: null,
    aliquotaEfetivaDas: 0,
    valorDasEstimado: 0,
    aliquotaCbs: rtcInfo.cbsAliquota,
    aliquotaIbs: rtcInfo.ibsAliquota,
    valorCbs,
    valorIbs,
    totalTributosProvisionado,
    aliquotaTotalEfetiva,
    receitaLiquidaAposImpostos: valorOperacao - totalTributosProvisionado,
    faseRtc: rtcInfo.fase,
    notaRtc: rtcInfo.nota,
    origemCalculo: 'motor_local_lc214',
  }
}

// ─── PARSER DE XML DE NFS-e (PADRÃO NACIONAL ADN & ABRASF) ──────────────────
export interface DadosNfseXml {
  numero: string
  chaveAcesso: string
  dataEmissao: string
  competencia: string
  prestadorNome: string
  prestadorCnpj: string
  prestadorMunicipio: string
  tomadorNome: string
  tomadorDoc: string
  tomadorEmail: string
  discriminacao: string
  codigoServico: string
  codigoNbs: string
  valorServicos: number
  valorLiquido: number
  valorIss: number
  aliquotaIss: number
  valorCbs: number
  valorIbs: number
  situacao: '0' | '1' | '2' // 0 = Válida, 1 = Substituída, 2 = Cancelada
}

function getXmlTag(xml: string, tagNames: string[]): string {
  for (const tag of tagNames) {
    const regex = new RegExp(`<(?:[a-zA-Z0-9_]+:)?${tag}[^>]*>([\\s\\S]*?)<\\/(?:[a-zA-Z0-9_]+:)?${tag}>`, 'i')
    const match = xml.match(regex)
    if (match && match[1]) {
      return match[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim()
    }
  }
  return ''
}

function getXmlSection(xml: string, sectionNames: string[]): string {
  for (const sec of sectionNames) {
    const regex = new RegExp(`<(?:[a-zA-Z0-9_]+:)?${sec}[^>]*>([\\s\\S]*?)<\\/(?:[a-zA-Z0-9_]+:)?${sec}>`, 'i')
    const match = xml.match(regex)
    if (match && match[1]) return match[1]
  }
  return ''
}

export function parseNfseXml(xmlContent: string): DadosNfseXml {
  const prestadorSec = getXmlSection(xmlContent, ['emit', 'Prestador', 'PrestadorServico']) || xmlContent
  const tomadorSec = getXmlSection(xmlContent, ['toma', 'Tomador', 'TomadorServico']) || ''
  const servicoSec = getXmlSection(xmlContent, ['serv', 'Servico']) || xmlContent
  const valoresSec = getXmlSection(xmlContent, ['valores', 'Valores', 'ValoresNfse']) || xmlContent

  const numero = getXmlTag(xmlContent, ['nNFSe', 'Numero', 'nDFSe']) || 'S/N'
  const idAttrMatch = xmlContent.match(/infNFSe[^>]*Id="([^"]+)"/i)
  const chaveAcesso =
    (idAttrMatch?.[1] ? idAttrMatch[1].replace(/^NFS/i, '') : '') ||
    getXmlTag(xmlContent, ['CodigoVerificacao', 'chNFSe']) ||
    'Não informada'

  const dataEmissao = getXmlTag(xmlContent, ['dhProc', 'dhEmi', 'DataEmissao']).slice(0, 10) || new Date().toISOString().slice(0, 10)
  const competencia = getXmlTag(xmlContent, ['dCompet', 'Competencia']).slice(0, 10) || dataEmissao

  const prestadorNome = getXmlTag(prestadorSec, ['xNome', 'RazaoSocial', 'NomeFantasia']) || 'Prestador não identificado'
  const prestadorCnpj = getXmlTag(prestadorSec, ['CNPJ', 'Cnpj', 'CPF', 'Cpf']) || ''
  const prestadorMunicipio = getXmlTag(xmlContent, ['xLocEmi', 'xLocPrestacao', 'CodigoMunicipio']) || ''

  const tomadorNome = getXmlTag(tomadorSec, ['xNome', 'RazaoSocial']) || 'Tomador não identificado'
  const tomadorDoc = getXmlTag(tomadorSec, ['CNPJ', 'Cnpj', 'CPF', 'Cpf']) || ''
  const tomadorEmail = getXmlTag(tomadorSec, ['email', 'Email']) || ''

  const discriminacao = getXmlTag(servicoSec, ['xDescServ', 'Discriminacao']) || 'Prestação de serviços'
  const codigoServico = getXmlTag(servicoSec, ['cTribNac', 'ItemListaServico', 'CodigoTributacaoMunicipio']) || ''
  const codigoNbs = getXmlTag(servicoSec, ['cNBS', 'CodigoNbs']) || ''

  const parseNum = (s: string) => {
    const n = parseFloat((s || '0').replace(',', '.'))
    return isNaN(n) ? 0 : n
  }

  const valorServicos = parseNum(getXmlTag(valoresSec, ['vServ', 'ValorServicos', 'vBC']))
  const valorLiquido = parseNum(getXmlTag(valoresSec, ['vLiq', 'ValorLiquidoNfse'])) || valorServicos
  const valorIss = parseNum(getXmlTag(valoresSec, ['vISSQN', 'ValorIss', 'vISS']))
  const aliquotaIss = parseNum(getXmlTag(valoresSec, ['pAliqAplic', 'Aliquota']))
  const valorCbs = parseNum(getXmlTag(xmlContent, ['vCBS']))
  const valorIbs = parseNum(getXmlTag(xmlContent, ['vIBS', 'vIBSUF', 'vIBSMun']))

  return {
    numero,
    chaveAcesso,
    dataEmissao,
    competencia,
    prestadorNome,
    prestadorCnpj,
    prestadorMunicipio,
    tomadorNome,
    tomadorDoc,
    tomadorEmail,
    discriminacao,
    codigoServico,
    codigoNbs,
    valorServicos,
    valorLiquido,
    valorIss,
    aliquotaIss,
    valorCbs,
    valorIbs,
    situacao: '0',
  }
}

export function loadConfigFiscalLocal(): ConfigFiscalGrupo {
  if (typeof window === 'undefined') return DEFAULT_CONFIG_FISCAL_GRUPO
  try {
    const raw = window.localStorage.getItem(CONFIG_FISCAL_STORAGE_KEY)
    if (!raw) return DEFAULT_CONFIG_FISCAL_GRUPO
    const parsed = JSON.parse(raw)
    return {
      jota_esportivo: { ...DEFAULT_CONFIG_FISCAL_GRUPO.jota_esportivo, ...(parsed.jota_esportivo || {}) },
      jota_tech: { ...DEFAULT_CONFIG_FISCAL_GRUPO.jota_tech, ...(parsed.jota_tech || {}) },
      holding: { ...DEFAULT_CONFIG_FISCAL_GRUPO.holding, ...(parsed.holding || {}) },
    }
  } catch {
    return DEFAULT_CONFIG_FISCAL_GRUPO
  }
}

export function saveConfigFiscalLocal(config: ConfigFiscalGrupo) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(CONFIG_FISCAL_STORAGE_KEY, JSON.stringify(config))
  } catch {
    // ignore storage quota errors
  }
}
