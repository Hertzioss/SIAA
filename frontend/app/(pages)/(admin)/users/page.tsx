'use client'

import { useState, useMemo } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import {
    Plus,
    Search,
    Mail,
    Trash2,
    Edit,
    Users,
    ChevronLeft,
    ChevronRight,
    X,
} from "lucide-react"
import { UserDialog } from "@/components/users/user-dialog"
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
import { useUsers, User } from "@/hooks/use-users"
import { cn } from "@/lib/utils"

type RoleFilter = 'all' | 'staff' | 'owner' | 'tenant'
type SortOption = 'created-desc' | 'name-asc' | 'last-signin-desc'

function getInitials(name?: string | null, email?: string | null) {
    const source = (name || email || 'U').trim()
    const parts = source.split(/\s+/).filter(Boolean)
    if (parts.length >= 2) {
        return (parts[0][0] + parts[1][0]).toUpperCase()
    }
    return source.slice(0, 2).toUpperCase()
}

function getRoleConfig(role: string) {
    switch (role) {
        case 'admin':
            return {
                label: 'Administrador',
                className: 'border-slate-300 bg-slate-900 text-white dark:border-slate-700 dark:bg-slate-100 dark:text-slate-900',
            }
        case 'operator':
            return {
                label: 'Operador',
                className: 'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-900/60 dark:bg-sky-950/40 dark:text-sky-300',
            }
        case 'owner':
            return {
                label: 'Propietario',
                className: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300',
            }
        case 'tenant':
            return {
                label: 'Inquilino',
                className: 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300',
            }
        default:
            return {
                label: role,
                className: 'border-border bg-muted text-muted-foreground',
            }
    }
}

function formatRegistrationDate(dateString?: string | null) {
    if (!dateString) return '-'
    const date = new Date(dateString)
    if (Number.isNaN(date.getTime())) return '-'
    return date.toLocaleDateString('es-VE', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
    })
}

function formatLastSignIn(dateString?: string | null) {
    if (!dateString) return null
    const date = new Date(dateString)
    if (Number.isNaN(date.getTime())) return null
    return date.toLocaleString('es-VE', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    })
}

/**
 * Página unificada de gestión de usuarios del sistema.
 * Permite filtrar por rol (equipo, propietarios, inquilinos), buscar, ordenar y administrar accesos.
 */
export default function UsersPage() {
    const { users, loading, addUser, updateUser, removeUser } = useUsers()

    const [isDialogOpen, setIsDialogOpen] = useState(false)
    const [dialogMode, setDialogMode] = useState<"create" | "edit">("create")
    const [selectedUser, setSelectedUser] = useState<User | undefined>(undefined)

    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false)
    const [userToDelete, setUserToDelete] = useState<{ id: string; name: string } | null>(null)

    const [searchTerm, setSearchTerm] = useState("")
    const [roleFilter, setRoleFilter] = useState<RoleFilter>("all")
    const [sortBy, setSortBy] = useState<SortOption>("created-desc")

    const [currentPage, setCurrentPage] = useState(1)
    const [itemsPerPage, setItemsPerPage] = useState(10)

    const roleCounts = useMemo(() => {
        const staff = users.filter((u) => ['admin', 'operator'].includes(u.role)).length
        const owner = users.filter((u) => u.role === 'owner').length
        const tenant = users.filter((u) => u.role === 'tenant').length
        return { all: users.length, staff, owner, tenant }
    }, [users])

    const filteredUsers = useMemo(() => {
        const q = searchTerm.trim().toLowerCase()
        const matched = users.filter((user) => {
            const matchesRole =
                roleFilter === 'all' ||
                (roleFilter === 'staff' && ['admin', 'operator'].includes(user.role)) ||
                user.role === roleFilter

            const matchesSearch =
                !q ||
                user.full_name?.toLowerCase().includes(q) ||
                user.email?.toLowerCase().includes(q) ||
                getRoleConfig(user.role).label.toLowerCase().includes(q)

            return matchesRole && matchesSearch
        })

        return [...matched].sort((a, b) => {
            if (sortBy === 'name-asc') {
                return (a.full_name || a.email || '').localeCompare(b.full_name || b.email || '', 'es')
            }
            if (sortBy === 'last-signin-desc') {
                const aTime = a.last_sign_in_at ? new Date(a.last_sign_in_at).getTime() : 0
                const bTime = b.last_sign_in_at ? new Date(b.last_sign_in_at).getTime() : 0
                return bTime - aTime
            }
            const aCreated = a.created_at ? new Date(a.created_at).getTime() : 0
            const bCreated = b.created_at ? new Date(b.created_at).getTime() : 0
            return bCreated - aCreated
        })
    }, [users, searchTerm, roleFilter, sortBy])

    const totalPages = Math.max(1, Math.ceil(filteredUsers.length / itemsPerPage))
    const safePage = Math.min(currentPage, totalPages)
    const startIdx = (safePage - 1) * itemsPerPage
    const currentUsers = filteredUsers.slice(startIdx, startIdx + itemsPerPage)

    const handleCreate = () => {
        setDialogMode("create")
        setSelectedUser(undefined)
        setIsDialogOpen(true)
    }

    const handleEdit = (user: User) => {
        setDialogMode("edit")
        setSelectedUser(user)
        setIsDialogOpen(true)
    }

    const confirmDelete = (id: string, name: string) => {
        setUserToDelete({ id, name })
        setIsDeleteDialogOpen(true)
    }

    const handleDelete = async () => {
        if (userToDelete) {
            await removeUser(userToDelete.id)
            setIsDeleteDialogOpen(false)
            setUserToDelete(null)
        }
    }

    const handleDialogSubmit = async (data: {
        fullName: string
        email: string
        role: "admin" | "operator" | "tenant" | "owner"
        password?: string
        tenantId?: string
    }) => {
        if (dialogMode === 'create') {
            await addUser(data)
        } else if (dialogMode === 'edit' && selectedUser) {
            await updateUser(selectedUser.id, {
                role: data.role,
                password: data.password,
            })
        }
        setIsDialogOpen(false)
    }

    const hasActiveFilters = Boolean(searchTerm || roleFilter !== 'all')

    return (
        <div className="container mx-auto p-4 sm:p-6 space-y-6">
            {/* Header Row */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="space-y-1">
                    <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
                        Usuarios y accesos
                    </h1>
                    <p className="text-sm text-muted-foreground">
                        Directorio de cuentas activas para equipo administrativo, propietarios e inquilinos.
                    </p>
                </div>

                <Button size="sm" onClick={handleCreate}>
                    <Plus className="mr-1.5 h-4 w-4" />
                    Registrar usuario
                </Button>
            </div>

            {/* Divided Summary Strip */}
            <div className="rounded-xl border bg-card grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x-0 sm:divide-x">
                <div className="p-4">
                    <p className="text-xs text-muted-foreground">Total usuarios</p>
                    <p className="mt-1 text-xl font-semibold tracking-tight tabular-nums">
                        {roleCounts.all}
                    </p>
                </div>
                <div className="p-4 border-l sm:border-l">
                    <p className="text-xs text-muted-foreground">Equipo administrativo</p>
                    <p className="mt-1 text-xl font-semibold tracking-tight tabular-nums">
                        {roleCounts.staff}
                    </p>
                </div>
                <div className="p-4">
                    <p className="text-xs text-muted-foreground">Propietarios con acceso</p>
                    <p className="mt-1 text-xl font-semibold tracking-tight tabular-nums">
                        {roleCounts.owner}
                    </p>
                </div>
                <div className="p-4 border-l sm:border-l">
                    <p className="text-xs text-muted-foreground">Inquilinos con acceso</p>
                    <p className="mt-1 text-xl font-semibold tracking-tight tabular-nums">
                        {roleCounts.tenant}
                    </p>
                </div>
            </div>

            {/* Unified Filter Bar */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    {(
                        [
                            { id: 'all', label: 'Todos', count: roleCounts.all },
                            { id: 'staff', label: 'Equipo', count: roleCounts.staff },
                            { id: 'owner', label: 'Propietarios', count: roleCounts.owner },
                            { id: 'tenant', label: 'Inquilinos', count: roleCounts.tenant },
                        ] as const
                    ).map((pill) => {
                        const isActive = roleFilter === pill.id
                        return (
                            <button
                                key={pill.id}
                                type="button"
                                onClick={() => {
                                    setRoleFilter(pill.id)
                                    setCurrentPage(1)
                                }}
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

                <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
                    <Select
                        value={sortBy}
                        onValueChange={(val) => setSortBy(val as SortOption)}
                    >
                        <SelectTrigger className="h-9 w-full sm:w-[170px] text-xs">
                            <SelectValue placeholder="Ordenar por" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="created-desc">Más recientes</SelectItem>
                            <SelectItem value="name-asc">Nombre (A-Z)</SelectItem>
                            <SelectItem value="last-signin-desc">Último ingreso</SelectItem>
                        </SelectContent>
                    </Select>

                    <div className="relative w-full sm:w-64">
                        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input
                            placeholder="Buscar nombre o correo..."
                            className="h-9 pl-8 pr-8 text-sm"
                            value={searchTerm}
                            onChange={(e) => {
                                setSearchTerm(e.target.value)
                                setCurrentPage(1)
                            }}
                        />
                        {searchTerm && (
                            <button
                                type="button"
                                onClick={() => {
                                    setSearchTerm("")
                                    setCurrentPage(1)
                                }}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                                aria-label="Limpiar búsqueda"
                            >
                                <X className="h-3.5 w-3.5" />
                            </button>
                        )}
                    </div>
                </div>
            </div>

            {/* Unified Users Table */}
            <Card>
                <CardContent className="p-0">
                    {loading ? (
                        <div className="divide-y p-4 space-y-3 animate-pulse">
                            {Array.from({ length: 6 }).map((_, i) => (
                                <div key={i} className="pt-3 first:pt-0 flex items-center justify-between gap-4">
                                    <div className="flex items-center gap-3">
                                        <div className="h-9 w-9 rounded-full bg-muted" />
                                        <div className="space-y-1.5">
                                            <div className="h-4 w-36 rounded bg-muted" />
                                            <div className="h-3 w-48 rounded bg-muted" />
                                        </div>
                                    </div>
                                    <div className="h-5 w-24 rounded bg-muted" />
                                </div>
                            ))}
                        </div>
                    ) : filteredUsers.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-14 px-4 text-center">
                            <Users className="h-8 w-8 mb-2.5 text-muted-foreground/40" />
                            <p className="text-sm font-medium text-foreground">
                                {hasActiveFilters
                                    ? "Sin usuarios para los filtros aplicados"
                                    : "Aún no hay usuarios registrados"}
                            </p>
                            <p className="text-xs text-muted-foreground mt-1 max-w-sm">
                                {hasActiveFilters
                                    ? "Ajusta la búsqueda o cambia el filtro de rol para ver otras cuentas."
                                    : "Crea el primer administrador u operador para dar acceso al equipo."}
                            </p>
                            {hasActiveFilters && (
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="mt-4"
                                    onClick={() => {
                                        setSearchTerm("")
                                        setRoleFilter("all")
                                        setCurrentPage(1)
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
                                        <TableHead>Usuario</TableHead>
                                        <TableHead className="w-[130px]">Rol</TableHead>
                                        <TableHead className="w-[130px]">Registro</TableHead>
                                        <TableHead className="w-[170px]">Último ingreso</TableHead>
                                        <TableHead className="text-right w-[92px]">Acciones</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {currentUsers.map((user) => {
                                        const roleCfg = getRoleConfig(user.role)
                                        const lastSignIn = formatLastSignIn(user.last_sign_in_at)
                                        return (
                                            <TableRow key={user.id}>
                                                <TableCell>
                                                    <div className="flex items-center gap-3 min-w-0">
                                                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border bg-muted/50 text-xs font-semibold text-foreground">
                                                            {getInitials(user.full_name, user.email)}
                                                        </div>
                                                        <div className="min-w-0">
                                                            <p className="font-medium text-sm text-foreground truncate">
                                                                {user.full_name || 'Sin nombre'}
                                                            </p>
                                                            <p className="text-xs text-muted-foreground flex items-center gap-1 truncate mt-0.5">
                                                                <Mail className="h-3 w-3 shrink-0" />
                                                                <span className="truncate">{user.email}</span>
                                                            </p>
                                                        </div>
                                                    </div>
                                                </TableCell>
                                                <TableCell>
                                                    <Badge
                                                        variant="outline"
                                                        className={cn("font-medium text-[11px]", roleCfg.className)}
                                                    >
                                                        {roleCfg.label}
                                                    </Badge>
                                                </TableCell>
                                                <TableCell className="text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                                                    {formatRegistrationDate(user.created_at)}
                                                </TableCell>
                                                <TableCell className="text-xs tabular-nums whitespace-nowrap">
                                                    {lastSignIn ? (
                                                        <span className="text-muted-foreground">{lastSignIn}</span>
                                                    ) : (
                                                        <span className="text-muted-foreground/60 italic">Sin ingresos</span>
                                                    )}
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    <div className="flex items-center justify-end gap-1">
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            className="h-8 w-8 text-muted-foreground hover:text-foreground"
                                                            onClick={() => handleEdit(user)}
                                                            title="Editar usuario"
                                                            aria-label="Editar usuario"
                                                        >
                                                            <Edit className="h-4 w-4" />
                                                        </Button>
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            className="h-8 w-8 text-muted-foreground hover:text-destructive"
                                                            onClick={() => confirmDelete(user.id, user.full_name || user.email)}
                                                            title="Eliminar usuario"
                                                            aria-label="Eliminar usuario"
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

                {filteredUsers.length > 0 && (
                    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 border-t text-xs text-muted-foreground">
                        <span className="tabular-nums">
                            Mostrando {startIdx + 1}–{Math.min(startIdx + itemsPerPage, filteredUsers.length)} de{" "}
                            {filteredUsers.length} usuarios
                        </span>

                        <div className="flex items-center gap-2">
                            <span className="hidden sm:inline">Filas:</span>
                            <Select
                                value={itemsPerPage.toString()}
                                onValueChange={(val) => {
                                    setItemsPerPage(Number(val))
                                    setCurrentPage(1)
                                }}
                            >
                                <SelectTrigger className="w-[68px] h-8 text-xs">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent side="top">
                                    {[10, 20, 50].map((pageSize) => (
                                        <SelectItem key={pageSize} value={pageSize.toString()}>
                                            {pageSize}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>

                            <div className="flex items-center gap-1 ml-2">
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="h-8 px-2.5 text-xs"
                                    onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
                                    disabled={safePage === 1}
                                >
                                    <ChevronLeft className="h-3.5 w-3.5 mr-1" />
                                    Anterior
                                </Button>
                                <span className="px-2 tabular-nums">
                                    {safePage} / {totalPages}
                                </span>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="h-8 px-2.5 text-xs"
                                    onClick={() => setCurrentPage((prev) => Math.min(prev + 1, totalPages))}
                                    disabled={safePage === totalPages}
                                >
                                    Siguiente
                                    <ChevronRight className="h-3.5 w-3.5 ml-1" />
                                </Button>
                            </div>
                        </div>
                    </div>
                )}
            </Card>

            <UserDialog
                open={isDialogOpen}
                onOpenChange={setIsDialogOpen}
                mode={dialogMode}
                user={selectedUser}
                onSubmit={handleDialogSubmit}
            />

            <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Eliminar usuario</AlertDialogTitle>
                        <AlertDialogDescription>
                            Esta acción revocará el acceso y eliminará permanentemente la cuenta de{" "}
                            <strong className="text-foreground">{userToDelete?.name}</strong>. No se puede deshacer.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={handleDelete}
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        >
                            Eliminar usuario
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    )
}
