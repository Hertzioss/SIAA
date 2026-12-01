'use client'

import { useState, useMemo } from "react"
import * as XLSX from "xlsx"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import {
    Search,
    Plus,
    Edit,
    Trash,
    FileSpreadsheet,
    Download,
    TrendingDown,
    TrendingUp,
    Building2,
    ChevronLeft,
    ChevronRight,
    Printer,
    Calendar,
    X,
} from "lucide-react"
import { useOwnerExpenses } from "@/hooks/use-owner-expenses"
import { useProperties } from "@/hooks/use-properties"
import { ExpenseDialog } from "@/components/expenses/expense-dialog"
import { ExpensePrintHandler } from "@/components/expense-print-handler"
import { OwnerExpense } from "@/types/owner-expense"
import { format, subMonths } from "date-fns"
import { es } from "date-fns/locale"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { OwnerIncomesView } from "@/components/expenses/owner-incomes-view"
import {
    cn,
    formatCurrency,
    formatCurrencyLabel,
    isBolivares,
    parseLocalDate,
} from "@/lib/utils"

type StatusFilter = 'all' | 'paid' | 'pending' | 'cancelled'
type SortOption = 'date-desc' | 'date-asc' | 'amount-desc' | 'amount-asc'

function formatExpenseDate(dateStr?: string | null) {
    if (!dateStr) return '-'
    const clean = dateStr.toString().split('T')[0]
    const parts = clean.split('-')
    if (parts.length !== 3) return clean
    return `${parts[2]}/${parts[1]}/${parts[0]}`
}

function getMonthKey(dateStr?: string | null): string {
    if (!dateStr) return ''
    const clean = dateStr.toString().split('T')[0]
    return clean.length >= 7 ? clean.slice(0, 7) : ''
}

function formatMonthLabel(monthKey: string): string {
    if (!monthKey || monthKey === 'all') return 'Todos los meses'
    const [year, month] = monthKey.split('-').map(Number)
    if (!year || !month) return monthKey
    const label = format(new Date(year, month - 1, 1), "MMMM yyyy", { locale: es })
    return label.charAt(0).toUpperCase() + label.slice(1)
}

function getCategoryLabel(cat: string) {
    switch (cat) {
        case 'withdrawal': return 'Retiro'
        case 'maintenance': return 'Mantenimiento'
        case 'utilities': return 'Servicios'
        case 'tax': return 'Impuestos'
        case 'fee': return 'Honorarios'
        case 'other': return 'Otros'
        default: return cat || 'Otros'
    }
}

function getStatusLabel(status: string) {
    switch (status) {
        case 'paid': return 'Pagado'
        case 'pending': return 'Pendiente'
        case 'cancelled': return 'Cancelado'
        default: return status
    }
}

function getStatusBadgeClass(status: string) {
    switch (status) {
        case 'paid':
            return 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
        case 'pending':
            return 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300'
        case 'cancelled':
            return 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300'
        default:
            return 'border-border bg-muted text-muted-foreground'
    }
}

export default function ExpensesPage() {
    const { expenses, owners, loading, createExpense, updateExpense, deleteExpense } = useOwnerExpenses()
    const { properties } = useProperties()

    const [activeTab, setActiveTab] = useState<'expenses' | 'incomes'>('expenses')
    const [searchTerm, setSearchTerm] = useState("")
    const [selectedOwnerId, setSelectedOwnerId] = useState<string>("all")
    const [selectedMonth, setSelectedMonth] = useState<string>("all")
    const [statusFilter, setStatusFilter] = useState<StatusFilter>("all")
    const [sortBy, setSortBy] = useState<SortOption>("date-desc")

    const [isDialogOpen, setIsDialogOpen] = useState(false)
    const [dialogMode, setDialogMode] = useState<"create" | "edit">("create")
    const [selectedExpense, setSelectedExpense] = useState<OwnerExpense | undefined>(undefined)

    // Pagination
    const [currentPage, setCurrentPage] = useState(1)
    const [itemsPerPage, setItemsPerPage] = useState(10)

    // Delete confirmation
    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false)
    const [expenseToDelete, setExpenseToDelete] = useState<OwnerExpense | null>(null)

    // Print
    const [expenseToPrint, setExpenseToPrint] = useState<OwnerExpense | null>(null)

    // Build available months: last 12 months + any month present in expenses
    const monthOptions = useMemo(() => {
        const set = new Set<string>()
        const now = new Date()
        for (let i = 0; i < 12; i++) {
            set.add(format(subMonths(now, i), 'yyyy-MM'))
        }
        expenses.forEach((e) => {
            const key = getMonthKey(e.date)
            if (key) set.add(key)
        })
        return Array.from(set).sort((a, b) => b.localeCompare(a))
    }, [expenses])

    // Base filtered (owner + month + search) for accurate status counts
    const baseFiltered = useMemo(() => {
        const q = searchTerm.trim().toLowerCase()
        return expenses.filter((expense) => {
            const matchesSearch =
                !q ||
                expense.description?.toLowerCase().includes(q) ||
                expense.owner?.name?.toLowerCase().includes(q) ||
                expense.property?.name?.toLowerCase().includes(q) ||
                getCategoryLabel(expense.category).toLowerCase().includes(q) ||
                expense.amount.toString().includes(q)

            const matchesOwner = selectedOwnerId === "all" || expense.owner_id === selectedOwnerId
            const matchesMonth = selectedMonth === "all" || getMonthKey(expense.date) === selectedMonth

            return matchesSearch && matchesOwner && matchesMonth
        })
    }, [expenses, searchTerm, selectedOwnerId, selectedMonth])

    const statusCounts = useMemo(() => {
        return {
            all: baseFiltered.length,
            paid: baseFiltered.filter((e) => e.status === 'paid').length,
            pending: baseFiltered.filter((e) => e.status === 'pending').length,
            cancelled: baseFiltered.filter((e) => e.status === 'cancelled').length,
        }
    }, [baseFiltered])

    const filteredExpenses = useMemo(() => {
        const byStatus =
            statusFilter === 'all'
                ? baseFiltered
                : baseFiltered.filter((e) => e.status === statusFilter)

        return [...byStatus].sort((a, b) => {
            if (sortBy === 'date-desc') return (b.date || '').localeCompare(a.date || '')
            if (sortBy === 'date-asc') return (a.date || '').localeCompare(b.date || '')
            if (sortBy === 'amount-desc') return Number(b.amount) - Number(a.amount)
            return Number(a.amount) - Number(b.amount)
        })
    }, [baseFiltered, statusFilter, sortBy])

    // Accurate dual-currency summary (excluding cancelled unless explicitly viewing cancelled)
    const summary = useMemo(() => {
        const active =
            statusFilter === 'cancelled'
                ? filteredExpenses
                : filteredExpenses.filter((e) => e.status !== 'cancelled')

        let totalUsd = 0
        let totalBs = 0
        let pendingCount = 0

        active.forEach((e) => {
            const amt = Number(e.amount) || 0
            if (isBolivares(e.currency)) {
                totalBs += amt
            } else {
                totalUsd += amt
            }
            if (e.status === 'pending') pendingCount += 1
        })

        return { totalUsd, totalBs, pendingCount, count: filteredExpenses.length }
    }, [filteredExpenses, statusFilter])

    const totalPages = Math.max(1, Math.ceil(filteredExpenses.length / itemsPerPage))
    const safePage = Math.min(currentPage, totalPages)
    const startIdx = (safePage - 1) * itemsPerPage
    const currentExpenses = filteredExpenses.slice(startIdx, startIdx + itemsPerPage)

    const filePeriodSuffix = selectedMonth === 'all' ? format(new Date(), 'yyyy-MM-dd') : selectedMonth

    const handleExportCsv = () => {
        if (filteredExpenses.length === 0) {
            toast.error("No hay egresos para exportar.")
            return
        }
        const headers = ["Fecha", "Propietario", "Inmueble", "Categoría", "Descripción", "Estado", "Monto", "Moneda", "Tasa"]
        const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`
        const csvContent = [
            headers.join(","),
            ...filteredExpenses.map((e) => [
                e.date ? format(parseLocalDate(e.date.split('T')[0]), 'dd/MM/yyyy') : '',
                escapeCsv(e.owner?.name || ''),
                escapeCsv(e.property?.name || ''),
                escapeCsv(getCategoryLabel(e.category)),
                escapeCsv(e.description || ''),
                getStatusLabel(e.status),
                e.amount,
                formatCurrencyLabel(e.currency),
                e.exchange_rate || 1,
            ].join(",")),
        ].join("\n")

        const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8;" })
        const url = URL.createObjectURL(blob)
        const link = document.createElement("a")
        link.setAttribute("href", url)
        link.setAttribute("download", `egresos_${filePeriodSuffix}.csv`)
        document.body.appendChild(link)
        link.click()
        document.body.removeChild(link)
        URL.revokeObjectURL(url)
    }

    const handleExportExcel = () => {
        if (filteredExpenses.length === 0) {
            toast.error("No hay egresos para exportar.")
            return
        }
        try {
            const rows = filteredExpenses.map((e) => ({
                Fecha: e.date ? format(parseLocalDate(e.date.split('T')[0]), 'dd/MM/yyyy') : '',
                Propietario: e.owner?.name || '',
                Inmueble: e.property?.name || '-',
                Categoría: getCategoryLabel(e.category),
                Descripción: e.description || '',
                Estado: getStatusLabel(e.status),
                Monto: Number(e.amount) || 0,
                Moneda: formatCurrencyLabel(e.currency),
                Tasa: e.exchange_rate ? Number(e.exchange_rate) : '',
            }))

            const summaryRows = [
                { Concepto: 'Período', Valor: formatMonthLabel(selectedMonth) },
                { Concepto: 'Total Egresos (USD)', Valor: Number(summary.totalUsd.toFixed(2)) },
                { Concepto: 'Total Egresos (Bs)', Valor: Number(summary.totalBs.toFixed(2)) },
                { Concepto: 'Pendientes por pagar', Valor: summary.pendingCount },
                { Concepto: 'Total registros', Valor: summary.count },
            ]

            const wb = XLSX.utils.book_new()
            XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), "Egresos")
            XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), "Resumen")
            XLSX.writeFile(wb, `egresos_${filePeriodSuffix}.xlsx`)
            toast.success("Archivo Excel descargado.")
        } catch (err) {
            console.error("Excel export error:", err)
            toast.error("No se pudo generar el archivo Excel.")
        }
    }

    const handleCreate = () => {
        setDialogMode("create")
        setSelectedExpense(undefined)
        setIsDialogOpen(true)
    }

    const handleEdit = (expense: OwnerExpense) => {
        setDialogMode("edit")
        setSelectedExpense(expense)
        setIsDialogOpen(true)
    }

    const handleSubmit = async (data: Record<string, unknown>): Promise<OwnerExpense | void> => {
        if (dialogMode === 'create') {
            const created = await createExpense(data as Parameters<typeof createExpense>[0])
            return created
        } else if (selectedExpense) {
            await updateExpense(selectedExpense.id, data as Parameters<typeof updateExpense>[1])
        }
    }

    const confirmDelete = (expense: OwnerExpense) => {
        setExpenseToDelete(expense)
        setIsDeleteDialogOpen(true)
    }

    const handleDelete = async () => {
        if (expenseToDelete) {
            await deleteExpense(expenseToDelete.id)
            setIsDeleteDialogOpen(false)
            setExpenseToDelete(null)
        }
    }

    const handlePrint = (expense: OwnerExpense) => {
        setExpenseToPrint(expense)
    }

    const hasActiveFilters = Boolean(
        searchTerm || selectedOwnerId !== 'all' || selectedMonth !== 'all' || statusFilter !== 'all'
    )

    return (
        <div className="container mx-auto p-4 sm:p-6 space-y-6">
            <Tabs
                value={activeTab}
                onValueChange={(v) => setActiveTab(v as 'expenses' | 'incomes')}
                className="w-full space-y-6"
            >
                {/* Header Row */}
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                    <div className="space-y-1">
                        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
                            Ingresos y egresos
                        </h1>
                        <p className="text-sm text-muted-foreground">
                            Libro de movimientos financieros adicionales asociados a propietarios.
                        </p>
                    </div>

                    <TabsList className="grid w-full sm:w-[260px] grid-cols-2 h-9">
                        <TabsTrigger value="expenses" className="gap-1.5 text-xs sm:text-sm">
                            <TrendingDown className="h-3.5 w-3.5" />
                            Egresos
                        </TabsTrigger>
                        <TabsTrigger value="incomes" className="gap-1.5 text-xs sm:text-sm">
                            <TrendingUp className="h-3.5 w-3.5" />
                            Ingresos
                        </TabsTrigger>
                    </TabsList>
                </div>

                {/* EXPENSES TAB */}
                <TabsContent value="expenses" className="space-y-5 mt-0">
                    {/* Period Selector + Primary Actions Row */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                            <Select
                                value={selectedMonth}
                                onValueChange={(val) => {
                                    setSelectedMonth(val)
                                    setCurrentPage(1)
                                }}
                            >
                                <SelectTrigger className="h-9 w-full sm:w-[210px] text-xs font-medium">
                                    <Calendar className="h-3.5 w-3.5 text-muted-foreground mr-1.5 shrink-0" />
                                    <SelectValue placeholder="Filtrar por mes" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">Todos los meses</SelectItem>
                                    {monthOptions.map((key) => (
                                        <SelectItem key={key} value={key}>
                                            {formatMonthLabel(key)}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            {selectedMonth !== 'all' && (
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="h-9 px-2 text-xs text-muted-foreground hover:text-foreground"
                                    onClick={() => {
                                        setSelectedMonth('all')
                                        setCurrentPage(1)
                                    }}
                                >
                                    Ver todo
                                </Button>
                            )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={handleExportExcel}
                                disabled={filteredExpenses.length === 0}
                                title="Exportar egresos filtrados a Excel (.xlsx)"
                            >
                                <FileSpreadsheet className="h-4 w-4 mr-1.5" />
                                Excel
                            </Button>
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={handleExportCsv}
                                disabled={filteredExpenses.length === 0}
                                title="Exportar egresos filtrados a CSV"
                            >
                                <Download className="h-4 w-4 mr-1.5" />
                                CSV
                            </Button>
                            <Button size="sm" onClick={handleCreate}>
                                <Plus className="h-4 w-4 mr-1.5" />
                                Registrar egreso
                            </Button>
                        </div>
                    </div>

                    {/* Divided Ledger Summary Strip */}
                    <div className="rounded-xl border bg-card grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x-0 sm:divide-x">
                        <div className="p-4">
                            <p className="text-xs text-muted-foreground">Egresos en USD</p>
                            <p className="mt-1 text-xl font-semibold tracking-tight tabular-nums text-rose-700 dark:text-rose-400">
                                {formatCurrency(summary.totalUsd, 'USD')}
                            </p>
                        </div>
                        <div className="p-4 border-l sm:border-l">
                            <p className="text-xs text-muted-foreground">Egresos en Bs</p>
                            <p className="mt-1 text-xl font-semibold tracking-tight tabular-nums text-rose-700 dark:text-rose-400">
                                {formatCurrency(summary.totalBs, 'Bs')}
                            </p>
                        </div>
                        <div className="p-4">
                            <p className="text-xs text-muted-foreground">Pendientes por pagar</p>
                            <p className="mt-1 text-xl font-semibold tracking-tight tabular-nums">
                                {summary.pendingCount}
                                <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                                    {summary.pendingCount === 1 ? 'registro' : 'registros'}
                                </span>
                            </p>
                        </div>
                        <div className="p-4 border-l sm:border-l">
                            <p className="text-xs text-muted-foreground">
                                Movimientos ({selectedMonth === 'all' ? 'histórico' : formatMonthLabel(selectedMonth)})
                            </p>
                            <p className="mt-1 text-xl font-semibold tracking-tight tabular-nums">
                                {summary.count}
                            </p>
                        </div>
                    </div>

                    {/* Unified Filter Bar */}
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        {/* Status Filter Pills */}
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                            {(
                                [
                                    { id: 'all', label: 'Todos', count: statusCounts.all },
                                    { id: 'paid', label: 'Pagados', count: statusCounts.paid },
                                    { id: 'pending', label: 'Pendientes', count: statusCounts.pending },
                                    { id: 'cancelled', label: 'Cancelados', count: statusCounts.cancelled },
                                ] as const
                            ).map((pill) => {
                                const isActive = statusFilter === pill.id
                                return (
                                    <button
                                        key={pill.id}
                                        type="button"
                                        onClick={() => {
                                            setStatusFilter(pill.id)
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

                        {/* Right Controls */}
                        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
                            <Select
                                value={selectedOwnerId}
                                onValueChange={(val) => {
                                    setSelectedOwnerId(val)
                                    setCurrentPage(1)
                                }}
                            >
                                <SelectTrigger className="h-9 w-full sm:w-[190px] text-xs">
                                    <SelectValue placeholder="Propietario" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">Todos los propietarios</SelectItem>
                                    {owners.map((owner) => (
                                        <SelectItem key={owner.id} value={owner.id}>
                                            {owner.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>

                            <Select
                                value={sortBy}
                                onValueChange={(val) => setSortBy(val as SortOption)}
                            >
                                <SelectTrigger className="h-9 w-full sm:w-[160px] text-xs">
                                    <SelectValue placeholder="Ordenar por" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="date-desc">Más recientes</SelectItem>
                                    <SelectItem value="date-asc">Más antiguos</SelectItem>
                                    <SelectItem value="amount-desc">Mayor monto</SelectItem>
                                    <SelectItem value="amount-asc">Menor monto</SelectItem>
                                </SelectContent>
                            </Select>

                            <div className="relative w-full sm:w-60">
                                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                <Input
                                    placeholder="Buscar propietario, concepto..."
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

                    {/* Ledger Table */}
                    <Card>
                        <CardContent className="p-0">
                            {loading ? (
                                <div className="divide-y p-4 space-y-3 animate-pulse">
                                    {Array.from({ length: 6 }).map((_, i) => (
                                        <div key={i} className="pt-3 first:pt-0 flex items-center justify-between gap-4">
                                            <div className="flex items-center gap-4">
                                                <div className="h-4 w-20 rounded bg-muted" />
                                                <div className="space-y-1.5">
                                                    <div className="h-4 w-40 rounded bg-muted" />
                                                    <div className="h-3 w-28 rounded bg-muted" />
                                                </div>
                                            </div>
                                            <div className="h-5 w-24 rounded bg-muted" />
                                        </div>
                                    ))}
                                </div>
                            ) : filteredExpenses.length === 0 ? (
                                <div className="flex flex-col items-center justify-center py-14 px-4 text-center">
                                    <TrendingDown className="h-8 w-8 mb-2.5 text-muted-foreground/40" />
                                    <p className="text-sm font-medium text-foreground">
                                        {hasActiveFilters
                                            ? "Sin egresos para los filtros aplicados"
                                            : "Aún no hay egresos registrados"}
                                    </p>
                                    <p className="text-xs text-muted-foreground mt-1 max-w-sm">
                                        {hasActiveFilters
                                            ? "Ajusta el mes, propietario, estado o búsqueda para ver otros registros."
                                            : "Registra el primer retiro, gasto de mantenimiento o pago asociado a un propietario."}
                                    </p>
                                    {hasActiveFilters ? (
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            className="mt-4"
                                            onClick={() => {
                                                setSearchTerm("")
                                                setSelectedOwnerId("all")
                                                setSelectedMonth("all")
                                                setStatusFilter("all")
                                                setCurrentPage(1)
                                            }}
                                        >
                                            Limpiar filtros
                                        </Button>
                                    ) : (
                                        <Button size="sm" className="mt-4" onClick={handleCreate}>
                                            <Plus className="mr-1.5 h-4 w-4" />
                                            Registrar egreso
                                        </Button>
                                    )}
                                </div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <Table>
                                        <TableHeader>
                                            <TableRow className="hover:bg-transparent">
                                                <TableHead className="w-[108px]">Fecha</TableHead>
                                                <TableHead>Propietario / Inmueble</TableHead>
                                                <TableHead>Concepto</TableHead>
                                                <TableHead className="w-[110px]">Estado</TableHead>
                                                <TableHead className="text-right w-[150px]">Monto</TableHead>
                                                <TableHead className="text-right w-[95px]">Tasa</TableHead>
                                                <TableHead className="text-right w-[124px]">Acciones</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {currentExpenses.map((expense) => (
                                                <TableRow key={expense.id}>
                                                    <TableCell className="text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                                                        {formatExpenseDate(expense.date)}
                                                    </TableCell>
                                                    <TableCell>
                                                        <div className="font-medium text-sm">
                                                            {expense.owner?.name || 'Sin propietario'}
                                                        </div>
                                                        {expense.property && (
                                                            <div className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                                                                <Building2 className="h-3 w-3 shrink-0" />
                                                                <span className="truncate max-w-[220px]">
                                                                    {expense.property.name}
                                                                </span>
                                                            </div>
                                                        )}
                                                    </TableCell>
                                                    <TableCell className="max-w-[260px]">
                                                        <div className="font-medium text-sm">
                                                            {getCategoryLabel(expense.category)}
                                                        </div>
                                                        {expense.description && (
                                                            <div
                                                                className="text-xs text-muted-foreground truncate mt-0.5"
                                                                title={expense.description}
                                                            >
                                                                {expense.description}
                                                            </div>
                                                        )}
                                                    </TableCell>
                                                    <TableCell>
                                                        <Badge
                                                            variant="outline"
                                                            className={cn(
                                                                "font-medium text-[11px]",
                                                                getStatusBadgeClass(expense.status)
                                                            )}
                                                        >
                                                            {getStatusLabel(expense.status)}
                                                        </Badge>
                                                    </TableCell>
                                                    <TableCell className="text-right font-semibold text-sm tabular-nums whitespace-nowrap text-rose-700 dark:text-rose-400">
                                                        {formatCurrency(
                                                            Number(expense.amount),
                                                            isBolivares(expense.currency) ? 'Bs' : 'USD'
                                                        )}
                                                    </TableCell>
                                                    <TableCell className="text-right text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                                                        {expense.exchange_rate
                                                            ? Number(expense.exchange_rate).toLocaleString('es-VE', {
                                                                  minimumFractionDigits: 2,
                                                                  maximumFractionDigits: 2,
                                                              })
                                                            : '-'}
                                                    </TableCell>
                                                    <TableCell className="text-right">
                                                        <div className="flex justify-end gap-1">
                                                            <Button
                                                                variant="ghost"
                                                                size="icon"
                                                                className="h-8 w-8 text-muted-foreground hover:text-foreground"
                                                                onClick={() => handlePrint(expense)}
                                                                title="Imprimir comprobante"
                                                                aria-label="Imprimir comprobante"
                                                            >
                                                                <Printer className="h-4 w-4" />
                                                            </Button>
                                                            <Button
                                                                variant="ghost"
                                                                size="icon"
                                                                className="h-8 w-8 text-muted-foreground hover:text-foreground"
                                                                onClick={() => handleEdit(expense)}
                                                                title="Editar egreso"
                                                                aria-label="Editar egreso"
                                                            >
                                                                <Edit className="h-4 w-4" />
                                                            </Button>
                                                            <Button
                                                                variant="ghost"
                                                                size="icon"
                                                                className="h-8 w-8 text-muted-foreground hover:text-destructive"
                                                                onClick={() => confirmDelete(expense)}
                                                                title="Eliminar egreso"
                                                                aria-label="Eliminar egreso"
                                                            >
                                                                <Trash className="h-4 w-4" />
                                                            </Button>
                                                        </div>
                                                    </TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </div>
                            )}
                        </CardContent>

                        {filteredExpenses.length > 0 && (
                            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 border-t text-xs text-muted-foreground">
                                <span className="tabular-nums">
                                    Mostrando {startIdx + 1}–{Math.min(startIdx + itemsPerPage, filteredExpenses.length)} de{" "}
                                    {filteredExpenses.length} registros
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

                    <ExpenseDialog
                        open={isDialogOpen}
                        onOpenChange={setIsDialogOpen}
                        mode={dialogMode}
                        expense={selectedExpense}
                        properties={properties}
                        owners={owners}
                        onSubmit={handleSubmit}
                        onPrint={handlePrint}
                    />

                    <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
                        <AlertDialogContent>
                            <AlertDialogHeader>
                                <AlertDialogTitle>Eliminar egreso</AlertDialogTitle>
                                <AlertDialogDescription>
                                    Esta acción eliminará permanentemente el registro de egreso
                                    {expenseToDelete?.owner?.name ? ` de ${expenseToDelete.owner.name}` : ''}. No se puede deshacer.
                                </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                <AlertDialogAction
                                    onClick={handleDelete}
                                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                >
                                    Eliminar egreso
                                </AlertDialogAction>
                            </AlertDialogFooter>
                        </AlertDialogContent>
                    </AlertDialog>

                    {expenseToPrint && (
                        <ExpensePrintHandler
                            expense={expenseToPrint}
                            onClose={() => setExpenseToPrint(null)}
                        />
                    )}
                </TabsContent>

                {/* INCOMES TAB */}
                <TabsContent value="incomes" className="mt-0">
                    <OwnerIncomesView />
                </TabsContent>
            </Tabs>
        </div>
    )
}
