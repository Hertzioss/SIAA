'use client'

import { useState, useMemo, useRef } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import {
    Plus,
    Pencil,
    Trash2,
    Mail,
    Loader2,
    Search,
    FileText,
    X,
} from "lucide-react"
import { toast } from "sonner"
import { useTemplates, NotificationTemplate } from "@/hooks/use-templates"
import { CreateNotificationDialog } from "@/components/notifications/create-notification-dialog"
import { useNotifications } from "@/hooks/use-notifications"
import { cn } from "@/lib/utils"

type TemplateType = 'info' | 'alert' | 'payment' | 'contract'
type TypeFilter = 'all' | TemplateType

const TEMPLATE_TAGS = [
    { tag: '{inquilino}', label: 'Inquilino' },
    { tag: '{propiedad}', label: 'Inmueble' },
    { tag: '{email}', label: 'Correo' },
    { tag: '{fecha}', label: 'Fecha actual' },
] as const

function getTemplateTypeLabel(type: string) {
    switch (type) {
        case 'alert': return 'Alerta'
        case 'payment': return 'Cobro / Pago'
        case 'contract': return 'Contrato'
        default: return 'Información'
    }
}

function getTemplateTypeBadgeClass(type: string) {
    switch (type) {
        case 'alert':
            return 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300'
        case 'payment':
            return 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
        case 'contract':
            return 'border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-300'
        default:
            return 'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-900/60 dark:bg-sky-950/40 dark:text-sky-300'
    }
}

/**
 * Página de gestión de plantillas de comunicación.
 * Permite crear, editar, eliminar y utilizar plantillas para correos y avisos.
 */
export default function CommunicationsPage() {
    const { templates, loading, createTemplate, updateTemplate, deleteTemplate } = useTemplates()
    const { createNotification } = useNotifications()
    const messageRef = useRef<HTMLTextAreaElement>(null)

    const [isDialogOpen, setIsDialogOpen] = useState(false)
    const [useDialogOpen, setUseDialogOpen] = useState(false)
    const [selectedTemplateForUse, setSelectedTemplateForUse] = useState<NotificationTemplate | null>(null)
    const [templateToDelete, setTemplateToDelete] = useState<NotificationTemplate | null>(null)

    const [isSubmitting, setIsSubmitting] = useState(false)
    const [searchTerm, setSearchTerm] = useState("")
    const [typeFilter, setTypeFilter] = useState<TypeFilter>('all')

    const [editingTemplate, setEditingTemplate] = useState<NotificationTemplate | null>(null)
    const [formData, setFormData] = useState<{
        name: string
        title: string
        message: string
        type: TemplateType
    }>({
        name: "",
        title: "",
        message: "",
        type: "info",
    })

    const resetForm = () => {
        setFormData({ name: "", title: "", message: "", type: "info" })
        setEditingTemplate(null)
    }

    const insertTag = (tag: string) => {
        const textarea = messageRef.current
        if (!textarea) {
            setFormData((prev) => ({ ...prev, message: prev.message + tag }))
            return
        }
        const start = textarea.selectionStart
        const end = textarea.selectionEnd
        setFormData((prev) => ({
            ...prev,
            message: prev.message.slice(0, start) + tag + prev.message.slice(end),
        }))
        window.setTimeout(() => {
            textarea.focus()
            textarea.setSelectionRange(start + tag.length, start + tag.length)
        }, 0)
    }

    const openCreateDialog = () => {
        resetForm()
        setIsDialogOpen(true)
    }

    const openEditDialog = (template: NotificationTemplate) => {
        setEditingTemplate(template)
        setFormData({
            name: template.name,
            title: template.title,
            message: template.message,
            type: template.type,
        })
        setIsDialogOpen(true)
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        setIsSubmitting(true)
        try {
            if (editingTemplate) {
                await updateTemplate(editingTemplate.id, formData)
                toast.success("Plantilla actualizada.")
            } else {
                await createTemplate(formData)
                toast.success("Plantilla creada.")
            }
            setIsDialogOpen(false)
            resetForm()
        } catch {
            toast.error("Ocurrió un error al guardar la plantilla.")
        } finally {
            setIsSubmitting(false)
        }
    }

    const handleConfirmDelete = async () => {
        if (!templateToDelete) return
        try {
            await deleteTemplate(templateToDelete.id)
            toast.success("Plantilla eliminada.")
        } catch {
            toast.error("No se pudo eliminar la plantilla.")
        } finally {
            setTemplateToDelete(null)
        }
    }

    const typeCounts = useMemo(() => {
        return {
            all: templates.length,
            info: templates.filter((t) => t.type === 'info').length,
            alert: templates.filter((t) => t.type === 'alert').length,
            payment: templates.filter((t) => t.type === 'payment').length,
            contract: templates.filter((t) => t.type === 'contract').length,
        }
    }, [templates])

    const filteredTemplates = useMemo(() => {
        const q = searchTerm.trim().toLowerCase()
        return templates.filter((t) => {
            const matchesType = typeFilter === 'all' || t.type === typeFilter
            const matchesSearch =
                !q ||
                t.name.toLowerCase().includes(q) ||
                t.title.toLowerCase().includes(q) ||
                t.message.toLowerCase().includes(q)
            return matchesType && matchesSearch
        })
    }, [templates, typeFilter, searchTerm])

    const hasActiveFilters = Boolean(searchTerm || typeFilter !== 'all')

    return (
        <div className="container mx-auto p-4 sm:p-6 space-y-6">
            {/* Header Row */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="space-y-1">
                    <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
                        Comunicaciones
                    </h1>
                    <p className="text-sm text-muted-foreground">
                        Plantillas reutilizables con variables dinámicas para avisos y correos.
                    </p>
                </div>

                <Button size="sm" onClick={openCreateDialog}>
                    <Plus className="mr-1.5 h-4 w-4" />
                    Nueva plantilla
                </Button>
            </div>

            {/* Unified Filter Bar */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    {(
                        [
                            { id: 'all', label: 'Todas', count: typeCounts.all },
                            { id: 'info', label: 'Información', count: typeCounts.info },
                            { id: 'payment', label: 'Cobro / Pago', count: typeCounts.payment },
                            { id: 'alert', label: 'Alertas', count: typeCounts.alert },
                            { id: 'contract', label: 'Contratos', count: typeCounts.contract },
                        ] as const
                    ).map((pill) => {
                        const isActive = typeFilter === pill.id
                        return (
                            <button
                                key={pill.id}
                                type="button"
                                onClick={() => setTypeFilter(pill.id)}
                                className={cn(
                                    "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-medium transition-colors tabular-nums",
                                    isActive
                                        ? "bg-foreground text-background border-foreground"
                                        : "bg-background text-muted-foreground hover:text-foreground"
                                )}
                            >
                                <span>{pill.label}</span>
                                <span
                                    className={cn(
                                        "rounded-full px-1.5 text-[11px]",
                                        isActive
                                            ? "bg-background/20 text-background"
                                            : "bg-muted text-muted-foreground"
                                    )}
                                >
                                    {pill.count}
                                </span>
                            </button>
                        )
                    })}
                </div>

                <div className="relative w-full lg:w-72">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                        placeholder="Buscar plantilla, asunto o texto..."
                        className="h-9 pl-8 pr-8 text-sm"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                    {searchTerm && (
                        <button
                            type="button"
                            onClick={() => setSearchTerm("")}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                            aria-label="Limpiar búsqueda"
                        >
                            <X className="h-3.5 w-3.5" />
                        </button>
                    )}
                </div>
            </div>

            {/* Templates Grid */}
            {loading ? (
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 animate-pulse">
                    {Array.from({ length: 6 }).map((_, i) => (
                        <div key={i} className="rounded-xl border bg-card p-5 space-y-3">
                            <div className="h-5 w-20 rounded-full bg-muted" />
                            <div className="h-4 w-44 rounded bg-muted" />
                            <div className="h-3 w-full rounded bg-muted" />
                            <div className="h-3 w-4/5 rounded bg-muted" />
                            <div className="pt-3 border-t">
                                <div className="h-8 w-full rounded bg-muted" />
                            </div>
                        </div>
                    ))}
                </div>
            ) : filteredTemplates.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border bg-card py-16 px-4 text-center">
                    <FileText className="h-8 w-8 mb-2.5 text-muted-foreground/40" />
                    <p className="text-sm font-medium text-foreground">
                        {hasActiveFilters
                            ? "Sin plantillas para los filtros aplicados"
                            : "Aún no tienes plantillas guardadas"}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1 max-w-sm">
                        {hasActiveFilters
                            ? "Prueba con otro término de búsqueda o cambia el tipo de plantilla."
                            : "Crea plantillas para recordatorios de pago, avisos de mantenimiento o vencimientos."}
                    </p>
                    {hasActiveFilters ? (
                        <Button
                            variant="outline"
                            size="sm"
                            className="mt-4"
                            onClick={() => {
                                setSearchTerm("")
                                setTypeFilter('all')
                            }}
                        >
                            Limpiar filtros
                        </Button>
                    ) : (
                        <Button size="sm" className="mt-4" onClick={openCreateDialog}>
                            <Plus className="mr-1.5 h-4 w-4" />
                            Nueva plantilla
                        </Button>
                    )}
                </div>
            ) : (
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {filteredTemplates.map((template) => (
                        <div
                            key={template.id}
                            className="flex flex-col justify-between rounded-xl border bg-card p-5 transition-colors hover:border-foreground/25"
                        >
                            <div className="space-y-3">
                                <div className="flex items-start justify-between gap-2">
                                    <Badge
                                        variant="outline"
                                        className={cn(
                                            "font-medium text-[11px]",
                                            getTemplateTypeBadgeClass(template.type)
                                        )}
                                    >
                                        {getTemplateTypeLabel(template.type)}
                                    </Badge>
                                    <div className="flex items-center gap-0.5 -mt-1 -mr-1">
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            className="h-8 w-8 text-muted-foreground hover:text-foreground"
                                            onClick={() => openEditDialog(template)}
                                            title="Editar plantilla"
                                            aria-label="Editar plantilla"
                                        >
                                            <Pencil className="h-3.5 w-3.5" />
                                        </Button>
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            className="h-8 w-8 text-muted-foreground hover:text-destructive"
                                            onClick={() => setTemplateToDelete(template)}
                                            title="Eliminar plantilla"
                                            aria-label="Eliminar plantilla"
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </Button>
                                    </div>
                                </div>

                                <div className="space-y-1">
                                    <h2 className="font-semibold text-base tracking-tight text-foreground leading-snug">
                                        {template.name}
                                    </h2>
                                    <p className="text-xs font-medium text-muted-foreground truncate" title={template.title}>
                                        Asunto: {template.title}
                                    </p>
                                </div>

                                <p className="text-xs text-muted-foreground leading-relaxed line-clamp-3 whitespace-pre-wrap">
                                    {template.message}
                                </p>
                            </div>

                            <div className="mt-5 pt-3 border-t">
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="w-full"
                                    onClick={() => {
                                        setSelectedTemplateForUse(template)
                                        setUseDialogOpen(true)
                                    }}
                                >
                                    <Mail className="mr-1.5 h-3.5 w-3.5" />
                                    Usar plantilla
                                </Button>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Create / Edit Template Dialog */}
            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                <DialogContent className="sm:max-w-[560px] p-0 gap-0 overflow-hidden">
                    <DialogHeader className="px-6 pt-5 pb-4 border-b">
                        <DialogTitle className="text-lg font-semibold tracking-tight">
                            {editingTemplate ? "Editar plantilla" : "Nueva plantilla de comunicación"}
                        </DialogTitle>
                        <DialogDescription className="text-xs">
                            Define el asunto y contenido base reutilizable para avisos o correos.
                        </DialogDescription>
                    </DialogHeader>

                    <form onSubmit={handleSubmit}>
                        <div className="px-6 py-5 space-y-4 max-h-[70vh] overflow-y-auto">
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                                <div className="sm:col-span-7 space-y-1.5">
                                    <Label htmlFor="tpl-name" className="text-xs font-medium text-muted-foreground">
                                        Nombre interno
                                    </Label>
                                    <Input
                                        id="tpl-name"
                                        placeholder="Ej. Recordatorio de pago"
                                        value={formData.name}
                                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                        required
                                    />
                                </div>

                                <div className="sm:col-span-5 space-y-1.5">
                                    <Label htmlFor="tpl-type" className="text-xs font-medium text-muted-foreground">
                                        Tipo
                                    </Label>
                                    <Select
                                        value={formData.type}
                                        onValueChange={(v) => setFormData({ ...formData, type: v as TemplateType })}
                                    >
                                        <SelectTrigger id="tpl-type">
                                            <SelectValue placeholder="Seleccione tipo" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="info">Información</SelectItem>
                                            <SelectItem value="payment">Cobro / Pago</SelectItem>
                                            <SelectItem value="alert">Alerta / Urgente</SelectItem>
                                            <SelectItem value="contract">Contrato</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="tpl-title" className="text-xs font-medium text-muted-foreground">
                                    Asunto / Título público
                                </Label>
                                <Input
                                    id="tpl-title"
                                    placeholder="Ej. Aviso de vencimiento de canon"
                                    value={formData.title}
                                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                                    required
                                />
                            </div>

                            <div className="space-y-1.5">
                                <div className="flex items-center justify-between gap-2">
                                    <Label htmlFor="tpl-message" className="text-xs font-medium text-muted-foreground">
                                        Contenido del mensaje
                                    </Label>
                                    <span className="text-[11px] text-muted-foreground">
                                        Haz clic en una variable para insertarla
                                    </span>
                                </div>

                                <div className="flex flex-wrap gap-1.5 pb-1">
                                    {TEMPLATE_TAGS.map(({ tag, label }) => (
                                        <button
                                            key={tag}
                                            type="button"
                                            onClick={() => insertTag(tag)}
                                            className="inline-flex items-center gap-1.5 rounded-full border bg-muted/40 hover:bg-muted px-2.5 py-0.5 text-xs transition-colors"
                                            title={`Insertar ${tag}`}
                                        >
                                            <code className="font-mono text-[11px] font-semibold text-foreground">
                                                {tag}
                                            </code>
                                            <span className="text-[11px] text-muted-foreground">{label}</span>
                                        </button>
                                    ))}
                                </div>

                                <Textarea
                                    id="tpl-message"
                                    ref={messageRef}
                                    placeholder="Estimado(a) {inquilino}, le recordamos..."
                                    className="min-h-[160px] text-sm leading-relaxed"
                                    value={formData.message}
                                    onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                                    required
                                />
                            </div>
                        </div>

                        <DialogFooter className="px-6 py-4 border-t bg-muted/20 gap-2 sm:gap-2">
                            <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                                Cancelar
                            </Button>
                            <Button type="submit" disabled={isSubmitting}>
                                {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                {editingTemplate ? "Guardar cambios" : "Crear plantilla"}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Use / Send Template Dialog (keeps all existing safety guardrails) */}
            <CreateNotificationDialog
                open={useDialogOpen}
                onOpenChange={setUseDialogOpen}
                onSubmit={createNotification}
                initialData={
                    selectedTemplateForUse
                        ? {
                              title: selectedTemplateForUse.title,
                              message: selectedTemplateForUse.message,
                              type: selectedTemplateForUse.type,
                          }
                        : undefined
                }
            />

            {/* Delete Confirmation */}
            <AlertDialog
                open={Boolean(templateToDelete)}
                onOpenChange={(open) => !open && setTemplateToDelete(null)}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Eliminar plantilla</AlertDialogTitle>
                        <AlertDialogDescription>
                            Se eliminará permanentemente la plantilla
                            {templateToDelete?.name ? ` "${templateToDelete.name}"` : ''}. Esta acción no se puede deshacer.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={handleConfirmDelete}
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        >
                            Eliminar plantilla
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    )
}
