'use client'

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import Image from "next/image"
import { supabase } from "@/lib/supabase"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ModeToggle } from "./mode-togle"
import { AppLogo } from "./appLogo"
import {
    Eye,
    EyeOff,
    Loader2,
    AlertCircle,
    Clock,
} from "lucide-react"

export interface LoginBranding {
    companyName?: string | null
    logoUrl?: string | null
    supportEmail?: string | null
}

interface LoginFormProps extends React.ComponentProps<"div"> {
    branding?: LoginBranding
    reason?: string
}

async function resolveUserDestination(user: {
    id: string
    email?: string | null
    app_metadata?: Record<string, unknown>
    user_metadata?: Record<string, unknown>
}): Promise<string> {
    const superAdminEmail = process.env.NEXT_PUBLIC_SUPER_ADMIN_EMAIL
    if (superAdminEmail && user.email === superAdminEmail) {
        return '/dashboard'
    }

    let role =
        (user.app_metadata?.role as string | undefined) ||
        (user.user_metadata?.role as string | undefined)

    if (!user.app_metadata?.role) {
        const { data: dbUser } = await supabase
            .from('users')
            .select('role')
            .eq('id', user.id)
            .maybeSingle()
        if (dbUser?.role) role = dbUser.role
    }

    if (role === 'tenant') return '/payment-form'
    if (role === 'owner') return '/owners/dashboard'
    return '/dashboard'
}

/**
 * Formulario de inicio de sesión de 2 columnas con fondo degradado ambiental
 * y efecto glassmorphism armonizado con la ilustración arquitectónica.
 */
export function LoginForm({ className, branding, reason, ...props }: LoginFormProps) {
    const router = useRouter()
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [loading, setLoading] = useState(false)
    const [checkingSession, setCheckingSession] = useState(reason !== 'timeout')
    const [showPassword, setShowPassword] = useState(false)
    const [errorMsg, setErrorMsg] = useState<string | null>(null)

    const supportEmail = branding?.supportEmail?.trim() || 'soporte@escritorio.team'

    const redirectIfAuthenticated = useCallback(async () => {
        if (reason === 'timeout') {
            setCheckingSession(false)
            return
        }
        try {
            const { data: { session } } = await supabase.auth.getSession()
            if (session?.user) {
                const destination = await resolveUserDestination(session.user)
                router.replace(destination)
                return
            }
        } catch {
            // Fall through to login form
        }
        setCheckingSession(false)
    }, [reason, router])

    useEffect(() => {
        void redirectIfAuthenticated()
    }, [redirectIfAuthenticated])

    const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault()
        if (loading) return

        const trimmedEmail = email.trim()
        if (!trimmedEmail || !password) {
            setErrorMsg('Ingresa tu correo electrónico y contraseña.')
            return
        }

        setLoading(true)
        setErrorMsg(null)

        try {
            const { data, error } = await supabase.auth.signInWithPassword({
                email: trimmedEmail,
                password,
            })

            if (error) throw error

            try {
                localStorage.setItem('app_last_activity_at', String(Date.now()))
            } catch {
                // Ignore storage errors
            }

            const destination = data.user
                ? await resolveUserDestination(data.user)
                : '/dashboard'

            router.push(destination)
            router.refresh()
        } catch (err: unknown) {
            console.error('Error al iniciar sesión:', err)
            const msg = err instanceof Error ? err.message.toLowerCase() : ''
            if (msg.includes('fetch') || msg.includes('network')) {
                setErrorMsg('No se pudo conectar con el servidor. Verifica tu conexión e intenta de nuevo.')
            } else if (msg.includes('email not confirmed')) {
                setErrorMsg('Tu correo aún no ha sido confirmado. Contacta al administrador.')
            } else {
                setErrorMsg('Correo electrónico o contraseña incorrectos.')
            }
            setLoading(false)
        }
    }

    return (
        <div
            className={cn(
                "relative flex min-h-svh w-full flex-col items-center justify-center overflow-hidden p-5 sm:p-8 md:p-10",
                "bg-gradient-to-br from-slate-100 via-blue-50/80 to-amber-50/70",
                "dark:from-slate-950 dark:via-[#0b1630] dark:to-[#1a1322]",
                className
            )}
            {...props}
        >
            {/* Ambient color orbs harmonized with /log-img-big.png palette (cobalt blue + warm amber/coral) */}
            <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
                <div className="absolute -top-32 -left-24 h-[420px] w-[420px] rounded-full bg-blue-500/20 dark:bg-blue-600/25 blur-3xl" />
                <div className="absolute -bottom-36 -right-24 h-[440px] w-[440px] rounded-full bg-amber-400/25 dark:bg-amber-500/15 blur-3xl" />
                <div className="absolute top-1/2 right-1/4 h-[300px] w-[300px] -translate-y-1/2 rounded-full bg-orange-400/15 dark:bg-orange-500/10 blur-3xl" />
            </div>

            {/* Theme toggle pinned quietly in the top-right corner */}
            <div className="fixed right-4 top-4 sm:right-6 sm:top-6 z-20">
                <div className="rounded-lg border border-white/60 dark:border-white/15 bg-white/60 dark:bg-slate-900/60 backdrop-blur-md shadow-sm">
                    <ModeToggle />
                </div>
            </div>

            <div className="relative z-10 w-full max-w-4xl space-y-6">
                {/* Centered Brand Logo */}
                <div className="flex justify-center">
                    <AppLogo />
                </div>

                {/* 2-Column Glassmorphic Card */}
                <div
                    className={cn(
                        "grid overflow-hidden rounded-2xl md:grid-cols-2",
                        "border border-white/75 dark:border-white/15",
                        "bg-white/70 dark:bg-slate-900/65 backdrop-blur-xl",
                        "shadow-[0_20px_50px_-15px_rgba(15,23,42,0.16)] dark:shadow-[0_24px_60px_-15px_rgba(0,0,0,0.6)]"
                    )}
                >
                    {/* Left Column: Form */}
                    <div className="flex flex-col justify-center p-6 sm:p-9 md:p-10">
                        {checkingSession ? (
                            <div className="flex flex-col items-center justify-center py-14 gap-3 text-muted-foreground">
                                <Loader2 className="h-6 w-6 animate-spin" />
                                <p className="text-xs">Verificando sesión...</p>
                            </div>
                        ) : (
                            <div className="space-y-5">
                                <div className="space-y-1">
                                    <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                                        Bienvenido
                                    </h1>
                                    <p className="text-sm text-muted-foreground">
                                        Inicia sesión para acceder a tu portal.
                                    </p>
                                </div>

                                {reason === 'timeout' && (
                                    <div
                                        role="status"
                                        className="flex items-start gap-2.5 rounded-xl border border-amber-300/70 bg-amber-50/80 dark:border-amber-800/60 dark:bg-amber-950/40 p-3 text-xs text-amber-900 dark:text-amber-200 backdrop-blur-sm"
                                    >
                                        <Clock className="h-4 w-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-400" />
                                        <div className="space-y-0.5">
                                            <p className="font-medium">Sesión cerrada por inactividad</p>
                                            <p className="text-amber-800/90 dark:text-amber-300/80">
                                                Tu sesión expiró tras 30 minutos sin actividad. Ingresa nuevamente para continuar.
                                            </p>
                                        </div>
                                    </div>
                                )}

                                <form className="space-y-4" onSubmit={handleLogin} noValidate>
                                    <div className="space-y-1.5">
                                        <Label htmlFor="email" className="text-xs font-medium text-muted-foreground">
                                            Correo electrónico
                                        </Label>
                                        <Input
                                            id="email"
                                            name="email"
                                            type="email"
                                            inputMode="email"
                                            autoComplete="email"
                                            autoCapitalize="none"
                                            autoCorrect="off"
                                            placeholder="nombre@empresa.com"
                                            required
                                            disabled={loading}
                                            value={email}
                                            onChange={(e) => {
                                                setEmail(e.target.value)
                                                if (errorMsg) setErrorMsg(null)
                                            }}
                                            className="h-10 bg-white/80 dark:bg-slate-950/50 border-slate-200/90 dark:border-white/15 backdrop-blur-sm"
                                        />
                                    </div>

                                    <div className="space-y-1.5">
                                        <Label htmlFor="password" className="text-xs font-medium text-muted-foreground">
                                            Contraseña
                                        </Label>
                                        <div className="relative">
                                            <Input
                                                id="password"
                                                name="password"
                                                type={showPassword ? "text" : "password"}
                                                autoComplete="current-password"
                                                placeholder="••••••••"
                                                required
                                                disabled={loading}
                                                value={password}
                                                onChange={(e) => {
                                                    setPassword(e.target.value)
                                                    if (errorMsg) setErrorMsg(null)
                                                }}
                                                className="h-10 pr-10 bg-white/80 dark:bg-slate-950/50 border-slate-200/90 dark:border-white/15 backdrop-blur-sm"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setShowPassword((prev) => !prev)}
                                                disabled={loading}
                                                className="absolute right-0 top-0 flex h-10 w-10 items-center justify-center text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50"
                                                aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                                            >
                                                {showPassword ? (
                                                    <EyeOff className="h-4 w-4" />
                                                ) : (
                                                    <Eye className="h-4 w-4" />
                                                )}
                                            </button>
                                        </div>
                                    </div>

                                    {errorMsg && (
                                        <div
                                            role="alert"
                                            className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-xs text-destructive backdrop-blur-sm"
                                        >
                                            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                                            <span>{errorMsg}</span>
                                        </div>
                                    )}

                                    <Button
                                        type="submit"
                                        className="w-full h-10 font-medium shadow-sm"
                                        disabled={loading}
                                    >
                                        {loading ? (
                                            <>
                                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                                Ingresando...
                                            </>
                                        ) : (
                                            "Iniciar sesión"
                                        )}
                                    </Button>
                                </form>

                                <div className="border-t border-border/60 pt-4 text-center text-xs text-muted-foreground">
                                    ¿Problemas con tu cuenta?{" "}
                                    <a
                                        href={`mailto:${supportEmail}`}
                                        className="font-medium text-foreground underline underline-offset-4 hover:text-foreground/80"
                                    >
                                        Contacta al administrador
                                    </a>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Right Column: Framed Architectural Artwork inside Glass Card */}
                    <div className="hidden md:block p-3 pl-0">
                        <div className="relative h-full min-h-[430px] w-full overflow-hidden rounded-xl ring-1 ring-inset ring-black/10 dark:ring-white/15">
                            <Image
                                src="/log-img-big.png"
                                alt="Ilustración arquitectónica"
                                fill
                                priority
                                className="object-cover object-center dark:brightness-90"
                            />
                        </div>
                    </div>
                </div>

                {/* Quiet Legal Footer */}
                <p className="px-4 text-center text-xs text-muted-foreground leading-relaxed">
                    Al continuar, aceptas nuestros{" "}
                    <Link
                        href="/policy"
                        className="underline underline-offset-4 hover:text-foreground transition-colors"
                    >
                        Términos y condiciones
                    </Link>{" "}
                    y{" "}
                    <Link
                        href="/privacy"
                        className="underline underline-offset-4 hover:text-foreground transition-colors"
                    >
                        Política de privacidad
                    </Link>
                    .
                </p>
            </div>
        </div>
    )
}
