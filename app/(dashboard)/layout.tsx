import Sidebar from '@/components/shared/Sidebar'
import TopHeader from '@/components/shared/TopHeader'
import { Toaster } from 'sonner'
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { isBlockedUser, isBlockedProfile } from '@/lib/utils'

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = (await createClient()) as any
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  if (isBlockedUser(user)) {
    redirect('/login?blocked=1')
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, user_id, nome')
    .eq('user_id', user.id)
    .single()

  if (isBlockedProfile(profile)) {
    redirect('/login?blocked=1')
  }

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar />
      <div className="flex-1 flex flex-col overflow-hidden">
        <TopHeader />
        <main className="flex-1 overflow-y-auto p-4 md:p-6 pt-[72px] md:pt-6 pb-6">
          {children}
        </main>
      </div>
      <Toaster
        theme="dark"
        toastOptions={{
          style: {
            background: '#1A1A1A',
            border: '1px solid #2A2A2A',
            color: '#FFFFFF',
          },
        }}
      />
    </div>
  )
}
