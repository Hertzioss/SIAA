'use client'

import { useEffect, useState } from "react"
import { useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import {
    Form,
    FormControl,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Loader2, Eye, EyeOff, KeyRound } from "lucide-react"
import { User } from "@/hooks/use-users"
import { getUnlinkedTenants } from "@/actions/users"
import { getAccessToken } from "@/lib/auth-fetch"
import { generatePassword } from "@/lib/utils-password"

const userSchema = z.object({
    fullName: z.string().min(2, "El nombre debe tener al menos 2 caracteres"),
    email: z.string().email("Correo electrónico inválido"),
    role: z.enum(["admin", "operator", "tenant", "owner"]),
    password: z
        .string()
        .min(6, "La contraseña debe tener al menos 6 caracteres")
        .optional()
        .or(z.literal('')),
    tenantId: z.string().optional(),
})

type UserFormValues = z.infer<typeof userSchema>

interface UserDialogProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    user?: User
    mode: "create" | "edit"
    onSubmit: (data: UserFormValues) => Promise<void>
}

/**
 * Diálogo para crear o editar usuarios del sistema.
 * Incluye generador seguro de contraseñas y visualización correcta del rol en modo edición.
 */
export function UserDialog({ open, onOpenChange, user, mode, onSubmit }: UserDialogProps) {
    const [unlinkedTenants, setUnlinkedTenants] = useState<{ id: string; name: string; doc_id: string }[]>([])
    const [showPassword, setShowPassword] = useState(false)

    const form = useForm<UserFormValues>({
        resolver: zodResolver(userSchema),
        defaultValues: {
            fullName: "",
            email: "",
            role: "operator",
            password: "",
            tenantId: "none",
        },
    })

    const selectedRole = useWatch({ control: form.control, name: "role" })

    useEffect(() => {
        if (open && mode === 'create') {
            getAccessToken().then((token) =>
                getUnlinkedTenants(token).then((res) => {
                    if (res.success && res.data) {
                        setUnlinkedTenants(res.data)
                    }
                })
            )
        }
    }, [open, mode])

    useEffect(() => {
        if (!open) return
        if (mode === 'edit' && user) {
            form.reset({
                fullName: user.full_name,
                email: user.email,
                role: user.role,
                password: "",
            })
        } else {
            form.reset({
                fullName: "",
                email: "",
                role: "operator",
                password: "",
                tenantId: undefined,
            })
        }
    }, [mode, user, form, open])

    const handleDialogOpenChange = (nextOpen: boolean) => {
        if (!nextOpen) {
            setShowPassword(false)
        }
        onOpenChange(nextOpen)
    }

    const handleSubmit = async (data: UserFormValues) => {
        if (data.tenantId === "none") {
            data.tenantId = undefined
        }
        await onSubmit(data)
    }

    const handleGeneratePassword = () => {
        const pwd = generatePassword(12)
        form.setValue("password", pwd, { shouldValidate: true, shouldDirty: true })
        setShowPassword(true)
    }

    const handleTenantSelect = (tenantId: string) => {
        form.setValue("tenantId", tenantId)
        const selected = unlinkedTenants.find((t) => t.id === tenantId)
        if (selected) {
            form.setValue("fullName", selected.name)
        }
    }

    const { isSubmitting } = form.formState
    const isSystemUser = Boolean(user && ['admin', 'operator'].includes(user.role))
    const canEditRole = mode === 'create' || isSystemUser

    return (
        <Dialog open={open} onOpenChange={handleDialogOpenChange}>
            <DialogContent className="sm:max-w-[480px] p-0 gap-0 overflow-hidden">
                <DialogHeader className="px-6 pt-5 pb-4 border-b">
                    <DialogTitle className="text-lg font-semibold tracking-tight">
                        {mode === 'create' ? 'Registrar usuario' : 'Editar usuario'}
                    </DialogTitle>
                    <DialogDescription className="text-xs">
                        {mode === 'create'
                            ? 'Crea una cuenta de acceso para un administrador u operador.'
                            : 'Actualiza el rol o restablece la contraseña de esta cuenta.'}
                    </DialogDescription>
                </DialogHeader>

                <Form {...form}>
                    <form onSubmit={form.handleSubmit(handleSubmit)}>
                        <div className="px-6 py-5 space-y-4 max-h-[70vh] overflow-y-auto">
                            {mode === 'create' && selectedRole === 'tenant' && (
                                <FormField
                                    control={form.control}
                                    name="tenantId"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel className="text-xs font-medium text-muted-foreground">
                                                Vincular con inquilino existente (opcional)
                                            </FormLabel>
                                            <Select onValueChange={handleTenantSelect} value={field.value}>
                                                <FormControl>
                                                    <SelectTrigger>
                                                        <SelectValue placeholder="Seleccione un inquilino" />
                                                    </SelectTrigger>
                                                </FormControl>
                                                <SelectContent>
                                                    <SelectItem value="none">Ninguno (crear solo usuario)</SelectItem>
                                                    {unlinkedTenants.map((t) => (
                                                        <SelectItem key={t.id} value={t.id}>
                                                            {t.name} ({t.doc_id})
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                            )}

                            <FormField
                                control={form.control}
                                name="fullName"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-xs font-medium text-muted-foreground">
                                            Nombre completo
                                        </FormLabel>
                                        <FormControl>
                                            <Input
                                                placeholder="Ej. María González"
                                                {...field}
                                                disabled={mode === 'edit'}
                                            />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />

                            <FormField
                                control={form.control}
                                name="email"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-xs font-medium text-muted-foreground">
                                            Correo electrónico
                                        </FormLabel>
                                        <FormControl>
                                            <Input
                                                placeholder="nombre@empresa.com"
                                                type="email"
                                                {...field}
                                                disabled={mode === 'edit'}
                                            />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />

                            <FormField
                                control={form.control}
                                name="role"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-xs font-medium text-muted-foreground">
                                            Rol
                                        </FormLabel>
                                        <Select
                                            onValueChange={field.onChange}
                                            value={field.value}
                                            disabled={!canEditRole}
                                        >
                                            <FormControl>
                                                <SelectTrigger>
                                                    <SelectValue placeholder="Seleccione un rol" />
                                                </SelectTrigger>
                                            </FormControl>
                                            <SelectContent>
                                                <SelectItem value="admin">Administrador</SelectItem>
                                                <SelectItem value="operator">Operador</SelectItem>
                                                {mode === 'edit' && user?.role === 'owner' && (
                                                    <SelectItem value="owner">Propietario</SelectItem>
                                                )}
                                                {mode === 'edit' && user?.role === 'tenant' && (
                                                    <SelectItem value="tenant">Inquilino</SelectItem>
                                                )}
                                            </SelectContent>
                                        </Select>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />

                            <FormField
                                control={form.control}
                                name="password"
                                render={({ field }) => (
                                    <FormItem>
                                        <div className="flex items-center justify-between">
                                            <FormLabel className="text-xs font-medium text-muted-foreground">
                                                {mode === 'create' ? 'Contraseña' : 'Nueva contraseña (opcional)'}
                                            </FormLabel>
                                            <button
                                                type="button"
                                                onClick={handleGeneratePassword}
                                                className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors"
                                            >
                                                <KeyRound className="h-3 w-3" />
                                                Generar segura
                                            </button>
                                        </div>
                                        <FormControl>
                                            <div className="relative">
                                                <Input
                                                    type={showPassword ? "text" : "password"}
                                                    placeholder={
                                                        mode === 'create'
                                                            ? "Mínimo 6 caracteres"
                                                            : "Dejar en blanco para mantener la actual"
                                                    }
                                                    className="pr-10"
                                                    {...field}
                                                />
                                                <button
                                                    type="button"
                                                    className="absolute right-0 top-0 flex h-9 w-9 items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
                                                    onClick={() => setShowPassword((prev) => !prev)}
                                                    aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                                                >
                                                    {showPassword ? (
                                                        <EyeOff className="h-4 w-4" />
                                                    ) : (
                                                        <Eye className="h-4 w-4" />
                                                    )}
                                                </button>
                                            </div>
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                        </div>

                        <DialogFooter className="px-6 py-4 border-t bg-muted/20 gap-2 sm:gap-2">
                            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                                Cancelar
                            </Button>
                            <Button type="submit" disabled={isSubmitting}>
                                {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                {mode === 'create' ? 'Registrar usuario' : 'Guardar cambios'}
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    )
}
