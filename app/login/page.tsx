'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { Eye, EyeOff } from 'lucide-react'
import { isFilmmakerProfile, isBlockedUser, isBlockedProfile } from '@/lib/utils'

export default function LoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search)
      if (params.get('blocked') === '1') {
        setError('Seu acesso ao sistema foi bloqueado.')
      }
    }
  }, [])

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)

    const supabase = createClient()
    const normalizedEmail = email.toLowerCase().trim()
    const { data: authData, error } = await supabase.auth.signInWithPassword({ 
      email: normalizedEmail, 
      password 
    })

    if (error) {
      setError('Email ou senha inválidos. Verifique suas credenciais.')
      setLoading(false)
      return
    }

    // Buscar role do usuário para redirecionar corretamente
    const { data: profile } = await supabase
      .from('profiles')
      .select('id, user_id, role, nome, cargo')
      .eq('user_id', authData.user.id)
      .single()

    if (isBlockedUser(authData.user) || isBlockedProfile(profile)) {
      await supabase.auth.signOut()
      setError('Seu acesso ao sistema foi bloqueado.')
      setLoading(false)
      return
    }

    const isFilmmaker = isFilmmakerProfile(profile)
    const isGestor = !isFilmmaker && (profile?.role === 'owner' || profile?.role === 'gestor_equipe' || profile?.role === 'gestor_financeiro' || (profile?.nome?.toLowerCase()?.includes('mola') || profile?.nome?.toLowerCase()?.includes('rennan') || profile?.nome?.toLowerCase()?.includes('renan')))

    router.push(isGestor ? '/dashboard' : '/semana')
    router.refresh()
  }

  return (
    <main className="min-h-screen bg-background flex items-center justify-center px-4">
      {/* Background grid */}
      <div
        className="fixed inset-0 opacity-[0.03] pointer-events-none"
        style={{
          backgroundImage: 'linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)',
          backgroundSize: '40px 40px',
        }}
      />

      <div className="w-full max-w-sm animate-fade-in">
        {/* Logo */}
        <div className="flex flex-col items-center mb-8">
          <div className="w-20 h-20 bg-white rounded-2xl flex items-center justify-center mb-4 shadow-xl border border-white/20 overflow-hidden">
            <img src="/logo.png" alt="Grupo Jota" className="w-full h-full object-cover" />
          </div>
          <h1 className="font-display text-2xl font-bold text-text-primary tracking-tight">
            Grupo Jota
          </h1>
          <p className="text-text-secondary text-xs mt-1 uppercase tracking-widest font-medium">Sistema Interno</p>
        </div>

        {/* Card */}
        <div className="card border-border/60">
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label htmlFor="email" className="label">E-mail</label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="seu@email.com"
                className="input"
                autoComplete="email"
              />
            </div>

            <div>
              <label htmlFor="password" className="label">Senha</label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="input pr-10"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-text-secondary hover:text-text-primary focus:outline-none flex items-center justify-center"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="bg-danger/10 border border-danger/20 rounded px-3 py-2.5 text-sm text-danger animate-fade-in">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="btn-primary w-full mt-2"
            >
              {loading ? 'Entrando...' : 'Entrar'}
            </button>
          </form>
        </div>

        <p className="text-center text-xs text-text-secondary mt-6">
          Acesso restrito à equipe Jota
        </p>
      </div>
    </main>
  )
}
