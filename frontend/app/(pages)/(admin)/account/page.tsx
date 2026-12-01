'use client'

import { useState, useEffect, useMemo, useRef } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Badge } from "@/components/ui/badge"
import {
    Building2,
    Save,
    Lock,
    Mail,
    SendHorizonal,
    Upload,
    Trash2,
    Loader2,
    Clock,
    ShieldCheck,
    AlertTriangle,
    CreditCard,
    ExternalLink,
} from "lucide-react"
import { toast } from "sonner"
import { SecurityForm } from "@/components/security-form"
import { getCompany, updateCompany } from "@/actions/company"
import { authFetch, getAccessToken } from "@/lib/auth-fetch"
import { supabase } from "@/lib/supabase"
import { v4 as uuidv4 } from 'uuid'
import { cn } from "@/lib/utils"

type SettingsSection = 'profile' | 'email' | 'security'

interface CompanyProfile {
    name: string
    rif: string
    address: string
    phone: string
    email: string
    logo_url: string | null
    timezone: string
}

const MAX_LOGO_BYTES = 2 * 1024 * 1024 // 2 MB

const NAV_ITEMS: {
    id: SettingsSection
    label: string
    description: string
    icon: typeof Building2
}[] = [
    {
        id: 'profile',
        label: 'Empresa y marca',
        description: 'Datos fiscales, logotipo y zona horaria',
        icon: Building2,
    },
    {
        id: 'email',
        label: 'Correo electrónico',
        description: 'Control global de envíos y prueba',
        icon: Mail,
    },
    {
        id: 'security',
        label: 'Seguridad y sesión',
        description: 'Contraseña y protección de acceso',
        icon: Lock,
    },
]

/**
 * Página de configuración general de la plataforma.
 * Permite editar datos legales y logotipo de la empresa, controlar el envío de correos
 * y gestionar la seguridad de la cuenta activa.
 */
export default function AccountPage() {
    const [activeSection, setActiveSection] = useState<SettingsSection>('profile')
    const [initialLoading, setInitialLoading] = useState(true)
    const [savingProfile, setSavingProfile] = useState(false)
    const [uploadingLogo, setUploadingLogo] = useState(false)
    const [localLogoPreview, setLocalLogoPreview] = useState<string | null>(null)
    const [logoLoadError, setLogoLoadError] = useState(false)
    const [darkLogoPreviewBg, setDarkLogoPreviewBg] = useState(false)

    const [emailEnabled, setEmailEnabled] = useState(true)
    const [initialEmailEnabled, setInitialEmailEnabled] = useState(true)
    const [savingEmail, setSavingEmail] = useState(false)

    const [testEmail, setTestEmail] = useState('')
    const [sendingTest, setSendingTest] = useState(false)

    const fileInputRef = useRef<HTMLInputElement>(null)

    const [profileData, setProfileData] = useState<CompanyProfile>({
        name: "",
        rif: "",
        address: "",
        phone: "",
        email: "",
        logo_url: null,
        timezone: "America/Caracas",
    })
    const [savedProfile, setSavedProfile] = useState<CompanyProfile | null>(null)

    // Compute timezone list ONCE instead of every render
    const timezoneOptions = useMemo(() => {
        const now = new Date()
        const utcDate = new Date(now.toLocaleString('en-US', { timeZone: 'UTC' }))
        const list = Intl.supportedValuesOf('timeZone')
            .map((tz) => {
                const tzDate = new Date(now.toLocaleString('en-US', { timeZone: tz }))
                const offset = (tzDate.getTime() - utcDate.getTime()) / (1000 * 60 * 60)
                const sign = offset > 0 ? '+' : ''
                const offsetStr = offset === 0 ? 'GMT' : `GMT${sign}${offset}`
                return {
                    tz,
                    offset,
                    label: `(${offsetStr}) ${tz.replace(/_/g, ' ')}`,
                }
            })
            .sort((a, b) => a.offset - b.offset || a.tz.localeCompare(b.tz))
        return list
    }, [])

    useEffect(() => {
        let active = true
        const loadCompany = async () => {
            try {
                const res = await getCompany()
                if (!active) return
                if (res.success && res.data) {
                    const loaded: CompanyProfile = {
                        name: res.data.name || "",
                        rif: res.data.rif || "",
                        address: res.data.address || "",
                        phone: res.data.phone || "",
                        email: res.data.email || "",
                        logo_url: res.data.logo_url || null,
                        timezone: res.data.timezone || "America/Caracas",
                    }
                    setProfileData(loaded)
                    setSavedProfile(loaded)
                    setLogoLoadError(false)
                    const enabled = res.data.email_enabled !== false
                    setEmailEnabled(enabled)
                    setInitialEmailEnabled(enabled)
                }
            } catch (err) {
                console.error("Error loading company:", err)
                if (active) toast.error("No se pudo cargar la configuración de la empresa.")
            } finally {
                if (active) setInitialLoading(false)
            }
        }
        void loadCompany()
        return () => {
            active = false
        }
    }, [])

    const isProfileDirty = useMemo(() => {
        if (!savedProfile) return false
        return (
            profileData.name !== savedProfile.name ||
            profileData.rif !== savedProfile.rif ||
            profileData.address !== savedProfile.address ||
            profileData.phone !== savedProfile.phone ||
            profileData.email !== savedProfile.email ||
            profileData.logo_url !== savedProfile.logo_url ||
            profileData.timezone !== savedProfile.timezone
        )
    }, [profileData, savedProfile])

    const isEmailDirty = emailEnabled !== initialEmailEnabled

    const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (!file) return

        if (!file.type.startsWith('image/')) {
            toast.error("Selecciona un archivo de imagen válido (PNG, JPG, WebP o SVG).")
            return
        }
        if (file.size > MAX_LOGO_BYTES) {
            toast.error("El logotipo no debe superar los 2 MB.")
            return
        }

        const previewUrl = URL.createObjectURL(file)
        setLocalLogoPreview((prev) => {
            if (prev) URL.revokeObjectURL(prev)
            return previewUrl
        })
        setLogoLoadError(false)

        try {
            setUploadingLogo(true)
            const fileExt = file.name.split('.').pop() || 'png'
            const filePath = `${uuidv4()}.${fileExt}`

            const { error: uploadError } = await supabase.storage
                .from('company-logos')
                .upload(filePath, file)

            if (uploadError) throw uploadError

            const { data: { publicUrl } } = supabase.storage
                .from('company-logos')
                .getPublicUrl(filePath)

            setProfileData((prev) => ({ ...prev, logo_url: publicUrl }))
            toast.success("Logotipo subido. Recuerda guardar los cambios.")
        } catch (error: unknown) {
            console.error("Error uploading logo:", error)
            setLocalLogoPreview((prev) => {
                if (prev) URL.revokeObjectURL(prev)
                return null
            })
            toast.error("No se pudo subir el logotipo.")
        } finally {
            setUploadingLogo(false)
            if (fileInputRef.current) fileInputRef.current.value = ""
        }
    }

    const handleSaveProfile = async (e: React.FormEvent) => {
        e.preventDefault()
        setSavingProfile(true)
        try {
            const token = await getAccessToken()
            const payload: CompanyProfile = {
                name: profileData.name.trim(),
                rif: profileData.rif.trim(),
                address: profileData.address.trim(),
                phone: profileData.phone.trim(),
                email: profileData.email.trim(),
                logo_url: profileData.logo_url,
                timezone: profileData.timezone,
            }
            const res = await updateCompany(token, payload)
            if (res.success) {
                setProfileData(payload)
                setSavedProfile(payload)
                toast.success("Información de empresa actualizada.")
            } else {
                toast.error("Error al actualizar: " + res.error)
            }
        } catch {
            toast.error("Ocurrió un error inesperado al guardar.")
        } finally {
            setSavingProfile(false)
        }
    }

    const handleSaveEmailSettings = async () => {
        setSavingEmail(true)
        try {
            const token = await getAccessToken()
            const res = await updateCompany(token, { email_enabled: emailEnabled })
            if (res.success) {
                setInitialEmailEnabled(emailEnabled)
                toast.success(
                    emailEnabled
                        ? "Envío de correos activado."
                        : "Envío de correos pausado."
                )
            } else {
                toast.error("Error al guardar: " + res.error)
            }
        } catch {
            toast.error("Ocurrió un error inesperado.")
        } finally {
            setSavingEmail(false)
        }
    }

    const handleSendTest = async (e: React.FormEvent) => {
        e.preventDefault()
        const target = testEmail.trim()
        if (!target) return
        setSendingTest(true)
        try {
            const res = await authFetch('/api/emails/send', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    recipients: [{ email: target, name: 'Prueba' }],
                    subject: 'Correo de prueba — Configuración',
                    message:
                        'Este es un correo de prueba enviado desde la configuración del sistema. Si lo recibiste, el servicio de mensajería está operando correctamente.',
                }),
            })
            const data = await res.json()
            if (data.skipped) {
                toast.warning('El envío está pausado. Activa el interruptor y guarda antes de probar.')
            } else if (data.success) {
                toast.success(`Correo de prueba enviado a ${target}`)
                setTestEmail('')
            } else {
                toast.error('Error al enviar: ' + (data.error || 'desconocido'))
            }
        } catch {
            toast.error('No se pudo enviar el correo de prueba.')
        } finally {
            setSendingTest(false)
        }
    }

    return (
        <div className="container mx-auto p-4 sm:p-6 space-y-6">
            {/* Header */}
            <div className="space-y-1">
                <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
                    Configuración
                </h1>
                <p className="text-sm text-muted-foreground">
                    Administra los datos de tu empresa, el servicio de correo y la seguridad de tu acceso.
                </p>
            </div>

            {/* Split Settings Layout */}
            <div className="flex flex-col lg:flex-row gap-6 items-start">
                {/* Left Section Navigation */}
                <nav
                    aria-label="Secciones de configuración"
                    className="w-full lg:w-64 shrink-0 flex lg:flex-col gap-1.5 overflow-x-auto pb-1 lg:pb-0"
                >
                    {NAV_ITEMS.map((item) => {
                        const Icon = item.icon
                        const isActive = activeSection === item.id
                        return (
                            <button
                                key={item.id}
                                type="button"
                                onClick={() => setActiveSection(item.id)}
                                className={cn(
                                    "flex items-center lg:items-start gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors shrink-0 lg:shrink",
                                    isActive
                                        ? "bg-card border-foreground/25 text-foreground shadow-xs"
                                        : "border-transparent text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                                )}
                            >
                                <Icon className={cn("h-4 w-4 shrink-0 lg:mt-0.5", isActive ? "text-foreground" : "text-muted-foreground")} />
                                <div className="min-w-0">
                                    <p className="text-sm font-medium leading-tight whitespace-nowrap lg:whitespace-normal">
                                        {item.label}
                                    </p>
                                    <p className="hidden lg:block text-xs text-muted-foreground mt-0.5 leading-snug">
                                        {item.description}
                                    </p>
                                </div>
                            </button>
                        )
                    })}
                </nav>

                {/* Right Active Panel */}
                <div className="flex-1 w-full max-w-3xl space-y-5">
                    {/* SECTION 1: COMPANY PROFILE */}
                    {activeSection === 'profile' && (
                        <>
                            <Card className="overflow-hidden">
                                <CardHeader className="border-b bg-muted/20 pb-4">
                                    <CardTitle className="text-base font-semibold">
                                        Información de la empresa
                                    </CardTitle>
                                    <CardDescription className="text-xs">
                                        Datos legales, logotipo y zona horaria usados en recibos, reportes y comunicaciones.
                                    </CardDescription>
                                </CardHeader>

                                {initialLoading ? (
                                    <CardContent className="p-6 space-y-4 animate-pulse">
                                        <div className="flex items-center gap-4">
                                            <div className="h-20 w-20 rounded-xl bg-muted" />
                                            <div className="space-y-2">
                                                <div className="h-4 w-36 rounded bg-muted" />
                                                <div className="h-3 w-52 rounded bg-muted" />
                                            </div>
                                        </div>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                                            <div className="h-10 rounded bg-muted" />
                                            <div className="h-10 rounded bg-muted" />
                                            <div className="h-10 rounded bg-muted sm:col-span-2" />
                                            <div className="h-10 rounded bg-muted" />
                                            <div className="h-10 rounded bg-muted" />
                                        </div>
                                    </CardContent>
                                ) : (
                                    <form onSubmit={handleSaveProfile}>
                                        <CardContent className="p-6 space-y-5">
                                            {/* Logo Preview & Upload Block */}
                                            <div className="flex flex-col sm:flex-row sm:items-center gap-4 rounded-xl border bg-muted/20 p-4">
                                                <div className="flex flex-col items-center gap-1.5 shrink-0">
                                                    <div
                                                        className={cn(
                                                            "relative flex h-28 w-44 items-center justify-center rounded-xl border overflow-hidden p-2 transition-colors",
                                                            darkLogoPreviewBg
                                                                ? "bg-slate-900 border-slate-700"
                                                                : "bg-white border-slate-200"
                                                        )}
                                                    >
                                                        {(localLogoPreview || profileData.logo_url) && !logoLoadError ? (
                                                            // eslint-disable-next-line @next/next/no-img-element
                                                            <img
                                                                key={localLogoPreview || profileData.logo_url || 'logo'}
                                                                src={localLogoPreview || profileData.logo_url || ''}
                                                                alt="Logotipo de la empresa"
                                                                className="max-h-full max-w-full object-contain"
                                                                onError={() => {
                                                                    if (localLogoPreview) return
                                                                    setLogoLoadError(true)
                                                                }}
                                                            />
                                                        ) : (
                                                            <div className="flex flex-col items-center gap-1 text-center px-2">
                                                                <Building2 className="h-7 w-7 text-slate-400" />
                                                                {logoLoadError && (
                                                                    <span className="text-[10px] text-rose-600 leading-tight">
                                                                        No se pudo cargar
                                                                    </span>
                                                                )}
                                                            </div>
                                                        )}
                                                    </div>
                                                    {(localLogoPreview || profileData.logo_url) && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setDarkLogoPreviewBg((v) => !v)}
                                                            className="text-[11px] text-muted-foreground hover:text-foreground transition-colors"
                                                        >
                                                            Fondo {darkLogoPreviewBg ? "claro" : "oscuro"}
                                                        </button>
                                                    )}
                                                </div>

                                                <div className="flex-1 space-y-2">
                                                    <div>
                                                        <p className="text-sm font-medium text-foreground">
                                                            Logotipo institucional
                                                        </p>
                                                        <p className="text-xs text-muted-foreground">
                                                            PNG, JPG o SVG (máx. 2 MB). Se muestra en recibos y documentos.
                                                        </p>
                                                        {logoLoadError && profileData.logo_url && (
                                                            <p className="text-xs text-amber-700 dark:text-amber-400 mt-1">
                                                                La imagen guardada no pudo cargarse. Sube nuevamente el logotipo y guarda los cambios.
                                                            </p>
                                                        )}
                                                    </div>
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <Button
                                                            type="button"
                                                            variant="outline"
                                                            size="sm"
                                                            onClick={() => fileInputRef.current?.click()}
                                                            disabled={uploadingLogo}
                                                        >
                                                            {uploadingLogo ? (
                                                                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                                                            ) : (
                                                                <Upload className="mr-1.5 h-3.5 w-3.5" />
                                                            )}
                                                            {uploadingLogo
                                                                ? "Subiendo..."
                                                                : (localLogoPreview || profileData.logo_url)
                                                                    ? "Cambiar logo"
                                                                    : "Subir logo"}
                                                        </Button>
                                                        {(localLogoPreview || profileData.logo_url) && (
                                                            <Button
                                                                type="button"
                                                                variant="ghost"
                                                                size="sm"
                                                                className="text-muted-foreground hover:text-destructive"
                                                                onClick={() => {
                                                                    if (localLogoPreview) URL.revokeObjectURL(localLogoPreview)
                                                                    setLocalLogoPreview(null)
                                                                    setLogoLoadError(false)
                                                                    setProfileData((prev) => ({ ...prev, logo_url: null }))
                                                                }}
                                                            >
                                                                <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                                                                Quitar
                                                            </Button>
                                                        )}
                                                        <input
                                                            ref={fileInputRef}
                                                            type="file"
                                                            accept="image/*"
                                                            className="hidden"
                                                            onChange={handleLogoUpload}
                                                        />
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Legal & Contact Fields */}
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                                <div className="space-y-1.5">
                                                    <Label htmlFor="company-name" className="text-xs font-medium text-muted-foreground">
                                                        Nombre / Razón social
                                                    </Label>
                                                    <Input
                                                        id="company-name"
                                                        value={profileData.name}
                                                        onChange={(e) => setProfileData({ ...profileData, name: e.target.value })}
                                                        placeholder="Ej. Administradora Ávila C.A."
                                                    />
                                                </div>
                                                <div className="space-y-1.5">
                                                    <Label htmlFor="company-rif" className="text-xs font-medium text-muted-foreground">
                                                        RIF / ID fiscal
                                                    </Label>
                                                    <Input
                                                        id="company-rif"
                                                        value={profileData.rif}
                                                        onChange={(e) => setProfileData({ ...profileData, rif: e.target.value })}
                                                        placeholder="Ej. J-12345678-9"
                                                    />
                                                </div>
                                            </div>

                                            <div className="space-y-1.5">
                                                <Label htmlFor="company-address" className="text-xs font-medium text-muted-foreground">
                                                    Dirección fiscal
                                                </Label>
                                                <Input
                                                    id="company-address"
                                                    value={profileData.address}
                                                    onChange={(e) => setProfileData({ ...profileData, address: e.target.value })}
                                                    placeholder="Dirección completa de la oficina o sede"
                                                />
                                            </div>

                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                                <div className="space-y-1.5">
                                                    <Label htmlFor="company-phone" className="text-xs font-medium text-muted-foreground">
                                                        Teléfono de contacto
                                                    </Label>
                                                    <Input
                                                        id="company-phone"
                                                        value={profileData.phone}
                                                        onChange={(e) => setProfileData({ ...profileData, phone: e.target.value })}
                                                        placeholder="+58 412 000 0000"
                                                    />
                                                </div>
                                                <div className="space-y-1.5">
                                                    <Label htmlFor="company-email" className="text-xs font-medium text-muted-foreground">
                                                        Correo electrónico
                                                    </Label>
                                                    <Input
                                                        id="company-email"
                                                        type="email"
                                                        value={profileData.email}
                                                        onChange={(e) => setProfileData({ ...profileData, email: e.target.value })}
                                                        placeholder="contacto@empresa.com"
                                                    />
                                                </div>
                                            </div>

                                            <div className="space-y-1.5">
                                                <Label htmlFor="company-tz" className="text-xs font-medium text-muted-foreground">
                                                    Zona horaria del sistema
                                                </Label>
                                                <Select
                                                    value={profileData.timezone}
                                                    onValueChange={(val) => setProfileData({ ...profileData, timezone: val })}
                                                >
                                                    <SelectTrigger id="company-tz">
                                                        <SelectValue placeholder="Seleccione zona horaria" />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        {timezoneOptions.map(({ tz, label }) => (
                                                            <SelectItem key={tz} value={tz}>
                                                                {label}
                                                            </SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                                <p className="text-xs text-muted-foreground">
                                                    Define la hora local utilizada al registrar pagos y emitir recibos.
                                                </p>
                                            </div>
                                        </CardContent>

                                        <CardFooter className="flex items-center justify-between border-t bg-muted/20 px-6 py-4">
                                            <span className="text-xs text-muted-foreground">
                                                {isProfileDirty ? "Tienes cambios sin guardar." : "Todos los cambios guardados."}
                                            </span>
                                            <Button type="submit" disabled={savingProfile || !isProfileDirty}>
                                                {savingProfile ? (
                                                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                                ) : (
                                                    <Save className="mr-2 h-4 w-4" />
                                                )}
                                                Guardar cambios
                                            </Button>
                                        </CardFooter>
                                    </form>
                                )}
                            </Card>

                            {/* Quiet reference to where real bank accounts live */}
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3.5">
                                <div className="flex items-start gap-3">
                                    <CreditCard className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                                    <div className="text-xs">
                                        <p className="font-medium text-foreground">
                                            Cuentas bancarias receptoras
                                        </p>
                                        <p className="text-muted-foreground mt-0.5">
                                            Las cuentas en USD y Bs (Zelle, PagoMóvil, transferencias) se configuran individualmente en cada propietario.
                                        </p>
                                    </div>
                                </div>
                                <Button variant="outline" size="sm" asChild className="shrink-0">
                                    <Link href="/owners">
                                        Ir a propietarios
                                        <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
                                    </Link>
                                </Button>
                            </div>
                        </>
                    )}

                    {/* SECTION 2: EMAIL & NOTIFICATIONS */}
                    {activeSection === 'email' && (
                        <>
                            <Card className="overflow-hidden">
                                <CardHeader className="border-b bg-muted/20 pb-4">
                                    <div className="flex items-center justify-between gap-3">
                                        <div>
                                            <CardTitle className="text-base font-semibold">
                                                Control global de correos
                                            </CardTitle>
                                            <CardDescription className="text-xs">
                                                Activa o pausa temporalmente todos los envíos automáticos y manuales de correo.
                                            </CardDescription>
                                        </div>
                                        <Badge
                                            variant="outline"
                                            className={cn(
                                                "font-medium text-[11px]",
                                                emailEnabled
                                                    ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
                                                    : "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300"
                                            )}
                                        >
                                            {emailEnabled ? "Activo" : "Pausado"}
                                        </Badge>
                                    </div>
                                </CardHeader>

                                <CardContent className="p-6 space-y-4">
                                    <div className="flex items-center justify-between gap-4 rounded-xl border p-4">
                                        <div className="space-y-0.5">
                                            <p className="text-sm font-medium text-foreground">
                                                Permitir envío de correos electrónicos
                                            </p>
                                            <p className="text-xs text-muted-foreground">
                                                {emailEnabled
                                                    ? "Los recibos de pago, estados de cuenta y comunicados se envían con normalidad."
                                                    : "Ningún correo saldrá del sistema hasta reactivar esta opción."}
                                            </p>
                                        </div>
                                        <Switch
                                            checked={emailEnabled}
                                            onCheckedChange={setEmailEnabled}
                                            aria-label="Activar o desactivar envío de correos"
                                        />
                                    </div>

                                    {!emailEnabled && (
                                        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 dark:border-amber-900/60 dark:bg-amber-950/30 p-3.5 text-xs text-amber-900 dark:text-amber-200">
                                            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-400" />
                                            <div>
                                                <p className="font-medium">Envíos pausados</p>
                                                <p className="text-amber-800/90 dark:text-amber-300/80 mt-0.5">
                                                    Mientras esté desactivado, los recibos aprobados y comunicados no se enviarán por correo.
                                                </p>
                                            </div>
                                        </div>
                                    )}
                                </CardContent>

                                <CardFooter className="flex items-center justify-between border-t bg-muted/20 px-6 py-4">
                                    <span className="text-xs text-muted-foreground">
                                        {isEmailDirty ? "Guarda para aplicar el cambio." : "Configuración sincronizada."}
                                    </span>
                                    <Button
                                        type="button"
                                        onClick={handleSaveEmailSettings}
                                        disabled={savingEmail || !isEmailDirty}
                                    >
                                        {savingEmail ? (
                                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                        ) : (
                                            <Save className="mr-2 h-4 w-4" />
                                        )}
                                        Guardar estado
                                    </Button>
                                </CardFooter>
                            </Card>

                            <Card className="overflow-hidden">
                                <CardHeader className="border-b bg-muted/20 pb-4">
                                    <CardTitle className="text-base font-semibold">
                                        Verificar servicio de correo
                                    </CardTitle>
                                    <CardDescription className="text-xs">
                                        Envía un correo de prueba puntual para confirmar que el remitente y el proveedor funcionan.
                                    </CardDescription>
                                </CardHeader>

                                <CardContent className="p-6">
                                    <form onSubmit={handleSendTest} className="space-y-3">
                                        <div className="flex flex-col sm:flex-row gap-2">
                                            <Input
                                                type="email"
                                                placeholder="destino@ejemplo.com"
                                                value={testEmail}
                                                onChange={(e) => setTestEmail(e.target.value)}
                                                disabled={sendingTest}
                                                required
                                            />
                                            <Button
                                                type="submit"
                                                variant="outline"
                                                disabled={sendingTest || !testEmail.trim()}
                                                className="shrink-0"
                                            >
                                                {sendingTest ? (
                                                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                                                ) : (
                                                    <SendHorizonal className="mr-1.5 h-4 w-4" />
                                                )}
                                                {sendingTest ? 'Enviando...' : 'Enviar prueba'}
                                            </Button>
                                        </div>
                                        {profileData.email && (
                                            <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                                                <Mail className="h-3.5 w-3.5 shrink-0" />
                                                Correo configurado de la empresa:{" "}
                                                <span className="font-medium text-foreground">{profileData.email}</span>
                                            </p>
                                        )}
                                    </form>
                                </CardContent>
                            </Card>
                        </>
                    )}

                    {/* SECTION 3: SECURITY */}
                    {activeSection === 'security' && (
                        <>
                            <Card className="overflow-hidden">
                                <CardHeader className="border-b bg-muted/20 pb-4">
                                    <CardTitle className="text-base font-semibold">
                                        Cambiar contraseña
                                    </CardTitle>
                                    <CardDescription className="text-xs">
                                        Actualiza la contraseña de tu cuenta actual. Recomendamos usar al menos 10 caracteres combinados.
                                    </CardDescription>
                                </CardHeader>
                                <CardContent className="p-6">
                                    <SecurityForm />
                                </CardContent>
                            </Card>

                            <Card className="overflow-hidden">
                                <CardHeader className="border-b bg-muted/20 pb-4">
                                    <CardTitle className="text-base font-semibold">
                                        Protección de sesión activa
                                    </CardTitle>
                                    <CardDescription className="text-xs">
                                        Medidas automáticas aplicadas a todos los portales del sistema.
                                    </CardDescription>
                                </CardHeader>
                                <CardContent className="p-6 divide-y text-xs">
                                    <div className="flex items-start gap-3 pb-3.5">
                                        <Clock className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                                        <div>
                                            <p className="font-medium text-foreground">
                                                Cierre por inactividad (30 minutos)
                                            </p>
                                            <p className="text-muted-foreground mt-0.5">
                                                La sesión se cierra automáticamente tras 30 minutos sin actividad, con aviso preventivo 2 minutos antes y sincronización entre pestañas.
                                            </p>
                                        </div>
                                    </div>
                                    <div className="flex items-start gap-3 pt-3.5">
                                        <ShieldCheck className="h-4 w-4 text-emerald-700 dark:text-emerald-400 mt-0.5 shrink-0" />
                                        <div>
                                            <p className="font-medium text-foreground">
                                                Rutas y acciones administrativas protegidas
                                            </p>
                                            <p className="text-muted-foreground mt-0.5">
                                                Todas las operaciones sensibles validan tu sesión y rol de administrador directamente en el servidor.
                                            </p>
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>
                        </>
                    )}
                </div>
            </div>
        </div>
    )
}
