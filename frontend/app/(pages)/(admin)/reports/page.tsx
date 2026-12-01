'use client'

import { useState, useRef, useMemo, useSyncExternalStore } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
    FileSpreadsheet,
    Printer as PrinterIcon,
    ArrowLeft,
    FileText,
    PieChart,
    BarChart3,
    Filter,
    ChevronsUpDown,
    Check,
    Wrench,
    TrendingUp,
    Users,
    UserCheck,
    ChevronRight,
    Loader2,
    History,
    type LucideIcon,
} from "lucide-react"
import { IncomeExpenseReport } from "@/components/reports/income-expense-report"
import { OperationalReport } from "@/components/reports/operational-report"
import { MaintenanceReport } from "@/components/reports/maintenance-report"
import { PropertyPerformanceReport } from "@/components/reports/property-performance-report"
import { UnitHistoryReport } from "@/components/reports/unit-history-report"
import * as XLSX from 'xlsx'
import { toast } from "sonner"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { cn, parseLocalDate, formatPaymentConcept } from "@/lib/utils"
import { useReactToPrint } from "react-to-print"
import { startOfYear, endOfYear, startOfMonth, endOfMonth, subMonths, format } from "date-fns"
import { useReports, IncomeExpenseData } from "@/hooks/use-reports"
import { useProperties } from "@/hooks/use-properties"
import { useOwners } from "@/hooks/use-owners"

interface ReportCatalogItem {
    id: string
    group: 'financial' | 'operational'
    title: string
    description: string
    icon: LucideIcon
    accentClass: string
}

const REPORT_TYPES: ReportCatalogItem[] = [
    {
        id: 'income-expense',
        group: 'financial',
        title: 'Ingresos y egresos',
        description: 'Movimientos financieros consolidados en USD y Bs con distribución por propietario.',
        icon: FileText,
        accentClass: 'text-sky-700 dark:text-sky-400',
    },
    {
        id: 'owners',
        group: 'financial',
        title: 'Estado de cuenta de propietarios',
        description: 'Resumen de cobros, egresos, balance neto y envío directo por correo.',
        icon: Users,
        accentClass: 'text-indigo-700 dark:text-indigo-400',
    },
    {
        id: 'tenant-statement',
        group: 'financial',
        title: 'Estado de cuenta de inquilinos',
        description: 'Historial individual de pagos, referencias y saldo por inquilino.',
        icon: UserCheck,
        accentClass: 'text-teal-700 dark:text-teal-400',
    },
    {
        id: 'performance',
        group: 'financial',
        title: 'Rendimiento por propiedad',
        description: 'Comparativa de ingresos, egresos y utilidad neta agrupada por propietario.',
        icon: TrendingUp,
        accentClass: 'text-emerald-700 dark:text-emerald-400',
    },
    {
        id: 'delinquency',
        group: 'operational',
        title: 'Reporte de morosidad',
        description: 'Inquilinos con cánones pendientes, meses atrasados y deuda estimada.',
        icon: BarChart3,
        accentClass: 'text-rose-700 dark:text-rose-400',
    },
    {
        id: 'occupancy',
        group: 'operational',
        title: 'Reporte de ocupación',
        description: 'Estado actual de cada unidad por inmueble (ocupadas frente a vacantes).',
        icon: PieChart,
        accentClass: 'text-emerald-700 dark:text-emerald-400',
    },
    {
        id: 'maintenance',
        group: 'operational',
        title: 'Reporte de mantenimiento',
        description: 'Solicitudes registradas, prioridad y avance de reparaciones por inmueble.',
        icon: Wrench,
        accentClass: 'text-amber-700 dark:text-amber-400',
    },
    {
        id: 'unit-history',
        group: 'operational',
        title: 'Histórico de contratos',
        description: 'Trazabilidad completa de contratos activos y finalizados por unidad.',
        icon: History,
        accentClass: 'text-slate-700 dark:text-slate-300',
    },
]

const ALL_MONTHS = [
    "ENERO", "FEBRERO", "MARZO", "ABRIL", "MAYO", "JUNIO",
    "JULIO", "AGOSTO", "SEPTIEMBRE", "OCTUBRE", "NOVIEMBRE", "DICIEMBRE",
]

const formatPeriod = (months: string[], year: string) => {
    if (months.length === 0) return `${year}`
    if (months.length === ALL_MONTHS.length) return `${year}: Año completo`

    const sorted = [...months].sort((a, b) => ALL_MONTHS.indexOf(a) - ALL_MONTHS.indexOf(b))

    let isContiguous = true
    if (sorted.length > 1) {
        for (let i = 0; i < sorted.length - 1; i++) {
            if (ALL_MONTHS.indexOf(sorted[i + 1]) !== ALL_MONTHS.indexOf(sorted[i]) + 1) {
                isContiguous = false
                break
            }
        }
    }

    if (isContiguous && sorted.length > 1) {
        return `${year}: Desde ${sorted[0]} hasta ${sorted[sorted.length - 1]}`
    }

    return `${year}: ${sorted.join(", ")}`
}

interface UnitOption {
    id: string
    name: string
    propertyName?: string
}

export default function ReportsPage() {
    const {
        fetchIncomeExpense,
        fetchOccupancy,
        fetchDelinquency,
        fetchMaintenance,
        fetchPropertyPerformance,
        fetchUnitHistory,
        isLoading,
    } = useReports()
    const { properties } = useProperties()
    const { owners } = useOwners()
    const router = useRouter()

    // State for Report Data
    const [incomeExpenseData, setIncomeExpenseData] = useState<IncomeExpenseData | null>(null)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const [operationalData, setOperationalData] = useState<any[] | null>(null)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const [maintenanceData, setMaintenanceData] = useState<any[] | null>(null)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const [performanceData, setPerformanceData] = useState<any | null>(null)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const [unitHistoryData, setUnitHistoryData] = useState<any[] | null>(null)

    const [selectedReportId, setSelectedReportId] = useState<string | null>(null)
    const [isGenerated, setIsGenerated] = useState(false)

    const [filters, setFilters] = useState(() => {
        const now = new Date()
        return {
            months: [ALL_MONTHS[now.getMonth()]] as string[],
            year: String(now.getFullYear()),
            startDate: startOfYear(now),
            endDate: endOfYear(now),
            properties: [] as string[],
            owners: [] as string[],
            units: [] as string[],
        }
    })

    const [openPropertySelect, setOpenPropertySelect] = useState(false)
    const [openOwnerSelect, setOpenOwnerSelect] = useState(false)
    const [openMonthSelect, setOpenMonthSelect] = useState(false)
    const [openUnitSelect, setOpenUnitSelect] = useState(false)
    const isMounted = useSyncExternalStore(
        () => () => {},
        () => true,
        () => false
    )

    const componentRef = useRef<HTMLDivElement>(null)

    const handlePrintReport = useReactToPrint({
        contentRef: componentRef,
        documentTitle: `Reporte_${selectedReportId}_${filters.year}`,
    })

    const selectableProperties = useMemo(() => {
        if (filters.owners.length === 0) return properties

        const selectedOwnersData = owners.filter((o) => filters.owners.includes(o.id))
        const ownerPropertyIds = new Set<string>()
        selectedOwnersData.forEach((o) => {
            o.properties?.forEach((p) => ownerPropertyIds.add(p.id))
        })

        return properties.filter((p) => ownerPropertyIds.has(p.id))
    }, [filters.owners, owners, properties])

    const availableUnits = useMemo<UnitOption[]>(() => {
        if (filters.properties.length === 0) return []
        const units: UnitOption[] = []
        properties.forEach((p) => {
            if (filters.properties.includes(p.id) && p.units) {
                p.units.forEach((u) => {
                    units.push({ id: u.id, name: u.name, propertyName: p.name })
                })
            }
        })
        return units.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
    }, [filters.properties, properties])

    const clearGeneratedData = () => {
        setIsGenerated(false)
        setIncomeExpenseData(null)
        setOperationalData(null)
        setMaintenanceData(null)
        setPerformanceData(null)
        setUnitHistoryData(null)
    }

    const handleSelectReport = (id: string) => {
        if (id === 'owners') {
            router.push('/reports/owners')
            return
        }
        if (id === 'tenant-statement') {
            router.push('/reports/tenants')
            return
        }
        setSelectedReportId(id)
        clearGeneratedData()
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

    const handleGenerate = async () => {
        let propertiesToFetch = filters.properties

        if (filters.owners.length > 0) {
            const selectedOwnersData = owners.filter((o) => filters.owners.includes(o.id))
            const ownerPropertyIds = new Set<string>()
            selectedOwnersData.forEach((o) => {
                o.properties?.forEach((p) => ownerPropertyIds.add(p.id))
            })

            if (propertiesToFetch.length === 0) {
                propertiesToFetch = Array.from(ownerPropertyIds)
            } else {
                propertiesToFetch = propertiesToFetch.filter((pid) => ownerPropertyIds.has(pid))
            }
        }

        if (selectedReportId === 'income-expense') {
            if (filters.months.length === 0) {
                toast.warning('Selecciona al menos un mes para generar el reporte.')
                return
            }
            const data = await fetchIncomeExpense(filters.months, filters.year, propertiesToFetch, filters.owners)
            if (!data) return
            setIncomeExpenseData(data)
        } else if (selectedReportId === 'occupancy') {
            const data = await fetchOccupancy(
                propertiesToFetch,
                format(filters.startDate, "yyyy-MM-dd"),
                format(filters.endDate, "yyyy-MM-dd")
            )
            setOperationalData(data)
        } else if (selectedReportId === 'delinquency') {
            const data = await fetchDelinquency(
                propertiesToFetch,
                format(filters.startDate, "yyyy-MM-dd"),
                format(filters.endDate, "yyyy-MM-dd")
            )
            setOperationalData(data)
        } else if (selectedReportId === 'maintenance') {
            const data = await fetchMaintenance(propertiesToFetch)
            setMaintenanceData(data)
        } else if (selectedReportId === 'performance') {
            const data = await fetchPropertyPerformance(
                format(filters.startDate, "yyyy-MM-dd"),
                format(filters.endDate, "yyyy-MM-dd"),
                propertiesToFetch
            )
            setPerformanceData(data)
        } else if (selectedReportId === 'unit-history') {
            if (filters.units.length === 0) {
                toast.error('Debes seleccionar al menos una unidad.')
                return
            }
            const data = await fetchUnitHistory(filters.units)
            setUnitHistoryData(data)
        }

        setIsGenerated(true)
    }

    const handleBackToSelection = () => {
        setSelectedReportId(null)
        clearGeneratedData()
    }

    const handleBackToFilters = () => {
        clearGeneratedData()
    }

    const handleDownloadExcel = () => {
        try {
            const wb = XLSX.utils.book_new()
            const dateTag = format(new Date(), 'yyyy-MM-dd')
            let fileName = `Reporte_${selectedReportId}_${dateTag}.xlsx`

            if (selectedReportId === 'income-expense' && incomeExpenseData) {
                const usdRows = (incomeExpenseData.dataUsd || []).map((row) => ({
                    Fecha: row.date || '',
                    Inquilino: row.tenantName || '',
                    Concepto: formatPaymentConcept(row.concept || ''),
                    "Ingreso (USD)": Number(row.credit || 0),
                    "Equivalente (Bs)": Number(row.originalAmount || 0),
                    Tasa: row.rate || '',
                }))
                const bsRows = (incomeExpenseData.dataBs || []).map((row) => ({
                    Fecha: row.date || '',
                    Inquilino: row.tenantName || '',
                    Concepto: formatPaymentConcept(row.concept || ''),
                    "Monto (Bs)": Number(row.originalAmount || 0),
                    "Equivalente (USD)": Number(row.incomeUsd || 0),
                    Tasa: row.rate || '',
                }))
                const expRows = (incomeExpenseData.dataExpenses || []).map((row) => ({
                    Fecha: row.date || '',
                    Categoría: row.category || '',
                    Descripción: row.description || '',
                    Estado: row.status || '',
                    "Monto (USD)": Number(row.amount || 0),
                    "Monto (Bs)": Number(row.originalAmount || 0),
                    Tasa: row.rate || '',
                }))
                const distRows = (incomeExpenseData.dataDistribution || []).map((row) => ({
                    Propietario: row.owner || '',
                    Inmueble: row.property || '',
                    "Participación (%)": row.percentage ?? '',
                    "Monto (USD)": Number(row.amount || 0),
                }))

                XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(usdRows.length ? usdRows : [{ Info: 'Sin ingresos en USD' }]), "Ingresos USD")
                XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(bsRows.length ? bsRows : [{ Info: 'Sin ingresos en Bs' }]), "Ingresos Bs")
                XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(expRows.length ? expRows : [{ Info: 'Sin egresos' }]), "Egresos")
                if (distRows.length > 0) {
                    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(distRows), "Distribución")
                }
                fileName = `Ingresos_Egresos_${filters.year}_${dateTag}.xlsx`
            } else if (selectedReportId === 'occupancy' && operationalData) {
                const rows = operationalData.map((row) => ({
                    Inmueble: row.property || '',
                    Unidad: row.unit || '',
                    Inquilino: row.tenant || '-',
                    "Cédula / RIF": row.docId || '-',
                    "Canon (USD)": Number(row.rent || 0),
                    Estado: row.status || '',
                    Teléfono: row.phone || '',
                    Correo: row.email || '',
                }))
                XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), "Ocupación")
                fileName = `Reporte_Ocupacion_${dateTag}.xlsx`
            } else if (selectedReportId === 'delinquency' && operationalData) {
                const rows = operationalData.map((row) => ({
                    Inmueble: row.property || '',
                    Inquilino: row.tenant || '',
                    Unidad: row.unit || '',
                    "Inicio contrato": row.startDate || '',
                    "Fin contrato": row.endDate || '',
                    "Canon (USD)": Number(row.rent || 0),
                    "Meses atrasados": row.months ?? 0,
                    "Deuda total (USD)": Number(row.debt || 0),
                }))
                XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.length ? rows : [{ Info: 'Sin morosidad registrada' }]), "Morosidad")
                fileName = `Reporte_Morosidad_${dateTag}.xlsx`
            } else if (selectedReportId === 'maintenance' && maintenanceData) {
                const rows = maintenanceData.map((item) => ({
                    Fecha: item.created_at ? item.created_at.split('T')[0] : '',
                    Inmueble: item.properties?.name || '',
                    Asunto: item.title || '',
                    Prioridad: item.priority === 'high' ? 'Alta' : item.priority || '',
                    Estado: item.status || '',
                }))
                XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.length ? rows : [{ Info: 'Sin solicitudes' }]), "Mantenimiento")
                fileName = `Reporte_Mantenimiento_${dateTag}.xlsx`
            } else if (selectedReportId === 'performance' && performanceData) {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const rows: Record<string, any>[] = []
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                ;(performanceData.groups || []).forEach((group: any) => {
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    ;(group.properties || []).forEach((prop: any) => {
                        rows.push({
                            Propietario: group.ownerName || '',
                            Inmueble: prop.name || '',
                            "Participación (%)": prop.percentage ?? 100,
                            "Ingresos (USD)": Number(prop.income || 0),
                            "Ingresos (Bs)": Number(prop.incomeBs || 0),
                            "Egresos (USD)": Number(prop.expense || 0),
                            "Egresos (Bs)": Number(prop.expenseBs || 0),
                            "Utilidad (USD)": Number(prop.net || 0),
                            "Utilidad (Bs)": Number(prop.netBs || 0),
                        })
                    })
                    if (group.unassigned && (group.unassigned.expense > 0 || group.unassigned.income > 0)) {
                        rows.push({
                            Propietario: group.ownerName || '',
                            Inmueble: 'Gastos generales (administrativos)',
                            "Participación (%)": '-',
                            "Ingresos (USD)": Number(group.unassigned.income || 0),
                            "Ingresos (Bs)": Number(group.unassigned.incomeBs || 0),
                            "Egresos (USD)": Number(group.unassigned.expense || 0),
                            "Egresos (Bs)": Number(group.unassigned.expenseBs || 0),
                            "Utilidad (USD)": Number(group.unassigned.net || 0),
                            "Utilidad (Bs)": Number(group.unassigned.netBs || 0),
                        })
                    }
                })
                XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.length ? rows : [{ Info: 'Sin datos de rendimiento' }]), "Rendimiento")
                fileName = `Rendimiento_Propiedades_${dateTag}.xlsx`
            } else if (selectedReportId === 'unit-history' && unitHistoryData) {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const rows: Record<string, any>[] = []
                unitHistoryData.forEach((unitData) => {
                    const propertyName = unitData.properties?.name || ''
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    ;(unitData.contracts || []).forEach((c: any) => {
                        const tenant = Array.isArray(c.tenants) ? c.tenants[0] : c.tenants
                        rows.push({
                            Inmueble: propertyName,
                            Unidad: unitData.name || '',
                            Inquilino: tenant?.name || 'Desconocido',
                            Estado: c.status || '',
                            "Fecha inicio": c.start_date || '',
                            "Fecha fin": c.end_date || 'Indefinido',
                            "Canon (USD)": Number(c.rent_amount || 0),
                        })
                    })
                })
                XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.length ? rows : [{ Info: 'Sin contratos registrados' }]), "Histórico Contratos")
                fileName = `Historico_Contratos_${dateTag}.xlsx`
            } else {
                toast.error('No hay datos cargados para exportar.')
                return
            }

            XLSX.writeFile(wb, fileName)
            toast.success('Archivo Excel descargado.')
        } catch (err) {
            console.error('Excel export error:', err)
            toast.error('No se pudo generar el archivo Excel.')
        }
    }

    const toggleProperty = (value: string) => {
        setFilters((prev) => {
            const current = prev.properties
            if (current.includes(value)) {
                return { ...prev, properties: current.filter((p) => p !== value), units: [] }
            }
            return { ...prev, properties: [...current, value] }
        })
    }

    const toggleAllProperties = () => {
        setFilters((prev) => {
            const allSelectableIds = selectableProperties.map((p) => p.id)
            const areAllSelected =
                allSelectableIds.every((id) => prev.properties.includes(id)) && allSelectableIds.length > 0

            if (areAllSelected) {
                return {
                    ...prev,
                    properties: prev.properties.filter((id) => !allSelectableIds.includes(id)),
                    units: [],
                }
            }
            return {
                ...prev,
                properties: Array.from(new Set([...prev.properties, ...allSelectableIds])),
            }
        })
    }

    const toggleOwner = (value: string) => {
        setFilters((prev) => {
            const isRemoving = prev.owners.includes(value)
            const newOwners = isRemoving
                ? prev.owners.filter((o) => o !== value)
                : [...prev.owners, value]

            let newProperties = prev.properties
            if (newOwners.length > 0) {
                const selectedOwnersData = owners.filter((o) => newOwners.includes(o.id))
                const validPropertyIds = new Set<string>()
                selectedOwnersData.forEach((o) => o.properties?.forEach((p) => validPropertyIds.add(p.id)))
                newProperties = prev.properties.filter((id) => validPropertyIds.has(id))
            }

            return { ...prev, owners: newOwners, properties: newProperties, units: [] }
        })
    }

    const toggleAllOwners = () => {
        setFilters((prev) => {
            const areAllSelected = prev.owners.length === owners.length
            const newOwners = areAllSelected ? [] : owners.map((o) => o.id)

            let newProperties = prev.properties
            if (newOwners.length > 0) {
                const validPropertyIds = new Set<string>()
                owners.forEach((o) => o.properties?.forEach((p) => validPropertyIds.add(p.id)))
                newProperties = prev.properties.filter((id) => validPropertyIds.has(id))
            }

            return { ...prev, owners: newOwners, properties: newProperties, units: [] }
        })
    }

    const toggleMonth = (value: string) => {
        setFilters((prev) => {
            const current = prev.months
            return {
                ...prev,
                months: current.includes(value)
                    ? current.filter((m) => m !== value)
                    : [...current, value],
            }
        })
    }

    const toggleAllMonths = () => {
        setFilters((prev) => ({
            ...prev,
            months: prev.months.length === ALL_MONTHS.length ? [] : [...ALL_MONTHS],
        }))
    }

    const toggleUnit = (id: string) => {
        setFilters((prev) => ({
            ...prev,
            units: prev.units.includes(id)
                ? prev.units.filter((u) => u !== id)
                : [...prev.units, id],
        }))
    }

    const toggleAllUnits = () => {
        setFilters((prev) => ({
            ...prev,
            units: prev.units.length === availableUnits.length ? [] : availableUnits.map((u) => u.id),
        }))
    }

    const selectedReport = REPORT_TYPES.find((r) => r.id === selectedReportId)
    const isDateRangeReport =
        selectedReportId === 'delinquency' ||
        selectedReportId === 'occupancy' ||
        selectedReportId === 'performance'

    const activePeriodLabel =
        selectedReportId === 'unit-history'
            ? 'Histórico completo'
            : isDateRangeReport
                ? `${format(filters.startDate, "dd/MM/yyyy")} — ${format(filters.endDate, "dd/MM/yyyy")}`
                : formatPeriod(filters.months, filters.year)

    if (!isMounted) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" />
            </div>
        )
    }

    const financialReports = REPORT_TYPES.filter((r) => r.group === 'financial')
    const operationalReports = REPORT_TYPES.filter((r) => r.group === 'operational')

    return (
        <div className="container mx-auto p-4 sm:p-6 space-y-6">
            {/* HEADER */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="space-y-1">
                    {selectedReportId && (
                        <button
                            type="button"
                            onClick={handleBackToSelection}
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors mb-1"
                        >
                            <ArrowLeft className="h-3.5 w-3.5" />
                            Catálogo de reportes
                        </button>
                    )}
                    <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
                        {selectedReport ? selectedReport.title : 'Reportes'}
                    </h1>
                    <p className="text-sm text-muted-foreground">
                        {selectedReport
                            ? selectedReport.description
                            : 'Genera informes financieros y operativos listos para imprimir o exportar a Excel.'}
                    </p>
                </div>

                {selectedReportId && isGenerated && (
                    <Button variant="outline" size="sm" onClick={handleBackToFilters}>
                        <Filter className="mr-1.5 h-3.5 w-3.5" />
                        Cambiar filtros
                    </Button>
                )}
            </div>

            {/* STEP 1: STRUCTURED REPORT DIRECTORY */}
            {!selectedReportId && (
                <div className="space-y-8">
                    <section className="space-y-3">
                        <div className="border-b pb-2">
                            <h2 className="text-sm font-semibold text-foreground">
                                Financieros y estados de cuenta
                            </h2>
                            <p className="text-xs text-muted-foreground mt-0.5">
                                Ingresos, egresos, rentabilidad y cortes individuales en USD y Bs.
                            </p>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {financialReports.map((report) => {
                                const Icon = report.icon
                                return (
                                    <button
                                        key={report.id}
                                        type="button"
                                        onClick={() => handleSelectReport(report.id)}
                                        className="group flex items-start gap-4 rounded-xl border bg-card p-4 text-left transition-colors hover:border-foreground/30 hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                    >
                                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border bg-background">
                                            <Icon className={cn("h-5 w-5", report.accentClass)} />
                                        </div>
                                        <div className="min-w-0 flex-1 space-y-1">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="font-semibold text-sm text-foreground">
                                                    {report.title}
                                                </span>
                                                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
                                            </div>
                                            <p className="text-xs text-muted-foreground leading-relaxed">
                                                {report.description}
                                            </p>
                                        </div>
                                    </button>
                                )
                            })}
                        </div>
                    </section>

                    <section className="space-y-3">
                        <div className="border-b pb-2">
                            <h2 className="text-sm font-semibold text-foreground">
                                Operativos y trazabilidad
                            </h2>
                            <p className="text-xs text-muted-foreground mt-0.5">
                                Control de morosidad, ocupación de unidades, mantenimiento e historial contractual.
                            </p>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {operationalReports.map((report) => {
                                const Icon = report.icon
                                return (
                                    <button
                                        key={report.id}
                                        type="button"
                                        onClick={() => handleSelectReport(report.id)}
                                        className="group flex items-start gap-4 rounded-xl border bg-card p-4 text-left transition-colors hover:border-foreground/30 hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                    >
                                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border bg-background">
                                            <Icon className={cn("h-5 w-5", report.accentClass)} />
                                        </div>
                                        <div className="min-w-0 flex-1 space-y-1">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="font-semibold text-sm text-foreground">
                                                    {report.title}
                                                </span>
                                                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
                                            </div>
                                            <p className="text-xs text-muted-foreground leading-relaxed">
                                                {report.description}
                                            </p>
                                        </div>
                                    </button>
                                )
                            })}
                        </div>
                    </section>
                </div>
            )}

            {/* STEP 2: FILTERS & CONFIGURATION */}
            {selectedReportId && !isGenerated && (
                <div className="max-w-2xl mx-auto">
                    <Card className="overflow-hidden">
                        <CardHeader className="border-b bg-muted/20 pb-4">
                            <div className="flex items-center gap-3">
                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border bg-background">
                                    {selectedReport && (
                                        <selectedReport.icon className={cn("h-5 w-5", selectedReport.accentClass)} />
                                    )}
                                </div>
                                <div>
                                    <CardTitle className="text-base font-semibold">
                                        Parámetros del reporte
                                    </CardTitle>
                                    <CardDescription className="text-xs">
                                        Define período y alcance antes de generar la vista previa.
                                    </CardDescription>
                                </div>
                            </div>
                        </CardHeader>

                        <CardContent className="p-6 space-y-5">
                            {/* Period Block */}
                            {selectedReportId === 'unit-history' ? (
                                <div className="rounded-lg border bg-muted/30 px-3.5 py-3 text-xs text-muted-foreground">
                                    Selecciona primero uno o más inmuebles para elegir las unidades a consultar en el historial completo.
                                </div>
                            ) : isDateRangeReport ? (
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
                                            <Label htmlFor="report-start" className="text-xs text-muted-foreground">
                                                Desde
                                            </Label>
                                            <Input
                                                id="report-start"
                                                type="date"
                                                value={format(filters.startDate, "yyyy-MM-dd")}
                                                onChange={(e) =>
                                                    e.target.value &&
                                                    setFilters({ ...filters, startDate: parseLocalDate(e.target.value) })
                                                }
                                            />
                                        </div>
                                        <div className="space-y-1.5">
                                            <Label htmlFor="report-end" className="text-xs text-muted-foreground">
                                                Hasta
                                            </Label>
                                            <Input
                                                id="report-end"
                                                type="date"
                                                value={format(filters.endDate, "yyyy-MM-dd")}
                                                onChange={(e) =>
                                                    e.target.value &&
                                                    setFilters({ ...filters, endDate: parseLocalDate(e.target.value) })
                                                }
                                            />
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div className="space-y-1.5">
                                        <div className="flex items-center justify-between">
                                            <Label className="text-xs font-medium text-muted-foreground">Meses</Label>
                                            <button
                                                type="button"
                                                onClick={toggleAllMonths}
                                                className="text-[11px] text-muted-foreground hover:text-foreground transition-colors"
                                            >
                                                {filters.months.length === ALL_MONTHS.length ? 'Limpiar' : 'Todo el año'}
                                            </button>
                                        </div>
                                        <Popover open={openMonthSelect} onOpenChange={setOpenMonthSelect}>
                                            <PopoverTrigger asChild>
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    role="combobox"
                                                    aria-expanded={openMonthSelect}
                                                    className="w-full justify-between font-normal"
                                                >
                                                    <span className="truncate">
                                                        {filters.months.length === 0
                                                            ? "Seleccionar mes(es)..."
                                                            : filters.months.length === ALL_MONTHS.length
                                                                ? "Todo el año"
                                                                : filters.months.length === 1
                                                                    ? filters.months[0]
                                                                    : `${filters.months.length} meses seleccionados`}
                                                    </span>
                                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                </Button>
                                            </PopoverTrigger>
                                            <PopoverContent className="w-[260px] p-0" align="start">
                                                <Command>
                                                    <CommandInput placeholder="Buscar mes..." />
                                                    <CommandList>
                                                        <CommandEmpty>No encontrado.</CommandEmpty>
                                                        <CommandGroup>
                                                            <CommandItem onSelect={toggleAllMonths} className="font-medium">
                                                                <Check
                                                                    className={cn(
                                                                        "mr-2 h-4 w-4",
                                                                        filters.months.length === ALL_MONTHS.length
                                                                            ? "opacity-100"
                                                                            : "opacity-0"
                                                                    )}
                                                                />
                                                                Todo el año
                                                            </CommandItem>
                                                            {ALL_MONTHS.map((month) => (
                                                                <CommandItem
                                                                    key={month}
                                                                    value={month}
                                                                    onSelect={() => toggleMonth(month)}
                                                                >
                                                                    <Check
                                                                        className={cn(
                                                                            "mr-2 h-4 w-4",
                                                                            filters.months.includes(month)
                                                                                ? "opacity-100"
                                                                                : "opacity-0"
                                                                        )}
                                                                    />
                                                                    {month}
                                                                </CommandItem>
                                                            ))}
                                                        </CommandGroup>
                                                    </CommandList>
                                                </Command>
                                            </PopoverContent>
                                        </Popover>
                                    </div>

                                    <div className="space-y-1.5">
                                        <Label className="text-xs font-medium text-muted-foreground">Año</Label>
                                        <Select
                                            value={filters.year}
                                            onValueChange={(v) => setFilters({ ...filters, year: v })}
                                        >
                                            <SelectTrigger>
                                                <SelectValue placeholder="Seleccione año" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {Array.from(
                                                    { length: 11 },
                                                    (_, i) => new Date().getFullYear() - 5 + i
                                                ).map((year) => (
                                                    <SelectItem key={year} value={year.toString()}>
                                                        {year}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                </div>
                            )}

                            {/* Owners & Properties Grid */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                    <Label className="text-xs font-medium text-muted-foreground">
                                        Propietarios (opcional)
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
                                                    {filters.owners.length === 0
                                                        ? "Todos los propietarios"
                                                        : filters.owners.length === owners.length
                                                            ? "Todos los propietarios"
                                                            : `${filters.owners.length} seleccionado(s)`}
                                                </span>
                                                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                            </Button>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-[280px] p-0" align="start">
                                            <Command>
                                                <CommandInput placeholder="Buscar propietario..." />
                                                <CommandList>
                                                    <CommandEmpty>No se encontraron propietarios.</CommandEmpty>
                                                    <CommandGroup>
                                                        <CommandItem onSelect={toggleAllOwners} className="font-medium">
                                                            <Check
                                                                className={cn(
                                                                    "mr-2 h-4 w-4",
                                                                    filters.owners.length === owners.length && owners.length > 0
                                                                        ? "opacity-100"
                                                                        : "opacity-0"
                                                                )}
                                                            />
                                                            Todos los propietarios
                                                        </CommandItem>
                                                        {owners.map((owner) => (
                                                            <CommandItem
                                                                key={owner.id}
                                                                value={owner.name}
                                                                onSelect={() => toggleOwner(owner.id)}
                                                            >
                                                                <Check
                                                                    className={cn(
                                                                        "mr-2 h-4 w-4",
                                                                        filters.owners.includes(owner.id)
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

                                <div className="space-y-1.5">
                                    <Label className="text-xs font-medium text-muted-foreground">
                                        Inmuebles {selectedReportId === 'unit-history' ? '' : '(opcional)'}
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
                                                    {filters.properties.length === 0
                                                        ? selectedReportId === 'unit-history'
                                                            ? "Seleccionar inmueble..."
                                                            : "Todos los inmuebles"
                                                        : filters.properties.length === selectableProperties.length
                                                            ? "Todos los inmuebles"
                                                            : `${filters.properties.length} seleccionado(s)`}
                                                </span>
                                                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                            </Button>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-[280px] p-0" align="start">
                                            <Command key={filters.owners.join(',')}>
                                                <CommandInput placeholder="Buscar inmueble..." />
                                                <CommandList>
                                                    <CommandEmpty>No se encontraron inmuebles.</CommandEmpty>
                                                    <CommandGroup>
                                                        <CommandItem onSelect={toggleAllProperties} className="font-medium">
                                                            <Check
                                                                className={cn(
                                                                    "mr-2 h-4 w-4",
                                                                    filters.properties.length === selectableProperties.length &&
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
                                                                        filters.properties.includes(property.id)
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

                            {/* Units selector for Unit History */}
                            {selectedReportId === 'unit-history' && (
                                <div className="space-y-1.5">
                                    <Label className="text-xs font-medium text-muted-foreground">
                                        Unidades a consultar
                                    </Label>
                                    <Popover open={openUnitSelect} onOpenChange={setOpenUnitSelect}>
                                        <PopoverTrigger asChild>
                                            <Button
                                                type="button"
                                                variant="outline"
                                                role="combobox"
                                                aria-expanded={openUnitSelect}
                                                className="w-full justify-between font-normal"
                                                disabled={availableUnits.length === 0}
                                            >
                                                <span className="truncate">
                                                    {filters.units.length === 0
                                                        ? availableUnits.length > 0
                                                            ? "Seleccionar unidades..."
                                                            : "Primero selecciona un inmueble"
                                                        : filters.units.length === availableUnits.length
                                                            ? "Todas las unidades seleccionadas"
                                                            : `${filters.units.length} unidad(es) seleccionada(s)`}
                                                </span>
                                                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                            </Button>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-[300px] p-0" align="start">
                                            <Command key={filters.properties.join(',')}>
                                                <CommandInput placeholder="Buscar unidad..." />
                                                <CommandList>
                                                    <CommandEmpty>No se encontraron unidades.</CommandEmpty>
                                                    <CommandGroup>
                                                        <CommandItem onSelect={toggleAllUnits} className="font-medium">
                                                            <Check
                                                                className={cn(
                                                                    "mr-2 h-4 w-4",
                                                                    filters.units.length === availableUnits.length &&
                                                                        availableUnits.length > 0
                                                                        ? "opacity-100"
                                                                        : "opacity-0"
                                                                )}
                                                            />
                                                            Todas las unidades
                                                        </CommandItem>
                                                        {availableUnits.map((u) => (
                                                            <CommandItem
                                                                key={u.id}
                                                                value={`${u.name} ${u.propertyName || ''}`}
                                                                onSelect={() => toggleUnit(u.id)}
                                                            >
                                                                <Check
                                                                    className={cn(
                                                                        "mr-2 h-4 w-4",
                                                                        filters.units.includes(u.id)
                                                                            ? "opacity-100"
                                                                            : "opacity-0"
                                                                    )}
                                                                />
                                                                <span>{u.name}</span>
                                                                {u.propertyName && filters.properties.length > 1 && (
                                                                    <span className="ml-auto text-xs text-muted-foreground">
                                                                        {u.propertyName}
                                                                    </span>
                                                                )}
                                                            </CommandItem>
                                                        ))}
                                                    </CommandGroup>
                                                </CommandList>
                                            </Command>
                                        </PopoverContent>
                                    </Popover>
                                </div>
                            )}

                            {/* Criteria Summary Strip */}
                            <div className="rounded-lg border bg-muted/30 px-4 py-3 text-xs space-y-1.5">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-muted-foreground">Período</span>
                                    <span className="font-medium text-foreground text-right tabular-nums">
                                        {activePeriodLabel}
                                    </span>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-muted-foreground">Inmuebles</span>
                                    <span className="font-medium text-foreground text-right">
                                        {filters.properties.length === 0
                                            ? "Todos los disponibles"
                                            : filters.properties.length === selectableProperties.length
                                                ? "Todos los filtrados"
                                                : `${filters.properties.length} seleccionado(s)`}
                                    </span>
                                </div>
                                {filters.owners.length > 0 && (
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-muted-foreground">Propietarios</span>
                                        <span className="font-medium text-foreground text-right">
                                            {filters.owners.length === owners.length
                                                ? "Todos"
                                                : `${filters.owners.length} seleccionado(s)`}
                                        </span>
                                    </div>
                                )}
                            </div>
                        </CardContent>

                        <CardFooter className="flex items-center justify-between border-t bg-muted/20 px-6 py-4">
                            <Button type="button" variant="outline" onClick={handleBackToSelection}>
                                Cancelar
                            </Button>
                            <Button
                                type="button"
                                onClick={handleGenerate}
                                disabled={
                                    isLoading ||
                                    (selectedReportId === 'unit-history' && filters.units.length === 0)
                                }
                            >
                                {isLoading ? (
                                    <>
                                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                        Generando...
                                    </>
                                ) : (
                                    <>
                                        <FileText className="mr-2 h-4 w-4" />
                                        Generar reporte
                                    </>
                                )}
                            </Button>
                        </CardFooter>
                    </Card>
                </div>
            )}

            {/* STEP 3: REPORT PREVIEW */}
            {selectedReportId && isGenerated && (
                <div className="space-y-4">
                    {/* Document Action Bar */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3">
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm">
                            <span className="text-muted-foreground">
                                Período: <strong className="text-foreground font-medium tabular-nums">{activePeriodLabel}</strong>
                            </span>
                            {filters.properties.length > 0 && (
                                <span className="text-muted-foreground">
                                    Alcance: <strong className="text-foreground font-medium">{filters.properties.length} inmueble(s)</strong>
                                </span>
                            )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                            <Button variant="outline" size="sm" onClick={handleDownloadExcel}>
                                <FileSpreadsheet className="mr-1.5 h-4 w-4" />
                                Exportar Excel
                            </Button>
                            <Button size="sm" onClick={() => handlePrintReport()} disabled={isLoading}>
                                <PrinterIcon className="mr-1.5 h-4 w-4" />
                                Imprimir / PDF
                            </Button>
                        </div>
                    </div>

                    {/* Executive Document Tray */}
                    <div className="rounded-xl border bg-muted/40 p-3 sm:p-6 overflow-x-auto">
                        <div className="min-w-[800px] mx-auto bg-white rounded-md shadow-sm overflow-hidden">
                            {selectedReportId === 'income-expense' && incomeExpenseData && (
                                <IncomeExpenseReport
                                    ref={componentRef}
                                    month={formatPeriod(filters.months, filters.year)}
                                    year=""
                                    dataUsd={incomeExpenseData.dataUsd}
                                    dataBs={incomeExpenseData.dataBs}
                                    dataExpenses={incomeExpenseData.dataExpenses}
                                    dataDistribution={incomeExpenseData.dataDistribution}
                                />
                            )}
                            {selectedReportId === 'occupancy' && operationalData && (
                                <OperationalReport
                                    ref={componentRef}
                                    type="occupancy"
                                    data={operationalData}
                                    period={`Desde: ${format(filters.startDate, "dd/MM/yyyy")} Hasta: ${format(filters.endDate, "dd/MM/yyyy")}`}
                                />
                            )}
                            {selectedReportId === 'delinquency' && operationalData && (
                                <OperationalReport
                                    ref={componentRef}
                                    type="delinquency"
                                    data={operationalData}
                                    period={`Desde: ${format(filters.startDate, "dd/MM/yyyy")} Hasta: ${format(filters.endDate, "dd/MM/yyyy")}`}
                                />
                            )}
                            {selectedReportId === 'maintenance' && maintenanceData && (
                                <MaintenanceReport
                                    ref={componentRef}
                                    data={maintenanceData}
                                    period={formatPeriod(filters.months, filters.year)}
                                />
                            )}
                            {selectedReportId === 'performance' && performanceData && (
                                <PropertyPerformanceReport
                                    ref={componentRef}
                                    data={performanceData}
                                    period={`Desde: ${format(filters.startDate, "dd/MM/yyyy")} Hasta: ${format(filters.endDate, "dd/MM/yyyy")}`}
                                />
                            )}
                            {selectedReportId === 'unit-history' && unitHistoryData && (
                                <UnitHistoryReport
                                    ref={componentRef}
                                    data={unitHistoryData}
                                />
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}
