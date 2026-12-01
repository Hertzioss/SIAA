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
import { OwnerIncome } from "@/types/owner-income"
import { Check, ChevronsUpDown, RefreshCw, Loader2 } from "lucide-react"
import { cn, formatCurrency, isBolivares } from "@/lib/utils"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"

const PRESET_CATEGORIES = ['Alquiler', 'Depósito', 'Reintegro', 'Otros'] as const

interface OwnerOption {
    id: string
    name: string
}

interface IncomeDialogProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    mode: "create" | "edit"
    income?: OwnerIncome
    properties: Property[]
    owners: OwnerOption[]
    onSubmit: (data: Record<string, unknown>) => Promise<void>
}

export function IncomeDialog({
    open,
    onOpenChange,
    mode,
    income,
    properties,
    owners,
    onSubmit,
}: IncomeDialogProps) {
    const [ownerId, setOwnerId] = useState("")
    const [propertyId, setPropertyId] = useState<string | null>(null)
    const [categoryMode, setCategoryMode] = useState<string>("Alquiler")
    const [customCategory, setCustomCategory] = useState("")
    const [description, setDescription] = useState("")
    const [amount, setAmount] = useState("")
    const [currency, setCurrency] = useState<"USD" | "Bs" | "VES">("USD")
    const [exchangeRate, setExchangeRate] = useState("")
    const [date, setDate] = useState(() => new Date().toISOString().split('T')[0])
    const [loading, setLoading] = useState(false)
    const [fetchingRate, setFetchingRate] = useState(false)
    const [openOwnerSelect, setOpenOwnerSelect] = useState(false)

    useEffect(() => {
        if (!open) return

        if (mode === 'edit' && income) {
            setOwnerId(income.owner_id)
            setPropertyId(income.property_id || null)
            const isPreset = PRESET_CATEGORIES.includes(income.category as (typeof PRESET_CATEGORIES)[number])
            if (isPreset) {
                setCategoryMode(income.category)
                setCustomCategory("")
            } else {
                setCategoryMode("custom")
                setCustomCategory(income.category || "")
            }
            setDescription(income.description || "")
            setAmount(income.amount.toString())
            setCurrency(isBolivares(income.currency) ? "VES" : (income.currency || "USD"))
            setExchangeRate(income.exchange_rate?.toString() || "")
            setDate(income.date.split('T')[0])
        } else {
            setOwnerId("")
            setPropertyId(null)
            setCategoryMode("Alquiler")
            setCustomCategory("")
            setDescription("")
            setAmount("")
            setCurrency("USD")
            setDate(new Date().toISOString().split('T')[0])
            setFetchingRate(true)
            fetchBcvRate()
                .then((rate) => {
                    if (rate) setExchangeRate(rate.toString())
                })
                .finally(() => setFetchingRate(false))
        }
    }, [open, mode, income])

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

    const resolvedCategory = categoryMode === 'custom' ? (customCategory.trim() || 'Otros') : categoryMode
    const canSubmit = !loading && Boolean(ownerId) && parseFloat(amount) > 0 && parseFloat(exchangeRate) > 0

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!canSubmit) return

        setLoading(true)
        try {
            const payload = {
                owner_id: ownerId,
                property_id: propertyId,
                category: resolvedCategory,
                description: description.trim(),
                amount: parseFloat(amount),
                currency,
                exchange_rate: exchangeRate ? parseFloat(exchangeRate) : null,
                date,
            }
            await onSubmit(payload)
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
                        {mode === 'create' ? 'Registrar ingreso de propietario' : 'Editar ingreso'}
                    </DialogTitle>
                    <DialogDescription className="text-xs">
                        Registra entradas de dinero adicionales o aportes asociados a un propietario.
                    </DialogDescription>
                </DialogHeader>

                <form onSubmit={handleSubmit}>
                    <div className="px-6 py-5 space-y-4 max-h-[70vh] overflow-y-auto">
                        {/* Row 1: Date & Owner */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                                <Label htmlFor="income-date" className="text-xs font-medium text-muted-foreground">
                                    Fecha
                                </Label>
                                <Input
                                    id="income-date"
                                    type="date"
                                    value={date}
                                    onChange={(e) => setDate(e.target.value)}
                                    required
                                />
                            </div>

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
                        </div>

                        {/* Row 2: Property */}
                        <div className="space-y-1.5">
                            <Label htmlFor="income-property" className="text-xs font-medium text-muted-foreground">
                                Inmueble (opcional)
                            </Label>
                            <Select
                                value={propertyId || "none"}
                                onValueChange={(val) => setPropertyId(val === "none" ? null : val)}
                            >
                                <SelectTrigger id="income-property">
                                    <SelectValue placeholder="Sin inmueble específico" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="none">Sin inmueble específico / Varios</SelectItem>
                                    {properties.map((p) => (
                                        <SelectItem key={p.id} value={p.id}>
                                            {p.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        {/* Row 3: Financial block */}
                        <div className="rounded-lg border bg-muted/30 p-3.5 space-y-3">
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                                <div className="sm:col-span-5 space-y-1.5">
                                    <Label htmlFor="income-amount" className="text-xs font-medium text-muted-foreground">
                                        Monto
                                    </Label>
                                    <Input
                                        id="income-amount"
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
                                    <Label htmlFor="income-currency" className="text-xs font-medium text-muted-foreground">
                                        Moneda
                                    </Label>
                                    <Select
                                        value={currency}
                                        onValueChange={(val) => setCurrency(val as "USD" | "Bs" | "VES")}
                                    >
                                        <SelectTrigger id="income-currency" className="bg-background">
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
                                        <Label htmlFor="income-rate" className="text-xs font-medium text-muted-foreground">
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
                                        id="income-rate"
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
                            <div className={cn("space-y-1.5", categoryMode !== 'custom' && "sm:col-span-2")}>
                                <Label htmlFor="income-category" className="text-xs font-medium text-muted-foreground">
                                    Categoría
                                </Label>
                                <Select value={categoryMode} onValueChange={setCategoryMode}>
                                    <SelectTrigger id="income-category">
                                        <SelectValue placeholder="Seleccionar categoría" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="Alquiler">Alquiler</SelectItem>
                                        <SelectItem value="Depósito">Depósito</SelectItem>
                                        <SelectItem value="Reintegro">Reintegro</SelectItem>
                                        <SelectItem value="Otros">Otros</SelectItem>
                                        <SelectItem value="custom">Personalizada...</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>

                            {categoryMode === 'custom' && (
                                <div className="space-y-1.5">
                                    <Label htmlFor="income-custom-category" className="text-xs font-medium text-muted-foreground">
                                        Especificar categoría
                                    </Label>
                                    <Input
                                        id="income-custom-category"
                                        placeholder="Ej: Aporte de capital..."
                                        value={customCategory}
                                        onChange={(e) => setCustomCategory(e.target.value)}
                                    />
                                </div>
                            )}
                        </div>

                        {/* Row 5: Description */}
                        <div className="space-y-1.5">
                            <Label htmlFor="income-description" className="text-xs font-medium text-muted-foreground">
                                Descripción
                            </Label>
                            <Textarea
                                id="income-description"
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                placeholder="Detalle o concepto del ingreso..."
                                rows={3}
                            />
                        </div>
                    </div>

                    <DialogFooter className="px-6 py-4 border-t bg-muted/20 gap-2 sm:gap-2">
                        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                            Cancelar
                        </Button>
                        <Button type="submit" disabled={!canSubmit}>
                            {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            {mode === 'create' ? "Registrar ingreso" : "Guardar cambios"}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    )
}
