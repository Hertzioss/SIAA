import { Landmark } from "lucide-react"

/**
 * Componente de logotipo de la aplicación.
 * Muestra el nombre "Escritorio Legal", subtítulo e información del abogado junto al icono institucional.
 */
export function AppLogo() {
    return (
        <div className="flex items-center justify-center gap-3.5">
            <div className="flex flex-col items-end text-right">
                <span className="text-3xl sm:text-4xl font-bold leading-none text-foreground tracking-tight">
                    Escritorio Legal
                </span>
                <span className="text-[11px] sm:text-xs text-muted-foreground font-medium uppercase tracking-wider mt-1">
                    Sistema Integral
                </span>
                <span className="text-[11px] sm:text-xs text-muted-foreground font-medium uppercase tracking-wider">
                    Abogado Leonardo Hernández
                </span>
            </div>
            <div className="h-11 w-px bg-border shrink-0" />
            <div className="flex items-center justify-center shrink-0">
                <Landmark className="h-11 w-11 sm:h-12 sm:w-12 text-primary" strokeWidth={1.5} />
            </div>
        </div>
    )
}
