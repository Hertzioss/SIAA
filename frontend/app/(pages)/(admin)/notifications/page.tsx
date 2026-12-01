'use client'

import { useState, useMemo } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
    Mail,
    CheckCircle2,
    Check,
    Trash2,
    Bell,
    Search,
    ChevronLeft,
    ChevronRight,
    X,
} from "lucide-react"
import { useNotifications, Notification } from "@/hooks/use-notifications"
import { format } from "date-fns"
import { es } from "date-fns/locale"
import { CreateNotificationDialog } from "@/components/notifications/create-notification-dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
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
import { cn } from "@/lib/utils"

type NotificationFilter = 'all' | 'unread' | 'payment' | 'alert' | 'info'

function getTypeLabel(type: string) {
    switch (type) {
        case 'payment': return 'Pago'
        case 'alert': return 'Alerta'
        case 'contract': return 'Contrato'
        default: return 'Información'
    }
}

function getTypeBadgeClass(type: string) {
    switch (type) {
        case 'payment':
            return 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
        case 'alert':
            return 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300'
        case 'contract':
            return 'border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-300'
        default:
            return 'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-900/60 dark:bg-sky-950/40 dark:text-sky-300'
    }
}

function formatNotificationDate(dateString?: string | null) {
    if (!dateString) return '-'
    const date = new Date(dateString)
    if (Number.isNaN(date.getTime())) return dateString
    return format(date, "dd/MM/yyyy hh:mm a", { locale: es })
}

/**
 * Página de gestión de notificaciones.
 * Muestra el historial de notificaciones del sistema y permite a los administradores
 * filtrar, marcar como leídas, eliminar y redactar nuevos comunicados.
 */
export default function NotificationsPage() {
    const {
        notifications,
        loading,
        unreadCount,
        markAsRead,
        markAllAsRead,
        deleteNotification,
        createNotification,
        page,
        setPage,
        pageSize,
        setPageSize,
        totalCount,
    } = useNotifications()

    const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false)
    const [activeFilter, setActiveFilter] = useState<NotificationFilter>('all')
    const [searchTerm, setSearchTerm] = useState("")
    const [notificationToDelete, setNotificationToDelete] = useState<Notification | null>(null)

    const counts = useMemo(() => {
        return {
            all: notifications.length,
            unread: notifications.filter((n) => !n.is_read).length,
            payment: notifications.filter((n) => n.type === 'payment').length,
            alert: notifications.filter((n) => n.type === 'alert').length,
            info: notifications.filter((n) => n.type !== 'payment' && n.type !== 'alert').length,
        }
    }, [notifications])

    const filteredNotifications = useMemo(() => {
        const q = searchTerm.trim().toLowerCase()
        return notifications.filter((n) => {
            const matchesFilter =
                activeFilter === 'all' ||
                (activeFilter === 'unread' && !n.is_read) ||
                (activeFilter === 'payment' && n.type === 'payment') ||
                (activeFilter === 'alert' && n.type === 'alert') ||
                (activeFilter === 'info' && n.type !== 'payment' && n.type !== 'alert')

            const matchesSearch =
                !q ||
                n.title?.toLowerCase().includes(q) ||
                n.message?.toLowerCase().includes(q) ||
                n.tenant_email?.toLowerCase().includes(q)

            return matchesFilter && matchesSearch
        })
    }, [notifications, activeFilter, searchTerm])

    const totalPages = Math.max(1, Math.ceil(totalCount / pageSize))
    const startIdx = (page - 1) * pageSize
    const hasLocalFilters = Boolean(searchTerm || activeFilter !== 'all')

    const handleConfirmDelete = async () => {
        if (!notificationToDelete) return
        await deleteNotification(notificationToDelete.id)
        setNotificationToDelete(null)
    }

    return (
        <div className="container mx-auto p-4 sm:p-6 space-y-6">
            {/* Header Row */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="space-y-1">
                    <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
                        Notificaciones
                    </h1>
                    <p className="text-sm text-muted-foreground">
                        Centro de alertas, avisos de pagos y comunicados enviados.
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {unreadCount > 0 && (
                        <Button variant="outline" size="sm" onClick={markAllAsRead}>
                            <CheckCircle2 className="mr-1.5 h-4 w-4" />
                            Marcar todas leídas
                        </Button>
                    )}
                    <Button size="sm" onClick={() => setIsCreateDialogOpen(true)}>
                        <Mail className="mr-1.5 h-4 w-4" />
                        Redactar comunicado
                    </Button>
                </div>
            </div>

            {/* Divided Summary Strip */}
            <div className="rounded-xl border bg-card grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x-0 sm:divide-x">
                <div className="p-4">
                    <p className="text-xs text-muted-foreground">Total en historial</p>
                    <p className="mt-1 text-xl font-semibold tracking-tight tabular-nums">
                        {totalCount}
                    </p>
                </div>
                <div className="p-4 border-l sm:border-l">
                    <p className="text-xs text-muted-foreground">Sin leer</p>
                    <p
                        className={cn(
                            "mt-1 text-xl font-semibold tracking-tight tabular-nums",
                            unreadCount > 0 && "text-blue-700 dark:text-blue-400"
                        )}
                    >
                        {unreadCount}
                    </p>
                </div>
                <div className="p-4">
                    <p className="text-xs text-muted-foreground">Avisos de pago (página)</p>
                    <p className="mt-1 text-xl font-semibold tracking-tight tabular-nums">
                        {counts.payment}
                    </p>
                </div>
                <div className="p-4 border-l sm:border-l">
                    <p className="text-xs text-muted-foreground">Alertas (página)</p>
                    <p
                        className={cn(
                            "mt-1 text-xl font-semibold tracking-tight tabular-nums",
                            counts.alert > 0 && "text-rose-700 dark:text-rose-400"
                        )}
                    >
                        {counts.alert}
                    </p>
                </div>
            </div>

            {/* Unified Filter Bar */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    {(
                        [
                            { id: 'all', label: 'Todas', count: counts.all },
                            { id: 'unread', label: 'Sin leer', count: counts.unread },
                            { id: 'payment', label: 'Pagos', count: counts.payment },
                            { id: 'alert', label: 'Alertas', count: counts.alert },
                            { id: 'info', label: 'Información', count: counts.info },
                        ] as const
                    ).map((pill) => {
                        const isActive = activeFilter === pill.id
                        return (
                            <button
                                key={pill.id}
                                type="button"
                                onClick={() => setActiveFilter(pill.id)}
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
                        placeholder="Buscar asunto, mensaje o correo..."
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

            {/* Notifications Table */}
            <Card>
                <CardContent className="p-0">
                    {loading ? (
                        <div className="divide-y p-4 space-y-3 animate-pulse">
                            {Array.from({ length: 6 }).map((_, i) => (
                                <div key={i} className="pt-3 first:pt-0 flex items-center justify-between gap-4">
                                    <div className="space-y-1.5 flex-1">
                                        <div className="h-4 w-48 rounded bg-muted" />
                                        <div className="h-3 w-80 max-w-full rounded bg-muted" />
                                    </div>
                                    <div className="h-5 w-24 rounded bg-muted" />
                                </div>
                            ))}
                        </div>
                    ) : filteredNotifications.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-14 px-4 text-center">
                            <Bell className="h-8 w-8 mb-2.5 text-muted-foreground/40" />
                            <p className="text-sm font-medium text-foreground">
                                {hasLocalFilters
                                    ? "Sin notificaciones para este filtro"
                                    : "No hay notificaciones registradas"}
                            </p>
                            <p className="text-xs text-muted-foreground mt-1 max-w-sm">
                                {hasLocalFilters
                                    ? "Ajusta la búsqueda o cambia el filtro para ver otras notificaciones."
                                    : "Aquí aparecerán alertas de pagos, avisos del sistema y comunicados enviados."}
                            </p>
                            {hasLocalFilters && (
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="mt-4"
                                    onClick={() => {
                                        setActiveFilter('all')
                                        setSearchTerm("")
                                    }}
                                >
                                    Limpiar filtros
                                </Button>
                            )}
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <Table>
                                <TableHeader>
                                    <TableRow className="hover:bg-transparent">
                                        <TableHead className="w-[240px]">Asunto</TableHead>
                                        <TableHead>Mensaje</TableHead>
                                        <TableHead className="w-[115px]">Tipo</TableHead>
                                        <TableHead className="w-[160px]">Fecha</TableHead>
                                        <TableHead className="text-right w-[96px]">Acciones</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {filteredNotifications.map((notification) => {
                                        const isUnread = !notification.is_read
                                        return (
                                            <TableRow
                                                key={notification.id}
                                                className={cn(isUnread && "bg-blue-50/40 dark:bg-blue-950/20")}
                                            >
                                                <TableCell className="align-top">
                                                    <div className="flex items-start gap-2">
                                                        <span
                                                            className={cn(
                                                                "mt-1.5 h-2 w-2 rounded-full shrink-0",
                                                                isUnread ? "bg-blue-600" : "bg-transparent"
                                                            )}
                                                            aria-hidden="true"
                                                        />
                                                        <div className="min-w-0">
                                                            <p
                                                                className={cn(
                                                                    "text-sm leading-snug",
                                                                    isUnread ? "font-semibold text-foreground" : "font-medium text-foreground/90"
                                                                )}
                                                            >
                                                                {notification.title}
                                                            </p>
                                                            {isUnread && (
                                                                <span className="text-[11px] text-blue-700 dark:text-blue-400 font-medium">
                                                                    Sin leer
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </TableCell>
                                                <TableCell className="align-top max-w-[440px]">
                                                    <p className="text-sm text-muted-foreground whitespace-pre-wrap leading-relaxed">
                                                        {notification.message}
                                                    </p>
                                                    {notification.tenant_email && (
                                                        <div className="flex items-center gap-1.5 mt-1.5 text-xs text-muted-foreground">
                                                            <Mail className="h-3 w-3 shrink-0" />
                                                            <span className="truncate">{notification.tenant_email}</span>
                                                        </div>
                                                    )}
                                                </TableCell>
                                                <TableCell className="align-top">
                                                    <Badge
                                                        variant="outline"
                                                        className={cn(
                                                            "font-medium text-[11px]",
                                                            getTypeBadgeClass(notification.type)
                                                        )}
                                                    >
                                                        {getTypeLabel(notification.type)}
                                                    </Badge>
                                                </TableCell>
                                                <TableCell className="align-top text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                                                    {formatNotificationDate(notification.created_at)}
                                                </TableCell>
                                                <TableCell className="align-top text-right">
                                                    <div className="flex justify-end gap-1">
                                                        {isUnread && (
                                                            <Button
                                                                variant="ghost"
                                                                size="icon"
                                                                className="h-8 w-8 text-muted-foreground hover:text-foreground"
                                                                onClick={() => markAsRead(notification.id)}
                                                                title="Marcar como leída"
                                                                aria-label="Marcar como leída"
                                                            >
                                                                <Check className="h-4 w-4" />
                                                            </Button>
                                                        )}
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            className="h-8 w-8 text-muted-foreground hover:text-destructive"
                                                            onClick={() => setNotificationToDelete(notification)}
                                                            title="Eliminar notificación"
                                                            aria-label="Eliminar notificación"
                                                        >
                                                            <Trash2 className="h-4 w-4" />
                                                        </Button>
                                                    </div>
                                                </TableCell>
                                            </TableRow>
                                        )
                                    })}
                                </TableBody>
                            </Table>
                        </div>
                    )}
                </CardContent>

                {totalCount > 0 && (
                    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 border-t text-xs text-muted-foreground">
                        <span className="tabular-nums">
                            Mostrando {startIdx + 1}–{Math.min(startIdx + pageSize, totalCount)} de {totalCount} registros
                        </span>

                        <div className="flex items-center gap-2">
                            <span className="hidden sm:inline">Filas:</span>
                            <Select
                                value={pageSize.toString()}
                                onValueChange={(v) => {
                                    setPageSize(Number(v))
                                    setPage(1)
                                }}
                            >
                                <SelectTrigger className="w-[70px] h-8 text-xs">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent side="top">
                                    {[10, 25, 50, 100].map((size) => (
                                        <SelectItem key={size} value={size.toString()}>
                                            {size}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>

                            <div className="flex items-center gap-1 ml-2">
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="h-8 px-2.5 text-xs"
                                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                                    disabled={page === 1 || loading}
                                >
                                    <ChevronLeft className="h-3.5 w-3.5 mr-1" />
                                    Anterior
                                </Button>
                                <span className="px-2 tabular-nums">
                                    {page} / {totalPages}
                                </span>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="h-8 px-2.5 text-xs"
                                    onClick={() => setPage((p) => p + 1)}
                                    disabled={page * pageSize >= totalCount || loading}
                                >
                                    Siguiente
                                    <ChevronRight className="h-3.5 w-3.5 ml-1" />
                                </Button>
                            </div>
                        </div>
                    </div>
                )}
            </Card>

            <CreateNotificationDialog
                open={isCreateDialogOpen}
                onOpenChange={setIsCreateDialogOpen}
                onSubmit={createNotification}
            />

            <AlertDialog
                open={Boolean(notificationToDelete)}
                onOpenChange={(open) => !open && setNotificationToDelete(null)}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Eliminar notificación</AlertDialogTitle>
                        <AlertDialogDescription>
                            Se eliminará permanentemente la notificación
                            {notificationToDelete?.title ? ` "${notificationToDelete.title}"` : ''}. Esta acción no se puede deshacer.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={handleConfirmDelete}
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        >
                            Eliminar notificación
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    )
}
