import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { useFaviconMarca } from "@/lib/marca";
import { Tiras, type Patron } from "@/components/marca/Tiras";

/**
 * La barra de arriba del pedido online: la marca del comercio y, fuera del
 * menú, el camino de vuelta. Es angosta a propósito: en un celular cada línea
 * que se lleva arriba es un producto menos a la vista.
 */
export function OnlineHeader({
  empresa,
  local,
  name,
  sucursal,
  logoUrl,
  volver,
  minimoLabel,
  onCambiarSucursal,
  patron = "ninguno",
}: {
  empresa: string;
  local: string;
  name: string;
  sucursal: string;
  logoUrl: string | null;
  /** Con texto, muestra la flecha para volver al menú. */
  volver?: string;
  /** "Mínimo $10.000": se muestra a la derecha de la marca. */
  minimoLabel?: string;
  /** Con varias sucursales, el nombre de la sucursal abre la hoja para elegir otra. */
  onCambiarSucursal?: () => void;
  /** Con "ondas", la barra es de tiras del color de la marca y la marca va en una pastilla. */
  patron?: Patron;
}) {
  useFaviconMarca(logoUrl);
  const ondas = patron === "ondas";
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background">
      {ondas && <Tiras fondo="var(--background)" separacion={16} grosor={7} />}
      <div className="relative mx-auto flex h-16 w-full max-w-2xl items-center gap-3 px-4">
        {volver && (
          <Link
            to="/p/$empresa/$local"
            params={{ empresa, local }}
            aria-label={volver}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-background"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
        )}
        {/* El logo lleva al inicio: la portada de la empresa, que con una sola
            sucursal es su menú. */}
        {logoUrl && (
          <Link
            to="/p/$empresa"
            params={{ empresa }}
            aria-label="Ir al inicio"
            className="shrink-0 rounded-full transition active:scale-95"
          >
            <img
              src={logoUrl}
              alt=""
              className="h-10 w-10 rounded-full bg-background object-cover"
            />
          </Link>
        )}
        <div className={`min-w-0 ${ondas ? "rounded-xl bg-background px-2.5 py-1" : ""}`}>
          <p className="truncate font-display text-xl leading-tight">{name}</p>
          {onCambiarSucursal ? (
            <button
              type="button"
              onClick={onCambiarSucursal}
              className="block max-w-full truncate text-left text-xs text-muted-foreground underline-offset-2 hover:underline"
            >
              {sucursal} · <span className="font-bold">Cambiar sucursal</span>
            </button>
          ) : (
            <p className="truncate text-xs text-muted-foreground">{sucursal}</p>
          )}
        </div>
        {minimoLabel && (
          <span className="ml-auto shrink-0 rounded-full border border-border bg-background px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
            {minimoLabel}
          </span>
        )}
      </div>
    </header>
  );
}
