import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { isMolaProfile, isFilmmakerProfile, isBlockedUser } from '@/lib/utils'
import { parseNfseXml } from '@/lib/fiscal-utils'

const MAX_XML_BYTES = 5 * 1024 * 1024 // 5 MiB (limite oficial do calculadora-rtc-gerador-danfse)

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
    const xml: string = typeof body.xml === 'string' ? body.xml.trim() : ''
    const stc: '0' | '1' | '2' = ['0', '1', '2'].includes(body.stc) ? body.stc : '0'
    const canhoto = body.canhoto !== false

    if (!xml || !xml.includes('<')) {
      return NextResponse.json({ error: 'XML da NFS-e inválido ou vazio.' }, { status: 400 })
    }

    if (Buffer.byteLength(xml, 'utf-8') > MAX_XML_BYTES) {
      return NextResponse.json({ error: 'O arquivo XML excede o limite oficial de 5 MB.' }, { status: 400 })
    }

    // Se o serviço oficial Go (ReceitaFederal/calculadora-rtc-gerador-danfse) estiver configurado, gera o PDF oficial!
    const danfseServiceUrl = process.env.DANFSE_SERVICE_URL
    if (danfseServiceUrl) {
      try {
        const target = `${danfseServiceUrl.replace(/\/$/, '')}/api/danfse?stc=${stc}&canhoto=${canhoto}`
        const res = await fetch(target, {
          method: 'POST',
          headers: { 'Content-Type': 'application/xml' },
          body: xml,
          signal: AbortSignal.timeout(15000),
        })

        if (res.ok) {
          const pdfBuffer = await res.arrayBuffer()
          return new NextResponse(pdfBuffer, {
            status: 200,
            headers: {
              'Content-Type': 'application/pdf',
              'Content-Disposition': `attachment; filename="DANFSe_${Date.now()}.pdf"`,
              'X-Danfse-Source': 'receita-go-service',
            },
          })
        }
      } catch (err) {
        console.warn('Serviço Go DANFSe indisponível, usando fallback estruturado:', err)
      }
    }

    // Fallback imediato (sem container Go ainda): devolve os dados estruturados do XML para visualização/impressão DANFSe nativa
    const dados = parseNfseXml(xml)
    dados.situacao = stc

    return NextResponse.json({
      ok: true,
      mode: 'fallback_estruturado',
      danfseServiceAtivo: Boolean(danfseServiceUrl),
      dados,
    })
  } catch (err: any) {
    console.error('Erro em /api/fiscal/danfse:', err)
    return NextResponse.json({ error: err?.message || 'Erro ao processar XML da NFS-e.' }, { status: 500 })
  }
}
