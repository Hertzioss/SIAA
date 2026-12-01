'use client'

import { useState, useRef, useMemo, useSyncExternalStore } from "react"
import { useRouter } from "next/navigation"
import { useOwnerReport } from "@/hooks/use-owner-report"
import { OwnerFinancialReport } from "@/components/reports/owner-financial-report"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import {
    ArrowLeft,
    FileBarChart,
    FileSpreadsheet,
    Loader2,
    Check,
    ChevronsUpDown,
    Printer,
    Mail,
    Filter,
    Users,
} from "lucide-react"
import { format, startOfMonth, endOfMonth, subMonths, startOfYear, endOfYear } from "date-fns"
import { cn, parseLocalDate, formatCurrencyLabel } from "@/lib/utils"
import * as XLSX from 'xlsx'
import { toast } from "sonner"
import { useReactToPrint } from "react-to-print"
import { useProperties } from "@/hooks/use-properties"
import { useOwners } from "@/hooks/use-owners"

export default function OwnerReportPage() {
    const router = useRouter()
    const { reportData, loading, filters, setFilters, generateReport, sendReportEmail } = useOwnerReport()
    const { properties } = useProperties()
    const { owners } = useOwners()

    const [reportGenerated, setReportGenerated] = useState(false)
    const [openOwnerSelect, setOpenOwnerSelect] = useState(false)
    const [openPropertySelect, setOpenPropertySelect] = useState(false)
    const [sendingEmail, setSendingEmail] = useState(false)
    const isMounted = useSyncExternalStore(
        () => () => {},
        () => true,
        () => false
    )
    const componentRef = useRef<HTMLDivElement>(null)

    const handleGenerate = async () => {
        await generateReport()
        setReportGenerated(true)
    }

    const handleBackToFilters = () => {
        setReportGenerated(false)
    }

    const applyDatePreset = (preset: 'this-month' | 'last-month' | 'last-quarter' | 'this-year') => {
        const now = new Date()
        if (preset === 'this-month') {
            setFilters((prev) => ({ ...prev, startDate: startOfMonth(now), endDate: endOfMonth(now) }))
        } else if (preset === 'last-month') {
            const prevMonth = subMonths(now, 1)
            setFilters((prev) => ({ ...prev, startDate: startOfMonth(prevMonth), endDate: endOfMonth(prevMonth) }))
        } else if (preset === 'last-quarter') {
            setFilters((prev) => ({ ...prev, startDate: startOfMonth(subMonths(now, 2)), endDate: endOfMonth(now) }))
        } else {
            setFilters((prev) => ({ ...prev, startDate: startOfYear(now), endDate: endOfYear(now) }))
        }
    }

    const selectableProperties = useMemo(() => {
        if (filters.ownerIds.length === 0) return properties

        const selectedOwnersData = owners.filter((o) => filters.ownerIds.includes(o.id))
        const ownerPropertyIds = new Set<string>()
        selectedOwnersData.forEach((o) => {
            o.properties?.forEach((p) => ownerPropertyIds.add(p.id))
        })

        return properties.filter((p) => ownerPropertyIds.has(p.id))
    }, [filters.ownerIds, owners, properties])

    const toggleOwner = (value: string) => {
        setFilters((prev) => ({ ...prev, ownerIds: [value], propertyIds: [] }))
        setOpenOwnerSelect(false)
    }

    const toggleProperty = (value: string) => {
        setFilters((prev) => {
            const current = prev.propertyIds || []
            if (current.includes(value)) {
                return { ...prev, propertyIds: current.filter((p) => p !== value) }
            }
            return { ...prev, propertyIds: [...current, value] }
        })
    }

    const toggleAllProperties = () => {
        setFilters((prev) => {
            const current = prev.propertyIds || []
            const allSelectableIds = selectableProperties.map((p) => p.id)
            const areAllSelected =
                allSelectableIds.every((id) => current.includes(id)) && allSelectableIds.length > 0

            if (areAllSelected) {
                return { ...prev, propertyIds: current.filter((id) => !allSelectableIds.includes(id)) }
            }
            return { ...prev, propertyIds: Array.from(new Set([...current, ...allSelectableIds])) }
        })
    }

    const handlePrint = useReactToPrint({
        contentRef: componentRef,
        documentTitle: `Reporte_Propietarios_${format(filters.startDate, "dd-MM-yyyy")}_${format(filters.endDate, "dd-MM-yyyy")}`,
    })

    const handleExport = () => {
        try {
            if (reportData.length === 0) {
                toast.error("No hay datos para exportar")
                return
            }

            const exportData = reportData.map((item) => ({
                "Propietario": item.ownerName,
                "Documento": item.ownerDocId,
                "Inmuebles": item.propertyCount,
                "Ingresos ($)": item.totalIncomeUsd,
                "Ingresos (Bs)": item.totalIncomeBs,
                "Egresos ($)": item.totalExpensesUsd,
                "Egresos (Bs)": item.totalExpensesBs,
                "Balance Neto ($)": item.netBalanceUsd,
                "Balance Neto (Bs)": item.netBalanceBs,
            }))

            const paymentsData = reportData.flatMap((owner) =>
                (owner.payments || []).map((p) => ({
                    "Tipo": "Ingreso",
                    "Fecha": p.date,
                    "Propietario": owner.ownerName,
                    "Inquilino": p.tenantName,
                    "Unidad": p.unitName,
                    "Concepto": `Pago - ${p.method}${p.metadata?.original_total_amount && Number(p.metadata.split_total_parts) > 1 ? ` (Parte ${p.metadata.split_index} de ${p.metadata.split_total_parts} - Orig: ${p.metadata.original_total_amount} ${formatCurrencyLabel(p.metadata.original_currency)})` : ''}`,
                    "Referencia": p.reference || '-',
                    "Monto Original": p.amountOriginal,
                    "Moneda Original": formatCurrencyLabel(p.currency),
                    "Tasa": Number(p.exchangeRate.toFixed(2)),
                    "Monto (Bs)": p.amount,
                }))
            )

            const expensesData = reportData.flatMap((owner) =>
                (owner.expenses || []).map((e) => ({
                    "Tipo": "Egreso",
                    "Fecha": e.date,
                    "Propietario": owner.ownerName,
                    "Inquilino": "-",
                    "Unidad": "-",
                    "Concepto": e.description || e.category,
                    "Referencia": '-',
                    "Monto Original": e.amountOriginal,
                    "Moneda Original": formatCurrencyLabel(e.currency),
                    "Tasa": Number(e.exchangeRate.toFixed(2)),
                    "Monto (Bs)": e.amount,
                }))
            )

            const combinedDetail = [...paymentsData, ...expensesData].sort(
                (a, b) => new Date(a.Fecha).getTime() - new Date(b.Fecha).getTime()
            )

            const wsDetail = XLSX.utils.json_to_sheet(combinedDetail)
            const wsSummary = XLSX.utils.json_to_sheet(exportData)

            const wb = XLSX.utils.book_new()
            XLSX.utils.book_append_sheet(wb, wsDetail, "Detalle de Transacciones")
            XLSX.utils.book_append_sheet(wb, wsSummary, "Resumen General")

            const fileName = `Reporte_Propietarios_${format(filters.startDate, "dd-MM-yyyy")}_${format(filters.endDate, "dd-MM-yyyy")}.xlsx`
            XLSX.writeFile(wb, fileName)
            toast.success("Reporte exportado con éxito (Resumen y Detalles)")
        } catch (error) {
            console.error("Export error:", error)
            toast.error("Error al exportar reporte")
        }
    }

    if (!isMounted) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" />
            </div>
        )
    }

    const periodLabel = `${format(filters.startDate, "dd/MM/yyyy")} — ${format(filters.endDate, "dd/MM/yyyy")}`
    const selectedOwnerName = owners.find((o) => o.id === filters.ownerIds[0])?.name

    return (
        <div className="container mx-auto p-4 sm:p-6 space-y-6">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="space-y-1">
                    <button
                        type="button"
                        onClick={() => router.push('/reports')}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors mb-1"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Catálogo de reportes
                    </button>
                    <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
                        Estado de cuenta de propietarios
                    </h1>
                    <p className="text-sm text-muted-foreground">
                        Resumen de ingresos, egresos y balance neto distribuido por propiedad.
                    </p>
                </div>

                {reportGenerated && (
                    <Button variant="outline" size="sm" onClick={handleBackToFilters}>
                        <Filter className="mr-1.5 h-3.5 w-3.5" />
                        Cambiar filtros
                    </Button>
                )}
            </div>

            {/* STEP 1: Filter Card */}
            {!reportGenerated && (
                <div className="max-w-2xl mx-auto">
                    <Card className="overflow-hidden">
                        <CardHeader className="border-b bg-muted/20 pb-4">
                            <div className="flex items-center gap-3">
                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border bg-background">
                                    <Users className="h-5 w-5 text-indigo-700 dark:text-indigo-400" />
                                </div>
                                <div>
                                    <CardTitle className="text-base font-semibold">
                                        Parámetros del estado de cuenta
                                    </CardTitle>
                                    <CardDescription className="text-xs">
                                        Elige el propietario, el rango de fechas y opcionalmente los inmuebles.
                                    </CardDescription>
                                </div>
                            </div>
                        </CardHeader>

                        <CardContent className="p-6 space-y-5">
                            {/* Date range + presets */}
                            <div className="space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <Label className="text-xs font-medium text-muted-foreground">
                                        Rango de fechas
                                    </Label>
                                    <div className="flex flex-wrap gap-1.5">
                                        {(
                                            [
                                                { id: 'this-month', label: 'Este mes' },
                                                { id: 'last-month', label: 'Mes pasado' },
                                                { id: 'last-quarter', label: 'Último trimestre' },
                                                { id: 'this-year', label: 'Año actual' },
                                            ] as const
                                        ).map((preset) => (
                                            <button
                                                key={preset.id}
                                                type="button"
                                                onClick={() => applyDatePreset(preset.id)}
                                                className="rounded-full border bg-background px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground hover:text-foreground hover:border-foreground/30 transition-colors"
                                            >
                                                {preset.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div className="space-y-1.5">
                                        <Label htmlFor="owner-report-start" className="text-xs text-muted-foreground">
                                            Desde
                                        </Label>
                                        <Input
                                            id="owner-report-start"
                                            type="date"
                                            value={format(filters.startDate, "yyyy-MM-dd")}
                                            onChange={(e) =>
                                                e.target.value &&
                                                setFilters((prev) => ({ ...prev, startDate: parseLocalDate(e.target.value) }))
                                            }
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label htmlFor="owner-report-end" className="text-xs text-muted-foreground">
                                            Hasta
                                        </Label>
                                        <Input
                                            id="owner-report-end"
                                            type="date"
                                            value={format(filters.endDate, "yyyy-MM-dd")}
                                            onChange={(e) =>
                                                e.target.value &&
                                                setFilters((prev) => ({ ...prev, endDate: parseLocalDate(e.target.value) }))
                                            }
                                        />
                                    </div>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                {/* Owner Selector */}
                                <div className="space-y-1.5">
                                    <Label className="text-xs font-medium text-muted-foreground">
                                        Propietario
                                    </Label>
                                    <Popover open={openOwnerSelect} onOpenChange={setOpenOwnerSelect}>
                                        <PopoverTrigger asChild>
                                            <Button
                                                type="button"
                                                variant="outline"
                                                role="combobox"
                                                aria-expanded={openOwnerSelect}
                                                className="w-full justify-between font-normal"
                                            >
                                                <span className="truncate">
                                                    {selectedOwnerName || "Seleccionar propietario..."}
                                                </span>
                                                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                            </Button>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-[280px] p-0" align="start">
                                            <Command>
                                                <CommandInput placeholder="Buscar propietario..." />
                                                <CommandList>
                                                    <CommandEmpty>No encontrado.</CommandEmpty>
                                                    <CommandGroup>
                                                        {owners.map((owner) => (
                                                            <CommandItem
                                                                key={owner.id}
                                                                value={owner.name}
                                                                onSelect={() => toggleOwner(owner.id)}
                                                            >
                                                                <Check
                                                                    className={cn(
                                                                        "mr-2 h-4 w-4",
                                                                        filters.ownerIds.includes(owner.id)
                                                                            ? "opacity-100"
                                                                            : "opacity-0"
                                                                    )}
                                                                />
                                                                {owner.name}
                                                            </CommandItem>
                                                        ))}
                                                    </CommandGroup>
                                                </CommandList>
                                            </Command>
                                        </PopoverContent>
                                    </Popover>
                                </div>

                                {/* Property Selector */}
                                <div className="space-y-1.5">
                                    <Label className="text-xs font-medium text-muted-foreground">
                                        Inmuebles (opcional)
                                    </Label>
                                    <Popover open={openPropertySelect} onOpenChange={setOpenPropertySelect}>
                                        <PopoverTrigger asChild>
                                            <Button
                                                type="button"
                                                variant="outline"
                                                role="combobox"
                                                aria-expanded={openPropertySelect}
                                                className="w-full justify-between font-normal"
                                            >
                                                <span className="truncate">
                                                    {(filters.propertyIds || []).length === 0
                                                        ? "Todos los inmuebles"
                                                        : (filters.propertyIds || []).length === selectableProperties.length
                                                            ? "Todos los inmuebles"
                                                            : `${(filters.propertyIds || []).length} seleccionado(s)`}
                                                </span>
                                                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                            </Button>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-[280px] p-0" align="start">
                                            <Command>
                                                <CommandInput placeholder="Buscar inmueble..." />
                                                <CommandList>
                                                    <CommandEmpty>No encontrado.</CommandEmpty>
                                                    <CommandGroup>
                                                        <CommandItem onSelect={toggleAllProperties} className="font-medium">
                                                            <Check
                                                                className={cn(
                                                                    "mr-2 h-4 w-4",
                                                                    (filters.propertyIds || []).length === selectableProperties.length &&
                                                                        selectableProperties.length > 0
                                                                        ? "opacity-100"
                                                                        : "opacity-0"
                                                                )}
                                                            />
                                                            Todos los inmuebles
                                                        </CommandItem>
                                                        {selectableProperties.map((property) => (
                                                            <CommandItem
                                                                key={property.id}
                                                                value={property.name}
                                                                onSelect={() => toggleProperty(property.id)}
                                                            >
                                                                <Check
                                                                    className={cn(
                                                                        "mr-2 h-4 w-4",
                                                                        (filters.propertyIds || []).includes(property.id)
                                                                            ? "opacity-100"
                                                                            : "opacity-0"
                                                                    )}
                                                                />
                                                                {property.name}
                                                            </CommandItem>
                                                        ))}
                                                    </CommandGroup>
                                                </CommandList>
                                            </Command>
                                        </PopoverContent>
                                    </Popover>
                                </div>
                            </div>
                        </CardContent>

                        <CardFooter className="flex items-center justify-between border-t bg-muted/20 px-6 py-4">
                            <Button type="button" variant="outline" onClick={() => router.push('/reports')}>
                                Cancelar
                            </Button>
                            <Button
                                type="button"
                                onClick={handleGenerate}
                                disabled={loading || filters.ownerIds.length === 0}
                            >
                                {loading ? (
                                    <>
                                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                        Generando...
                                    </>
                                ) : (
                                    <>
                                        <FileBarChart className="mr-2 h-4 w-4" />
                                        Generar reporte
                                    </>
                                )}
                            </Button>
                        </CardFooter>
                    </Card>
                </div>
            )}

            {/* STEP 2: Report Preview */}
            {reportGenerated && (
                <div className="space-y-4">
                    {/* Document Action Bar */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3">
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm">
                            {selectedOwnerName && (
                                <span className="text-muted-foreground">
                                    Propietario: <strong className="text-foreground font-medium">{selectedOwnerName}</strong>
                                </span>
                            )}
                            <span className="text-muted-foreground">
                                Período: <strong className="text-foreground font-medium tabular-nums">{periodLabel}</strong>
                            </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <Popover>
                                <PopoverTrigger asChild>
                                    <Button variant="outline" size="sm" disabled={reportData.length === 0}>
                                        <Mail className="mr-1.5 h-4 w-4" />
                                        Enviar por correo
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-[280px] p-2" align="end">
                                    <p className="text-xs font-medium px-2 py-1.5 text-muted-foreground">
                                        Enviar estado de cuenta a:
                                    </p>
                                    <div className="max-h-[200px] overflow-y-auto space-y-1">
                                        {reportData.map((owner) => (
                                            <Button
                                                key={owner.ownerId}
                                                variant="ghost"
                                                size="sm"
                                                className="w-full justify-start text-left h-auto py-2"
                                                disabled={sendingEmail || !owner.ownerEmail}
                                                onClick={async () => {
                                                    setSendingEmail(true)
                                                    await sendReportEmail(owner, periodLabel)
                                                    setSendingEmail(false)
                                                }}
                                            >
                                                <div className="min-w-0">
                                                    <div className="font-medium text-sm truncate">{owner.ownerName}</div>
                                                    <div className="text-xs text-muted-foreground truncate">
                                                        {owner.ownerEmail || 'Sin correo registrado'}
                                                    </div>
                                                </div>
                                            </Button>
                                        ))}
                                    </div>
                                </PopoverContent>
                            </Popover>

                            <Button
                                variant="outline"
                                size="sm"
                                onClick={handleExport}
                                disabled={reportData.length === 0}
                            >
                                <FileSpreadsheet className="mr-1.5 h-4 w-4" />
                                Exportar Excel
                            </Button>

                            <Button size="sm" onClick={() => handlePrint()}>
                                <Printer className="mr-1.5 h-4 w-4" />
                                Imprimir / PDF
                            </Button>
                        </div>
                    </div>

                    {/* Executive Document Tray */}
                    <div className="rounded-xl border bg-muted/40 p-3 sm:p-6 overflow-x-auto print:overflow-visible print:border-0 print:bg-white print:p-0">
                        <div className="min-w-[800px] print:min-w-0 mx-auto bg-white rounded-md shadow-sm overflow-hidden">
                            <OwnerFinancialReport ref={componentRef} data={reportData} period={periodLabel} />
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}
