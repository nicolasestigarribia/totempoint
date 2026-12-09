import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { useFaviconMarca } from "@/lib/marca";
import { Tiras, type Patron } from "@/components/marca/Tiras";
import { LlamarMozo } from "@/components/mesa/LlamarMozo";
import { nombreLugar, type Lugar } from "@/lib/lugar";

/**
 * La barra de arriba del pedido en mesa: la marca del comercio y, bien a la
 * vista, la mesa. Es lo que el cliente necesita confirmar antes de pedir: que
 * el QR que escaneó es el de su mesa, y no el de la de al lado.
 */
export function MesaHeader({
  token,
  name,
  sucursal,
  logoUrl,
  mesa,
  lugar,
  accent,
  volver,
  onInicio,
  patron = "ninguno",
}: {
  token: string;
  name: string;
  sucursal: string;
  logoUrl: string | null;
  mesa: number;
  /** Mesa, carpa o sombrilla. */
  lugar: Lugar;
  accent: string;
  /** Con texto, muestra la flecha para volver al menú. */
  volver?: string;
  /** El logo vuelve a la portada de la mesa. */
  onInicio?: () => void;
  /** Con "ondas", la barra es de tiras del color de la marca y la marca va en una pastilla. */
  patron?: Patron;
}) {
  useFaviconMarca(logoUrl);
  const ondas = patron === "ondas";
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background">
      {ondas && <Tiras color={accent} fondo="var(--background)" separacion={16} grosor={7} />}
      <div className="relative mx-auto flex h-16 w-full max-w-2xl items-center gap-3 px-4">
        {volver && (
          <Link
            to="/m/$token"
            params={{ token }}
            aria-label={volver}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-background"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
        )}
        {logoUrl &&
          (onInicio ? (
            <button
              type="button"
              onClick={onInicio}
              aria-label="Ir al inicio"
              className="shrink-0 rounded-full transition active:scale-95"
            >
              <img
                src={logoUrl}
                alt=""
                className="h-10 w-10 rounded-full bg-background object-cover"
              />
            </button>
          ) : (
            <img
              src={logoUrl}
              alt=""
              className="h-10 w-10 shrink-0 rounded-full bg-background object-cover"
            />
          ))}
        <div className={`min-w-0 ${ondas ? "rounded-xl bg-background px-2.5 py-1" : ""}`}>
          <p className="truncate font-display text-xl leading-tight">{name}</p>
          <p className="truncate text-xs text-muted-foreground">{sucursal}</p>
        </div>
        <div className="ml-auto" />
        <LlamarMozo token={token} accent={accent} />
        <span
          className="shrink-0 rounded-full px-4 py-1.5 text-sm font-extrabold text-white"
          style={{ background: accent }}
        >
          {nombreLugar(lugar, mesa)}
        </span>
      </div>
    </header>
  );
}
