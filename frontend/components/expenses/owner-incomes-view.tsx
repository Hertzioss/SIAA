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
    Building2,
    TrendingUp,
    ChevronLeft,
    ChevronRight,
    Calendar,
    X,
} from "lucide-react"
import { useOwnerIncomes } from "@/hooks/use-owner-incomes"
import { useProperties } from "@/hooks/use-properties"
import { IncomeDialog } from "./income-dialog"
import { OwnerIncome } from "@/types/owner-income"
import {
    cn,
    formatCurrency,
    formatCurrencyLabel,
    isBolivares,
    parseLocalDate,
} from "@/lib/utils"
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

type SortOption = 'date-desc' | 'date-asc' | 'amount-desc' | 'amount-asc'

function formatIncomeDate(dateStr?: string | null) {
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

export function OwnerIncomesView() {
    const { incomes, owners, loading, createIncome, updateIncome, deleteIncome } = useOwnerIncomes()
    const { properties } = useProperties()

    const [searchTerm, setSearchTerm] = useState("")
    const [selectedOwnerId, setSelectedOwnerId] = useState<string>("all")
    const [selectedMonth, setSelectedMonth] = useState<string>("all")
    const [categoryFilter, setCategoryFilter] = useState<string>("all")
    const [sortBy, setSortBy] = useState<SortOption>("date-desc")

    const [isDialogOpen, setIsDialogOpen] = useState(false)
    const [dialogMode, setDialogMode] = useState<"create" | "edit">("create")
    const [selectedIncome, setSelectedIncome] = useState<OwnerIncome | undefined>(undefined)

    // Pagination
    const [currentPage, setCurrentPage] = useState(1)
    const [itemsPerPage, setItemsPerPage] = useState(10)

    // Delete confirmation
    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false)
    const [incomeToDelete, setIncomeToDelete] = useState<OwnerIncome | null>(null)

    const monthOptions = useMemo(() => {
        const set = new Set<string>()
        const now = new Date()
        for (let i = 0; i < 12; i++) {
            set.add(format(subMonths(now, i), 'yyyy-MM'))
        }
        incomes.forEach((i) => {
            const key = getMonthKey(i.date)
            if (key) set.add(key)
        })
        return Array.from(set).sort((a, b) => b.localeCompare(a))
    }, [incomes])

    const baseFiltered = useMemo(() => {
        const q = searchTerm.trim().toLowerCase()
        return incomes.filter((income) => {
            const matchesSearch =
                !q ||
                income.description?.toLowerCase().includes(q) ||
                income.owner?.name?.toLowerCase().includes(q) ||
                income.property?.name?.toLowerCase().includes(q) ||
                income.category?.toLowerCase().includes(q) ||
                income.amount.toString().includes(q)

            const matchesOwner = selectedOwnerId === "all" || income.owner_id === selectedOwnerId
            const matchesMonth = selectedMonth === "all" || getMonthKey(income.date) === selectedMonth

            return matchesSearch && matchesOwner && matchesMonth
        })
    }, [incomes, searchTerm, selectedOwnerId, selectedMonth])

    const uniqueCategories = useMemo(() => {
        const counts = new Map<string, number>()
        baseFiltered.forEach((i) => {
            const key = i.category || 'Otros'
            counts.set(key, (counts.get(key) || 0) + 1)
        })
        return Array.from(counts.entries()).sort((a, b) => b[1] - a[1])
    }, [baseFiltered])

    const filteredIncomes = useMemo(() => {
        const byCat =
            categoryFilter === "all"
                ? baseFiltered
                : baseFiltered.filter((i) => (i.category || 'Otros') === categoryFilter)

        return [...byCat].sort((a, b) => {
            if (sortBy === 'date-desc') return (b.date || '').localeCompare(a.date || '')
            if (sortBy === 'date-asc') return (a.date || '').localeCompare(b.date || '')
            if (sortBy === 'amount-desc') return Number(b.amount) - Number(a.amount)
            return Number(a.amount) - Number(b.amount)
        })
    }, [baseFiltered, categoryFilter, sortBy])

    const summary = useMemo(() => {
        let totalUsd = 0
        let totalBs = 0
        const ownerSet = new Set<string>()

        filteredIncomes.forEach((i) => {
            const amt = Number(i.amount) || 0
            if (isBolivares(i.currency)) {
                totalBs += amt
            } else {
                totalUsd += amt
            }
            if (i.owner_id) ownerSet.add(i.owner_id)
        })

        return {
            totalUsd,
            totalBs,
            ownersCount: ownerSet.size,
            count: filteredIncomes.length,
        }
    }, [filteredIncomes])

    const totalPages = Math.max(1, Math.ceil(filteredIncomes.length / itemsPerPage))
    const safePage = Math.min(currentPage, totalPages)
    const startIdx = (safePage - 1) * itemsPerPage
    const currentIncomes = filteredIncomes.slice(startIdx, startIdx + itemsPerPage)

    const filePeriodSuffix = selectedMonth === 'all' ? format(new Date(), 'yyyy-MM-dd') : selectedMonth

    const handleExportCsv = () => {
        if (filteredIncomes.length === 0) {
            toast.error("No hay ingresos para exportar.")
            return
        }
        const headers = ["Fecha", "Propietario", "Inmueble", "Categoría", "Descripción", "Monto", "Moneda", "Tasa"]
        const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`
        const csvContent = [
            headers.join(","),
            ...filteredIncomes.map((i) => [
                i.date ? format(parseLocalDate(i.date.split('T')[0]), 'dd/MM/yyyy') : '',
                escapeCsv(i.owner?.name || ''),
                escapeCsv(i.property?.name || ''),
                escapeCsv(i.category || ''),
                escapeCsv(i.description || ''),
                i.amount,
                formatCurrencyLabel(i.currency),
                i.exchange_rate || 1,
            ].join(",")),
        ].join("\n")

        const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8;" })
        const url = URL.createObjectURL(blob)
        const link = document.createElement("a")
        link.setAttribute("href", url)
        link.setAttribute("download", `ingresos_propietarios_${filePeriodSuffix}.csv`)
        document.body.appendChild(link)
        link.click()
        document.body.removeChild(link)
        URL.revokeObjectURL(url)
    }

    const handleExportExcel = () => {
        if (filteredIncomes.length === 0) {
            toast.error("No hay ingresos para exportar.")
            return
        }
        try {
            const rows = filteredIncomes.map((i) => ({
                Fecha: i.date ? format(parseLocalDate(i.date.split('T')[0]), 'dd/MM/yyyy') : '',
                Propietario: i.owner?.name || '',
                Inmueble: i.property?.name || '-',
                Categoría: i.category || 'Otros',
                Descripción: i.description || '',
                Monto: Number(i.amount) || 0,
                Moneda: formatCurrencyLabel(i.currency),
                Tasa: i.exchange_rate ? Number(i.exchange_rate) : '',
            }))

            const summaryRows = [
                { Concepto: 'Período', Valor: formatMonthLabel(selectedMonth) },
                { Concepto: 'Total Ingresos (USD)', Valor: Number(summary.totalUsd.toFixed(2)) },
                { Concepto: 'Total Ingresos (Bs)', Valor: Number(summary.totalBs.toFixed(2)) },
                { Concepto: 'Propietarios con aportes', Valor: summary.ownersCount },
                { Concepto: 'Total registros', Valor: summary.count },
            ]

            const wb = XLSX.utils.book_new()
            XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), "Ingresos")
            XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), "Resumen")
            XLSX.writeFile(wb, `ingresos_propietarios_${filePeriodSuffix}.xlsx`)
            toast.success("Archivo Excel descargado.")
        } catch (err) {
            console.error("Excel export error:", err)
            toast.error("No se pudo generar el archivo Excel.")
        }
    }

    const handleCreate = () => {
        setDialogMode("create")
        setSelectedIncome(undefined)
        setIsDialogOpen(true)
    }

    const handleEdit = (income: OwnerIncome) => {
        setDialogMode("edit")
        setSelectedIncome(income)
        setIsDialogOpen(true)
    }

    const handleSubmit = async (data: Record<string, unknown>) => {
        if (dialogMode === 'create') {
            await createIncome(data as Parameters<typeof createIncome>[0])
        } else if (selectedIncome) {
            await updateIncome(selectedIncome.id, data as Parameters<typeof updateIncome>[1])
        }
    }

    const confirmDelete = (income: OwnerIncome) => {
        setIncomeToDelete(income)
        setIsDeleteDialogOpen(true)
    }

    const handleDelete = async () => {
        if (incomeToDelete) {
            await deleteIncome(incomeToDelete.id)
            setIsDeleteDialogOpen(false)
            setIncomeToDelete(null)
        }
    }

    const hasActiveFilters = Boolean(
        searchTerm || selectedOwnerId !== 'all' || selectedMonth !== 'all' || categoryFilter !== 'all'
    )

    return (
        <div className="space-y-5">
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
                        disabled={filteredIncomes.length === 0}
                        title="Exportar ingresos filtrados a Excel (.xlsx)"
                    >
                        <FileSpreadsheet className="h-4 w-4 mr-1.5" />
                        Excel
                    </Button>
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={handleExportCsv}
                        disabled={filteredIncomes.length === 0}
                        title="Exportar ingresos filtrados a CSV"
                    >
                        <Download className="h-4 w-4 mr-1.5" />
                        CSV
                    </Button>
                    <Button size="sm" onClick={handleCreate}>
                        <Plus className="h-4 w-4 mr-1.5" />
                        Registrar ingreso
                    </Button>
                </div>
            </div>

            {/* Divided Ledger Summary Strip */}
            <div className="rounded-xl border bg-card grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x-0 sm:divide-x">
                <div className="p-4">
                    <p className="text-xs text-muted-foreground">Ingresos en USD</p>
                    <p className="mt-1 text-xl font-semibold tracking-tight tabular-nums text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(summary.totalUsd, 'USD')}
                    </p>
                </div>
                <div className="p-4 border-l sm:border-l">
                    <p className="text-xs text-muted-foreground">Ingresos en Bs</p>
                    <p className="mt-1 text-xl font-semibold tracking-tight tabular-nums text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(summary.totalBs, 'Bs')}
                    </p>
                </div>
                <div className="p-4">
                    <p className="text-xs text-muted-foreground">Propietarios con aportes</p>
                    <p className="mt-1 text-xl font-semibold tracking-tight tabular-nums">
                        {summary.ownersCount}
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
                {/* Category Pills */}
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <button
                        type="button"
                        onClick={() => {
                            setCategoryFilter("all")
                            setCurrentPage(1)
                        }}
                        className={cn(
                            "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-medium transition-colors tabular-nums",
                            categoryFilter === "all"
                                ? "bg-foreground text-background border-foreground"
                                : "bg-background text-muted-foreground hover:text-foreground"
                        )}
                    >
                        <span>Todas</span>
                        <span
                            className={cn(
                                "rounded-full px-1.5 text-[11px]",
                                categoryFilter === "all"
                                    ? "bg-background/20 text-background"
                                    : "bg-muted text-muted-foreground"
                            )}
                        >
                            {baseFiltered.length}
                        </span>
                    </button>

                    {uniqueCategories.slice(0, 4).map(([cat, count]) => {
                        const isActive = categoryFilter === cat
                        return (
                            <button
                                key={cat}
                                type="button"
                                onClick={() => {
                                    setCategoryFilter(cat)
                                    setCurrentPage(1)
                                }}
                                className={cn(
                                    "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-medium transition-colors tabular-nums",
                                    isActive
                                        ? "bg-foreground text-background border-foreground"
                                        : "bg-background text-muted-foreground hover:text-foreground"
                                )}
                            >
                                <span>{cat}</span>
                                <span
                                    className={cn(
                                        "rounded-full px-1.5 text-[11px]",
                                        isActive
                                            ? "bg-background/20 text-background"
                                            : "bg-muted text-muted-foreground"
                                    )}
                                >
                                    {count}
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
                    ) : filteredIncomes.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-14 px-4 text-center">
                            <TrendingUp className="h-8 w-8 mb-2.5 text-muted-foreground/40" />
                            <p className="text-sm font-medium text-foreground">
                                {hasActiveFilters
                                    ? "Sin ingresos para los filtros aplicados"
                                    : "Aún no hay ingresos adicionales registrados"}
                            </p>
                            <p className="text-xs text-muted-foreground mt-1 max-w-sm">
                                {hasActiveFilters
                                    ? "Ajusta el mes, propietario, categoría o búsqueda para ver otros registros."
                                    : "Registra aportes, depósitos o reintegros adicionales asociados a un propietario."}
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
                                        setCategoryFilter("all")
                                        setCurrentPage(1)
                                    }}
                                >
                                    Limpiar filtros
                                </Button>
                            ) : (
                                <Button size="sm" className="mt-4" onClick={handleCreate}>
                                    <Plus className="mr-1.5 h-4 w-4" />
                                    Registrar ingreso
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
                                        <TableHead className="text-right w-[150px]">Monto</TableHead>
                                        <TableHead className="text-right w-[95px]">Tasa</TableHead>
                                        <TableHead className="text-right w-[92px]">Acciones</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {currentIncomes.map((income) => (
                                        <TableRow key={income.id}>
                                            <TableCell className="text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                                                {formatIncomeDate(income.date)}
                                            </TableCell>
                                            <TableCell>
                                                <div className="font-medium text-sm">
                                                    {income.owner?.name || 'Sin propietario'}
                                                </div>
                                                {income.property && (
                                                    <div className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                                                        <Building2 className="h-3 w-3 shrink-0" />
                                                        <span className="truncate max-w-[220px]">
                                                            {income.property.name}
                                                        </span>
                                                    </div>
                                                )}
                                            </TableCell>
                                            <TableCell className="max-w-[280px]">
                                                <div className="flex items-center gap-2">
                                                    <Badge variant="secondary" className="font-normal text-[11px] px-1.5 py-0 h-5">
                                                        {income.category || 'Otros'}
                                                    </Badge>
                                                </div>
                                                {income.description && (
                                                    <div
                                                        className="text-xs text-muted-foreground truncate mt-1"
                                                        title={income.description}
                                                    >
                                                        {income.description}
                                                    </div>
                                                )}
                                            </TableCell>
                                            <TableCell className="text-right font-semibold text-sm tabular-nums whitespace-nowrap text-emerald-700 dark:text-emerald-400">
                                                {formatCurrency(
                                                    Number(income.amount),
                                                    isBolivares(income.currency) ? 'Bs' : 'USD'
                                                )}
                                            </TableCell>
                                            <TableCell className="text-right text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                                                {income.exchange_rate
                                                    ? Number(income.exchange_rate).toLocaleString('es-VE', {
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
                                                        onClick={() => handleEdit(income)}
                                                        title="Editar ingreso"
                                                        aria-label="Editar ingreso"
                                                    >
                                                        <Edit className="h-4 w-4" />
                                                    </Button>
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        className="h-8 w-8 text-muted-foreground hover:text-destructive"
                                                        onClick={() => confirmDelete(income)}
                                                        title="Eliminar ingreso"
                                                        aria-label="Eliminar ingreso"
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

                {filteredIncomes.length > 0 && (
                    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 border-t text-xs text-muted-foreground">
                        <span className="tabular-nums">
                            Mostrando {startIdx + 1}–{Math.min(startIdx + itemsPerPage, filteredIncomes.length)} de{" "}
                            {filteredIncomes.length} registros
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

            <IncomeDialog
                open={isDialogOpen}
                onOpenChange={setIsDialogOpen}
                mode={dialogMode}
                income={selectedIncome}
                properties={properties}
                owners={owners}
                onSubmit={handleSubmit}
            />

            <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Eliminar ingreso</AlertDialogTitle>
                        <AlertDialogDescription>
                            Esta acción eliminará permanentemente el registro de ingreso
                            {incomeToDelete?.owner?.name ? ` de ${incomeToDelete.owner.name}` : ''}. No se puede deshacer.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={handleDelete}
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        >
                            Eliminar ingreso
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    )
}
