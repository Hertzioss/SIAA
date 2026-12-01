'use client'

import { useState, useRef, useEffect } from "react"
import { useRouter } from "next/navigation"
import { useTenantStatement } from "@/hooks/use-tenant-statement"
import { TenantStatementReport } from "@/components/reports/tenant-statement-report"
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
    Mail,
    Check,
    ChevronsUpDown,
    Printer,
    Filter,
    UserCheck,
    AlertTriangle,
} from "lucide-react"
import { format, startOfMonth, endOfMonth, subMonths, startOfYear, endOfYear } from "date-fns"
import { cn, parseLocalDate, formatCurrencyLabel } from "@/lib/utils"
import { toast } from "sonner"
import * as XLSX from 'xlsx'
import { useReactToPrint } from "react-to-print"
import { supabase } from "@/lib/supabase"

interface TenantOption {
    id: string
    name: string
    doc_id: string | null
    email: string | null
}

export default function TenantStatementPage() {
    const router = useRouter()
    const { statementData, loading, filters, setFilters, generateStatement, sendStatementEmail } = useTenantStatement()
    const [reportGenerated, setReportGenerated] = useState(false)
    const [openTenantSelect, setOpenTenantSelect] = useState(false)
    const [tenants, setTenants] = useState<TenantOption[]>([])
    const [sendingEmail, setSendingEmail] = useState(false)
    const componentRef = useRef<HTMLDivElement>(null)

    useEffect(() => {
        const fetchTenants = async () => {
            const { data } = await supabase
                .from('tenants')
                .select('id, name, doc_id, email')
                .order('name')
            setTenants((data as TenantOption[]) || [])
        }
        fetchTenants()
    }, [])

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
        const result = await generateStatement()
        if (result) setReportGenerated(true)
    }

    const handleSendEmail = async () => {
        if (!statementData) return
        setSendingEmail(true)
        await sendStatementEmail(statementData)
        setSendingEmail(false)
    }

    const handlePrint = useReactToPrint({
        contentRef: componentRef,
        documentTitle: `Estado_Cuenta_${statementData?.tenantName || 'Inquilino'}`,
    })

    const handleExport = () => {
        if (!statementData || statementData.payments.length === 0) {
            toast.error("No hay datos para exportar")
            return
        }

        const exportData = statementData.payments.map((p) => ({
            "Fecha": p.date,
            "Concepto": p.concept,
            "Propiedad": p.property,
            "Unidad": p.unit,
            "Método": p.method,
            "Referencia": p.reference,
            "Monto ($)": p.amount,
            "Moneda Original": formatCurrencyLabel(p.currency),
            "Monto Original": p.amountOriginal,
        }))

        const ws = XLSX.utils.json_to_sheet(exportData)
        const wb = XLSX.utils.book_new()
        XLSX.utils.book_append_sheet(wb, ws, "Estado de Cuenta")
        XLSX.writeFile(
            wb,
            `Estado_Cuenta_${statementData.tenantName}_${format(filters.startDate, "dd-MM-yyyy")}_${format(filters.endDate, "dd-MM-yyyy")}.xlsx`
        )
        toast.success("Exportado con éxito")
    }

    const handleBackToFilters = () => {
        setReportGenerated(false)
    }

    const selectedTenant = tenants.find((t) => t.id === filters.tenantId)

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
                        Estado de cuenta de inquilinos
                    </h1>
                    <p className="text-sm text-muted-foreground">
                        Detalle de pagos registrados, referencias y balance individual por período.
                    </p>
                </div>

                {reportGenerated && (
                    <Button variant="outline" size="sm" onClick={handleBackToFilters}>
                        <Filter className="mr-1.5 h-3.5 w-3.5" />
                        Cambiar filtros
                    </Button>
                )}
            </div>

            {/* STEP 1: Filters */}
            {!reportGenerated && (
                <div className="max-w-2xl mx-auto">
                    <Card className="overflow-hidden">
                        <CardHeader className="border-b bg-muted/20 pb-4">
                            <div className="flex items-center gap-3">
                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border bg-background">
                                    <UserCheck className="h-5 w-5 text-teal-700 dark:text-teal-400" />
                                </div>
                                <div>
                                    <CardTitle className="text-base font-semibold">
                                        Parámetros del estado de cuenta
                                    </CardTitle>
                                    <CardDescription className="text-xs">
                                        Selecciona el inquilino y el rango de fechas a consultar.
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
                                        <Label htmlFor="tenant-report-start" className="text-xs text-muted-foreground">
                                            Desde
                                        </Label>
                                        <Input
                                            id="tenant-report-start"
                                            type="date"
                                            value={format(filters.startDate, "yyyy-MM-dd")}
                                            onChange={(e) =>
                                                e.target.value &&
                                                setFilters((prev) => ({ ...prev, startDate: parseLocalDate(e.target.value) }))
                                            }
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label htmlFor="tenant-report-end" className="text-xs text-muted-foreground">
                                            Hasta
                                        </Label>
                                        <Input
                                            id="tenant-report-end"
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

                            {/* Tenant Selector */}
                            <div className="space-y-1.5">
                                <Label className="text-xs font-medium text-muted-foreground">
                                    Inquilino
                                </Label>
                                <Popover open={openTenantSelect} onOpenChange={setOpenTenantSelect}>
                                    <PopoverTrigger asChild>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            role="combobox"
                                            aria-expanded={openTenantSelect}
                                            className="w-full justify-between font-normal"
                                        >
                                            <span className="truncate">
                                                {selectedTenant
                                                    ? `${selectedTenant.name}${selectedTenant.doc_id ? ` (${selectedTenant.doc_id})` : ''}`
                                                    : "Seleccionar inquilino..."}
                                            </span>
                                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-[340px] p-0" align="start">
                                        <Command>
                                            <CommandInput placeholder="Buscar por nombre o cédula..." />
                                            <CommandList>
                                                <CommandEmpty>No encontrado.</CommandEmpty>
                                                <CommandGroup>
                                                    {tenants.map((tenant) => (
                                                        <CommandItem
                                                            key={tenant.id}
                                                            value={`${tenant.name} ${tenant.doc_id || ''}`}
                                                            onSelect={() => {
                                                                setFilters((prev) => ({ ...prev, tenantId: tenant.id }))
                                                                setOpenTenantSelect(false)
                                                            }}
                                                        >
                                                            <Check
                                                                className={cn(
                                                                    "mr-2 h-4 w-4 shrink-0",
                                                                    filters.tenantId === tenant.id
                                                                        ? "opacity-100"
                                                                        : "opacity-0"
                                                                )}
                                                            />
                                                            <div className="min-w-0">
                                                                <span className="font-medium text-sm">{tenant.name}</span>
                                                                {tenant.doc_id && (
                                                                    <span className="text-muted-foreground text-xs ml-2 tabular-nums">
                                                                        {tenant.doc_id}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </CommandItem>
                                                    ))}
                                                </CommandGroup>
                                            </CommandList>
                                        </Command>
                                    </PopoverContent>
                                </Popover>
                            </div>

                            {/* Missing Email Warning */}
                            {selectedTenant && !selectedTenant.email && (
                                <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50/70 dark:border-amber-900/60 dark:bg-amber-950/30 p-3 text-xs text-amber-800 dark:text-amber-300">
                                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                                    <span>
                                        Este inquilino no tiene correo registrado. Podrás imprimir o exportar a Excel, pero el envío por correo estará deshabilitado.
                                    </span>
                                </div>
                            )}
                        </CardContent>

                        <CardFooter className="flex items-center justify-between border-t bg-muted/20 px-6 py-4">
                            <Button type="button" variant="outline" onClick={() => router.push('/reports')}>
                                Cancelar
                            </Button>
                            <Button
                                type="button"
                                onClick={handleGenerate}
                                disabled={loading || !filters.tenantId}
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
            {reportGenerated && statementData && (
                <div className="space-y-4">
                    {/* Document Action Bar */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3">
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm">
                            <span className="text-muted-foreground">
                                Inquilino: <strong className="text-foreground font-medium">{statementData.tenantName}</strong>
                            </span>
                            <span className="text-muted-foreground">
                                Período: <strong className="text-foreground font-medium tabular-nums">{statementData.period}</strong>
                            </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={handleSendEmail}
                                disabled={sendingEmail || !statementData.tenantEmail}
                                title={!statementData.tenantEmail ? 'El inquilino no tiene correo registrado' : undefined}
                            >
                                {sendingEmail ? (
                                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                                ) : (
                                    <Mail className="mr-1.5 h-4 w-4" />
                                )}
                                Enviar por correo
                            </Button>
                            <Button variant="outline" size="sm" onClick={handleExport}>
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
                            <TenantStatementReport ref={componentRef} data={statementData} />
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}
