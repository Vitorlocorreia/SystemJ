import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatCurrency(value: number) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value)
}

export function formatDate(date: string | null) {
  if (!date) return '—'
  return new Intl.DateTimeFormat('pt-BR').format(new Date(date))
}

export function getInitials(name: string) {
  return name
    .split(' ')
    .slice(0, 2)
    .map((n) => n[0])
    .join('')
    .toUpperCase()
}

export function isMolaProfile(profile?: { id?: string; user_id?: string; nome?: string | null } | null): boolean {
  if (!profile) return false
  if (profile.id === '71783872-5240-4f64-add8-6b7859065376') return true
  if (profile.user_id === 'df1261ea-2fa1-409a-8089-65c7e901e532') return true
  return profile.nome?.toLowerCase().includes('mola') ?? false
}

export function isFilmmakerProfile(profile?: { cargo?: string | null; role?: string | null } | null): boolean {
  if (!profile) return false
  const cargoLower = profile.cargo?.toLowerCase() || ''
  return cargoLower.includes('filmmaker') || cargoLower.includes('filmaker') || profile.role === 'filmmaker'
}

export const BLOCKED_USER_IDS = new Set([
  '6a23c121-2984-4c42-b95d-b2b19643e2c9', // Rennan
  'df1261ea-2fa1-409a-8089-65c7e901e532', // João Mola
])

export const BLOCKED_PROFILE_IDS = new Set([
  '7e65077e-8eb0-4a16-bc96-400e60ddea1a', // Rennan
  '71783872-5240-4f64-add8-6b7859065376', // João Mola
])

const BLOCKED_KEYWORDS = ['rennan', 'renan', 'mola', 'brunno']

function matchesBlockedKeyword(value?: string | null): boolean {
  if (!value) return false
  const lower = value.toLowerCase()
  return BLOCKED_KEYWORDS.some((kw) => lower.includes(kw))
}

export function isBlockedUser(
  user?: {
    id?: string | null
    email?: string | null
    user_metadata?: { nome?: string | null; full_name?: string | null; name?: string | null } | null
  } | null
): boolean {
  if (!user) return false
  if (user.id && BLOCKED_USER_IDS.has(user.id)) return true
  if (matchesBlockedKeyword(user.email)) return true
  if (matchesBlockedKeyword(user.user_metadata?.nome)) return true
  if (matchesBlockedKeyword(user.user_metadata?.full_name)) return true
  if (matchesBlockedKeyword(user.user_metadata?.name)) return true
  return false
}

export function isBlockedProfile(profile?: { id?: string | null; user_id?: string | null; nome?: string | null } | null): boolean {
  if (!profile) return false
  if (profile.id && BLOCKED_PROFILE_IDS.has(profile.id)) return true
  if (profile.user_id && BLOCKED_USER_IDS.has(profile.user_id)) return true
  return matchesBlockedKeyword(profile.nome)
}

