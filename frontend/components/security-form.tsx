'use client'

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Loader2, Eye, EyeOff, KeyRound, Check } from "lucide-react"
import { toast } from "sonner"
import { supabase } from "@/lib/supabase"
import { generatePassword } from "@/lib/utils-password"
import { cn } from "@/lib/utils"

function getPasswordStrength(pwd: string): { score: number; label: string; colorClass: string } {
    if (!pwd) return { score: 0, label: '', colorClass: '' }
    let score = 0
    if (pwd.length >= 6) score += 1
    if (pwd.length >= 10) score += 1
    if (/[A-Z]/.test(pwd) && /[a-z]/.test(pwd)) score += 1
    if (/\d/.test(pwd) && /[^A-Za-z0-9]/.test(pwd)) score += 1

    if (score <= 1) return { score: 1, label: 'Débil', colorClass: 'bg-rose-500' }
    if (score === 2) return { score: 2, label: 'Aceptable', colorClass: 'bg-amber-500' }
    if (score === 3) return { score: 3, label: 'Buena', colorClass: 'bg-sky-500' }
    return { score: 4, label: 'Segura', colorClass: 'bg-emerald-500' }
}

export function SecurityForm() {
    const [password, setPassword] = useState("")
    const [confirmPassword, setConfirmPassword] = useState("")
    const [isLoading, setIsLoading] = useState(false)
    const [showPassword, setShowPassword] = useState(false)
    const [showConfirm, setShowConfirm] = useState(false)

    const strength = getPasswordStrength(password)
    const passwordsMatch = Boolean(password && confirmPassword && password === confirmPassword)
    const hasMismatch = Boolean(confirmPassword && password !== confirmPassword)

    const handleGenerate = () => {
        const pwd = generatePassword(12)
        setPassword(pwd)
        setConfirmPassword(pwd)
        setShowPassword(true)
        setShowConfirm(true)
    }

    const handleUpdatePassword = async (e: React.FormEvent) => {
        e.preventDefault()

        if (password.length < 6) {
            toast.error("La contraseña debe tener al menos 6 caracteres.")
            return
        }

        if (password !== confirmPassword) {
            toast.error("Las contraseñas no coinciden.")
            return
        }

        setIsLoading(true)
        try {
            const { error } = await supabase.auth.updateUser({ password })
            if (error) throw error

            toast.success("Contraseña actualizada correctamente.")
            setPassword("")
            setConfirmPassword("")
            setShowPassword(false)
            setShowConfirm(false)
        } catch (err: unknown) {
            console.error("Error updating password:", err)
            const message = err instanceof Error ? err.message : "Error desconocido"
            toast.error("No se pudo actualizar la contraseña: " + message)
        } finally {
            setIsLoading(false)
        }
    }

    return (
        <form onSubmit={handleUpdatePassword} className="space-y-4 max-w-md">
            <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                    <Label htmlFor="new-password" className="text-xs font-medium text-muted-foreground">
                        Nueva contraseña
                    </Label>
                    <button
                        type="button"
                        onClick={handleGenerate}
                        disabled={isLoading}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors"
                    >
                        <KeyRound className="h-3 w-3" />
                        Generar segura
                    </button>
                </div>
                <div className="relative">
                    <Input
                        id="new-password"
                        type={showPassword ? "text" : "password"}
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Mínimo 6 caracteres"
                        className="pr-10"
                        disabled={isLoading}
                    />
                    <button
                        type="button"
                        className="absolute right-0 top-0 flex h-9 w-9 items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                    >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                </div>

                {password && (
                    <div className="space-y-1 pt-1">
                        <div className="grid grid-cols-4 gap-1">
                            {[1, 2, 3, 4].map((level) => (
                                <div
                                    key={level}
                                    className={cn(
                                        "h-1 rounded-full transition-colors",
                                        level <= strength.score ? strength.colorClass : "bg-muted"
                                    )}
                                />
                            ))}
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                            Seguridad: <span className="font-medium text-foreground">{strength.label}</span>
                        </p>
                    </div>
                )}
            </div>

            <div className="space-y-1.5">
                <Label htmlFor="confirm-password" className="text-xs font-medium text-muted-foreground">
                    Confirmar nueva contraseña
                </Label>
                <div className="relative">
                    <Input
                        id="confirm-password"
                        type={showConfirm ? "text" : "password"}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Repite la nueva contraseña"
                        className="pr-10"
                        disabled={isLoading}
                    />
                    <button
                        type="button"
                        className="absolute right-0 top-0 flex h-9 w-9 items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
                        onClick={() => setShowConfirm((prev) => !prev)}
                        aria-label={showConfirm ? "Ocultar confirmación" : "Mostrar confirmación"}
                    >
                        {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                </div>

                {hasMismatch && (
                    <p className="text-xs text-destructive">Las contraseñas no coinciden.</p>
                )}
                {passwordsMatch && (
                    <p className="text-xs text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                        <Check className="h-3.5 w-3.5" />
                        Las contraseñas coinciden.
                    </p>
                )}
            </div>

            <div className="pt-1">
                <Button
                    type="submit"
                    disabled={isLoading || password.length < 6 || password !== confirmPassword}
                >
                    {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Actualizar contraseña
                </Button>
            </div>
        </form>
    )
}
