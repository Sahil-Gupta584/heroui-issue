import Sidebar from '@/components/Sidebar'
import { DeletionBanner } from '@/components/DeletionBanner'
import { getSession } from '@/lib/auth-server'
import { assignTenantByDomain } from '@/routes/api/auth/-actions'
import { createFileRoute, Outlet, redirect } from '@tanstack/react-router'
import { useState, useEffect } from 'react'

export const Route = createFileRoute('/_protected')({
    beforeLoad: async () => {
        const session = await getSession()
        if (!session?.user) {
            throw redirect({ to: '/login' })
        }
        if (!session.user.tenant) {
            const assigned = await assignTenantByDomain({
                data: { userId: session.user.id, email: session.user.email },
            })
            if (assigned) {
                const updatedSession = await getSession()
                if (!updatedSession?.user.name?.trim()) {
                    throw redirect({ to: '/setup-name' })
                }
                return updatedSession
            }
            throw redirect({ to: '/onboarding' })
        }
        if (!session.user.name?.trim()) {
            throw redirect({ to: '/setup-name' })
        }
        
        return session
    },
    component: RouteComponent,
})

function RouteComponent() {
    const [sidebarExpanded, setSidebarExpanded] = useState(true)
    const [hydrated, setHydrated] = useState(false)

    useEffect(() => {
        const saved = localStorage.getItem('sidebar-expanded')
        setSidebarExpanded(saved === null ? true : saved === 'true')
        setHydrated(true)
    }, [])

    useEffect(() => {
        if (hydrated) {
            localStorage.setItem('sidebar-expanded', String(sidebarExpanded))
        }
    }, [sidebarExpanded, hydrated])

    if (!hydrated) {
        return null
    }

    return (
        <div className="font-sans antialiased [overflow-wrap:anywhere] selection:bg-[rgba(79,184,178,0.24)]">
            <Sidebar expanded={sidebarExpanded} setExpanded={setSidebarExpanded} />
            <main 
                className={`transition-all duration-200 min-h-screen ${
                    sidebarExpanded ? 'sm:pl-[220px]' : 'sm:pl-[72px]'
                } pl-0`}
            >
                <DeletionBanner />
                <Outlet />
            </main>
        </div>
    )
}