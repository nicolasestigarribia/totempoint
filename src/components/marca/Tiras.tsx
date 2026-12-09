import { useId } from "react";

/** El detalle de marca que una empresa puede prender en Apariencia. */
export type Patron = "ninguno" | "ondas";

/**
 * Tiras onduladas (como las del vaso de COFFIT) que llenan su contenedor: un
 * patrón SVG girado, pintado con el color de la marca. Va de fondo, así que
 * no recibe toques; el contenedor tiene que ser `relative`.
 *
 * Es un dibujo plano a propósito, sin desenfoque ni sombras: va detrás de
 * barras pegajosas y de un menú largo, y en un celular cualquier filtro ahí
 * traba el deslizamiento.
 */
export function Tiras({
  color = "var(--primary)",
  fondo,
  separacion = 26,
  grosor = 10,
  angulo = -28,
  opacidad = 1,
  className = "",
}: {
  color?: string;
  /** Un color de fondo debajo de las tiras; sin él, se ve lo que haya atrás. */
  fondo?: string;
  /** Distancia entre una tira y la siguiente, en píxeles. */
  separacion?: number;
  grosor?: number;
  angulo?: number;
  opacidad?: number;
  className?: string;
}) {
  const id = `tiras-${useId().replace(/:/g, "")}`;
  const ancho = separacion * 6;
  const amplitud = separacion * 0.45;
  let d = "";
  for (let x = 0; x <= ancho; x += 3) {
    const y = separacion / 2 + amplitud * Math.sin((2 * Math.PI * x) / ancho);
    d += `${x ? "L" : "M"}${x} ${y.toFixed(2)} `;
  }
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
      style={{ opacity: opacidad }}
    >
      <svg className="block h-full w-full" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern
            id={id}
            width={ancho}
            height={separacion}
            patternUnits="userSpaceOnUse"
            patternTransform={`rotate(${angulo})`}
          >
            <path
              d={d}
              fill="none"
              style={{ stroke: color }}
              strokeWidth={grosor}
              strokeLinecap="round"
            />
          </pattern>
        </defs>
        {fondo && <rect width="100%" height="100%" style={{ fill: fondo }} />}
        <rect width="100%" height="100%" fill={`url(#${id})`} />
      </svg>
    </div>
  );
}

/** La ola que va debajo de un título cuando la empresa usa las tiras. */
export function OlaTitulo({ color, className = "" }: { color: string; className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 120 10"
      className={`block h-2.5 w-24 ${className}`}
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M2 5 C 17 -1, 32 11, 47 5 S 77 -1, 92 5 S 112 11, 118 5"
        fill="none"
        style={{ stroke: color }}
        strokeWidth={3.5}
        strokeLinecap="round"
      />
    </svg>
  );
}
