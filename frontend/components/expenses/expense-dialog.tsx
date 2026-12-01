'use client'

import { useState, useEffect, useMemo } from "react"
import { fetchBcvRate } from "@/services/exchange-rate"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { Property } from "@/types/property"
import { OwnerExpense, OwnerExpenseCategory, OwnerExpenseStatus } from "@/types/owner-expense"
import { Check, ChevronsUpDown, Printer, RefreshCw, Loader2 } from "lucide-react"
import { cn, formatCurrency, isBolivares } from "@/lib/utils"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Checkbox } from "@/components/ui/checkbox"

const STANDARD_CATEGORIES = ['withdrawal', 'maintenance', 'utilities', 'tax', 'fee'] as const

interface OwnerOption {
    id: string
    name: string
}

interface ExpenseDialogProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    mode: "create" | "edit"
    expense?: OwnerExpense
    properties: Property[]
    owners: OwnerOption[]
    onSubmit: (data: Record<string, unknown>) => Promise<OwnerExpense | void>
    onPrint?: (expense: OwnerExpense) => void
}

export function ExpenseDialog({
    open,
    onOpenChange,
    mode,
    expense,
    properties,
    owners,
    onSubmit,
    onPrint,
}: ExpenseDialogProps) {
    const [ownerId, setOwnerId] = useState("")
    const [propertyId, setPropertyId] = useState<string | null>(null)
    const [category, setCategory] = useState<string>("withdrawal")
    const [description, setDescription] = useState("")
    const [amount, setAmount] = useState("")
    const [currency, setCurrency] = useState<"USD" | "Bs" | "VES">("USD")
    const [exchangeRate, setExchangeRate] = useState("")
    const [date, setDate] = useState(() => new Date().toISOString().split('T')[0])
    const [status, setStatus] = useState<OwnerExpenseStatus>("paid")
    const [receiptUrl, setReceiptUrl] = useState("")
    const [loading, setLoading] = useState(false)
    const [fetchingRate, setFetchingRate] = useState(false)
    const [openOwnerSelect, setOpenOwnerSelect] = useState(false)
    const [customCategory, setCustomCategory] = useState("")
    const [printReceipt, setPrintReceipt] = useState(false)

    useEffect(() => {
        if (!open) return

        if (mode === 'edit' && expense) {
            setOwnerId(expense.owner_id)
            setPropertyId(expense.property_id || null)
            const isStd = STANDARD_CATEGORIES.includes(expense.category as (typeof STANDARD_CATEGORIES)[number])
            if (isStd) {
                setCategory(expense.category)
                setCustomCategory("")
            } else {
                setCategory("other")
                setCustomCategory(expense.category === 'other' ? "" : expense.category)
            }
            setDescription(expense.description || "")
            setAmount(expense.amount.toString())
            setCurrency(isBolivares(expense.currency) ? "VES" : (expense.currency || "USD"))
            setExchangeRate(expense.exchange_rate?.toString() || "")
            setDate(expense.date.split('T')[0])
            setStatus(expense.status)
            setReceiptUrl(expense.receipt_url || "")
            setPrintReceipt(false)
        } else {
            setOwnerId("")
            setPropertyId(null)
            setCategory("withdrawal")
            setCustomCategory("")
            setDescription("")
            setAmount("")
            setCurrency("USD")
            setDate(new Date().toISOString().split('T')[0])
            setStatus("paid")
            setReceiptUrl("")
            setPrintReceipt(false)
            setFetchingRate(true)
            fetchBcvRate()
                .then((rate) => {
                    if (rate) setExchangeRate(rate.toString())
                })
                .finally(() => setFetchingRate(false))
        }
    }, [open, mode, expense])

    const handleRefreshRate = async () => {
        setFetchingRate(true)
        try {
            const rate = await fetchBcvRate()
            if (rate) setExchangeRate(rate.toString())
        } finally {
            setFetchingRate(false)
        }
    }

    const equivalentPreview = useMemo(() => {
        const amt = parseFloat(amount)
        const rate = parseFloat(exchangeRate)
        if (!amt || amt <= 0 || !rate || rate <= 0) return null
        if (isBolivares(currency)) {
            return `≈ ${formatCurrency(amt / rate, 'USD')}`
        }
        return `≈ ${formatCurrency(amt * rate, 'Bs')}`
    }, [amount, exchangeRate, currency])

    const resolvedCategory = category === 'other' ? (customCategory.trim() || 'other') : category
    const canSubmit = !loading && Boolean(ownerId) && parseFloat(amount) > 0 && parseFloat(exchangeRate) > 0

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!canSubmit) return

        setLoading(true)
        try {
            const payload = {
                owner_id: ownerId,
                property_id: propertyId,
                category: resolvedCategory as OwnerExpenseCategory,
                description: description.trim(),
                amount: parseFloat(amount),
                currency,
                exchange_rate: exchangeRate ? parseFloat(exchangeRate) : null,
                date,
                status,
                receipt_url: receiptUrl || null,
            }
            const result = await onSubmit(payload)
            if (printReceipt && onPrint && result) {
                onPrint(result)
            }
            onOpenChange(false)
        } catch (error) {
            console.error(error)
        } finally {
            setLoading(false)
        }
    }

    const selectedOwnerName = owners.find((owner) => owner.id === ownerId)?.name

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[560px] p-0 gap-0 overflow-hidden">
                <DialogHeader className="px-6 pt-5 pb-4 border-b">
                    <DialogTitle className="text-lg font-semibold tracking-tight">
                        {mode === 'create' ? 'Registrar egreso de propietario' : 'Editar egreso'}
                    </DialogTitle>
                    <DialogDescription className="text-xs">
                        Registra retiros, gastos de mantenimiento u otras salidas asociadas a un propietario.
                    </DialogDescription>
                </DialogHeader>

                <form onSubmit={handleSubmit}>
                    <div className="px-6 py-5 space-y-4 max-h-[70vh] overflow-y-auto">
                        {/* Row 1: Date & Status */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                                <Label htmlFor="expense-date" className="text-xs font-medium text-muted-foreground">
                                    Fecha
                                </Label>
                                <Input
                                    id="expense-date"
                                    type="date"
                                    value={date}
                                    onChange={(e) => setDate(e.target.value)}
                                    required
                                />
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="expense-status" className="text-xs font-medium text-muted-foreground">
                                    Estado
                                </Label>
                                <Select value={status} onValueChange={(val) => setStatus(val as OwnerExpenseStatus)}>
                                    <SelectTrigger id="expense-status">
                                        <SelectValue placeholder="Seleccionar estado" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="paid">Pagado</SelectItem>
                                        <SelectItem value="pending">Pendiente</SelectItem>
                                        <SelectItem value="cancelled">Cancelado</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>

                        {/* Row 2: Owner & Property */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                                    <PopoverContent className="w-[260px] p-0" align="start">
                                        <Command>
                                            <CommandInput placeholder="Buscar propietario..." />
                                            <CommandList>
                                                <CommandEmpty>No se encontraron propietarios.</CommandEmpty>
                                                <CommandGroup>
                                                    {owners.map((owner) => (
                                                        <CommandItem
                                                            key={owner.id}
                                                            value={owner.name}
                                                            onSelect={() => {
                                                                setOwnerId(owner.id)
                                                                setOpenOwnerSelect(false)
                                                            }}
                                                        >
                                                            <Check
                                                                className={cn(
                                                                    "mr-2 h-4 w-4",
                                                                    ownerId === owner.id ? "opacity-100" : "opacity-0"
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
                                <Label htmlFor="expense-property" className="text-xs font-medium text-muted-foreground">
                                    Inmueble (opcional)
                                </Label>
                                <Select
                                    value={propertyId || "none"}
                                    onValueChange={(val) => setPropertyId(val === "none" ? null : val)}
                                >
                                    <SelectTrigger id="expense-property">
                                        <SelectValue placeholder="Sin inmueble específico" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="none">Sin inmueble específico</SelectItem>
                                        {properties.map((p) => (
                                            <SelectItem key={p.id} value={p.id}>
                                                {p.name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>

                        {/* Row 3: Financial block (Amount + Currency + Rate) */}
                        <div className="rounded-lg border bg-muted/30 p-3.5 space-y-3">
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                                <div className="sm:col-span-5 space-y-1.5">
                                    <Label htmlFor="expense-amount" className="text-xs font-medium text-muted-foreground">
                                        Monto
                                    </Label>
                                    <Input
                                        id="expense-amount"
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        value={amount}
                                        onChange={(e) => setAmount(e.target.value)}
                                        placeholder="0,00"
                                        className="bg-background tabular-nums"
                                        required
                                    />
                                </div>

                                <div className="sm:col-span-3 space-y-1.5">
                                    <Label htmlFor="expense-currency" className="text-xs font-medium text-muted-foreground">
                                        Moneda
                                    </Label>
                                    <Select
                                        value={currency}
                                        onValueChange={(val) => setCurrency(val as "USD" | "Bs" | "VES")}
                                    >
                                        <SelectTrigger id="expense-currency" className="bg-background">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="USD">USD ($)</SelectItem>
                                            <SelectItem value="VES">Bs</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>

                                <div className="sm:col-span-4 space-y-1.5">
                                    <div className="flex items-center justify-between">
                                        <Label htmlFor="expense-rate" className="text-xs font-medium text-muted-foreground">
                                            Tasa (Bs/USD)
                                        </Label>
                                        <button
                                            type="button"
                                            onClick={handleRefreshRate}
                                            disabled={fetchingRate}
                                            className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground transition-colors"
                                            title="Actualizar tasa BCV"
                                        >
                                            <RefreshCw className={cn("h-3 w-3", fetchingRate && "animate-spin")} />
                                            BCV
                                        </button>
                                    </div>
                                    <Input
                                        id="expense-rate"
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        value={exchangeRate}
                                        onChange={(e) => setExchangeRate(e.target.value)}
                                        placeholder="Ej: 45.50"
                                        className="bg-background tabular-nums"
                                        required
                                    />
                                </div>
                            </div>

                            {equivalentPreview && (
                                <div className="flex items-center justify-between border-t pt-2 text-xs text-muted-foreground">
                                    <span>Equivalente calculado</span>
                                    <span className="font-medium text-foreground tabular-nums">
                                        {equivalentPreview}
                                    </span>
                                </div>
                            )}
                        </div>

                        {/* Row 4: Category */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className={cn("space-y-1.5", category !== 'other' && "sm:col-span-2")}>
                                <Label htmlFor="expense-category" className="text-xs font-medium text-muted-foreground">
                                    Categoría
                                </Label>
                                <Select value={category} onValueChange={setCategory}>
                                    <SelectTrigger id="expense-category">
                                        <SelectValue placeholder="Seleccionar categoría" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="withdrawal">Retiro / Adelanto</SelectItem>
                                        <SelectItem value="maintenance">Mantenimiento</SelectItem>
                                        <SelectItem value="utilities">Servicios</SelectItem>
                                        <SelectItem value="tax">Impuestos</SelectItem>
                                        <SelectItem value="fee">Honorarios</SelectItem>
                                        <SelectItem value="other">Otros (especificar)</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>

                            {category === 'other' && (
                                <div className="space-y-1.5">
                                    <Label htmlFor="expense-custom-category" className="text-xs font-medium text-muted-foreground">
                                        Especificar categoría
                                    </Label>
                                    <Input
                                        id="expense-custom-category"
                                        placeholder="Ej: Condominio, pintura..."
                                        value={customCategory}
                                        onChange={(e) => setCustomCategory(e.target.value)}
                                    />
                                </div>
                            )}
                        </div>

                        {/* Row 5: Description */}
                        <div className="space-y-1.5">
                            <Label htmlFor="expense-description" className="text-xs font-medium text-muted-foreground">
                                Descripción
                            </Label>
                            <Textarea
                                id="expense-description"
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                placeholder="Detalle o concepto del egreso..."
                                rows={3}
                            />
                        </div>

                        {/* Print checkbox (create mode) */}
                        {mode === 'create' && (
                            <label
                                htmlFor="print-receipt"
                                className="flex items-center gap-2.5 rounded-lg border bg-muted/20 px-3.5 py-2.5 cursor-pointer hover:bg-muted/40 transition-colors"
                            >
                                <Checkbox
                                    id="print-receipt"
                                    checked={printReceipt}
                                    onCheckedChange={(checked) => setPrintReceipt(checked === true)}
                                />
                                <Printer className="h-4 w-4 text-muted-foreground shrink-0" />
                                <span className="text-sm font-medium">
                                    Imprimir comprobante de egreso al guardar
                                </span>
                            </label>
                        )}
                    </div>

                    <DialogFooter className="px-6 py-4 border-t bg-muted/20 gap-2 sm:gap-2">
                        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                            Cancelar
                        </Button>
                        <Button type="submit" disabled={!canSubmit}>
                            {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            {mode === 'create' ? "Registrar egreso" : "Guardar cambios"}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    )
}
