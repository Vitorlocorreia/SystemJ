import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { isMolaProfile, isFilmmakerProfile, isBlockedUser } from '@/lib/utils'
import {
  calcularTributosOperacao,
  DEFAULT_CONFIG_FISCAL_GRUPO,
  type ConfigFiscalEmpresa,
  type AnexoSimples,
} from '@/lib/fiscal-utils'

export async function POST(request: Request) {
  try {
    const supabase = (await createClient()) as any
    const { data: { user } } = await supabase.auth.getUser()
    if (!user || isBlockedUser(user)) {
      return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 })
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('id, role, nome, cargo')
      .eq('user_id', user.id)
      .single()

    if (!profile || isMolaProfile(profile) || isFilmmakerProfile(profile) || profile.role === 'design_grafico') {
      return NextResponse.json({ error: 'Acesso restrito à gestão financeira.' }, { status: 403 })
    }

    const body = await request.json()
    const valorOperacao = Number(body.valorOperacao || 0)
    const anoReferencia = Number(body.anoReferencia || new Date().getFullYear())
    const rbt12Auto = Number(body.rbt12Auto || 0)
    const folha12mAuto = Number(body.folha12mAuto || 0)
    const anexoOverride = body.anexoOverride as AnexoSimples | undefined
    const config: ConfigFiscalEmpresa = {
      ...DEFAULT_CONFIG_FISCAL_GRUPO.jota_esportivo,
      ...(body.config || {}),
    }

    // Cálculo base local (sempre disponível)
    const resultadoLocal = calcularTributosOperacao({
      valorOperacao,
      config,
      rbt12Auto,
      folha12mAuto,
      anoReferencia,
      anexoOverride,
    })

    // Se a API oficial da Receita Federal estiver configurada via variável de ambiente, consulta em tempo real
    const rtcSimplesUrl = process.env.RTC_SIMPLES_API_URL
    const rtcRegularUrl = process.env.RTC_REGULAR_API_URL

    if (config.regime === 'simples_nacional' && rtcSimplesUrl && body.payloadReceita) {
      try {
        const res = await fetch(`${rtcSimplesUrl.replace(/\/$/, '')}/api/calculadora/observabilidade/simples-nacional`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body.payloadReceita),
          signal: AbortSignal.timeout(8000),
        })
        if (res.ok) {
          const dadosReceita = await res.json()
          return NextResponse.json({
            ok: true,
            integracaoReceitaAtiva: true,
            resultado: { ...resultadoLocal, origemCalculo: 'api_receita_federal' },
            respostaOficialReceita: dadosReceita,
          })
        }
      } catch (err) {
        console.warn('Fallback para motor local LC 214/2025 (RTC Simples indisponível):', err)
      }
    }

    if (config.regime === 'regime_regular' && rtcRegularUrl && body.payloadReceita) {
      try {
        const res = await fetch(`${rtcRegularUrl.replace(/\/$/, '')}/api/calculadora/observabilidade/regime-geral`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body.payloadReceita),
          signal: AbortSignal.timeout(8000),
        })
        if (res.ok) {
          const dadosReceita = await res.json()
          return NextResponse.json({
            ok: true,
            integracaoReceitaAtiva: true,
            resultado: { ...resultadoLocal, origemCalculo: 'api_receita_federal' },
            respostaOficialReceita: dadosReceita,
          })
        }
      } catch (err) {
        console.warn('Fallback para motor local LC 214/2025 (RTC Regular indisponível):', err)
      }
    }

    return NextResponse.json({
      ok: true,
      integracaoReceitaAtiva: Boolean(
        (config.regime === 'simples_nacional' && rtcSimplesUrl) ||
          (config.regime === 'regime_regular' && rtcRegularUrl)
      ),
      resultado: resultadoLocal,
    })
  } catch (err: any) {
    console.error('Erro em /api/fiscal/calcular:', err)
    return NextResponse.json({ error: err?.message || 'Erro interno no cálculo fiscal.' }, { status: 500 })
  }
}
