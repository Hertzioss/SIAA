import { LoginForm } from "@/components/login-form"
import { getCompany } from "@/actions/company"

export const dynamic = 'force-dynamic'

interface SigninProps {
    searchParams?: Promise<{ reason?: string }>
}

/**
 * Página de inicio de sesión.
 * Reutiliza el LoginForm con la identidad configurada de la empresa.
 */
export default async function Signin({ searchParams }: SigninProps) {
    const [companyRes, resolvedSearch] = await Promise.all([
        getCompany().catch(() => ({ success: false, data: null })),
        searchParams ? searchParams : Promise.resolve({} as { reason?: string }),
    ])

    const company = companyRes.success ? companyRes.data : null

    return (
        <LoginForm
            reason={resolvedSearch?.reason}
            branding={{
                companyName: company?.name ?? null,
                logoUrl: company?.logo_url ?? null,
                supportEmail: company?.email ?? null,
            }}
        />
    )
}
