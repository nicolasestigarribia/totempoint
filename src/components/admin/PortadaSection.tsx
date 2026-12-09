import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Save, Monitor, Smartphone } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { TotemHome } from "@/components/totem/TotemHome";
import { themeVars } from "@/components/totem/useTotemTheme";
import { PortadaCelular } from "@/components/online/PortadaCelular";
import { PreviewFrame } from "@/components/admin/PreviewFrame";
import { ImageUploadField, LADO_MAXIMO } from "@/components/admin/ImageUploadField";
import { useReadOnly } from "@/components/admin/readonly";
import {
  getMyTotemSettings,
  updateMyTotemSettings,
  type MyTotemSettings,
  type MyBusiness,
} from "@/lib/api/business.functions";
import type { TotemHome as TotemHomeData, TotemTemplate } from "@/lib/api/totem.functions";

const TEMPLATES: { value: TotemTemplate; label: string; hint: string }[] = [
  {
    value: "clasico",
    label: "Clásico",
    hint: "Imagen de fondo, texto a la izquierda y botón a la derecha",
  },
  {
    value: "completo",
    label: "Pantalla completa",
    hint: "Imagen a sangre con todo centrado y botón gigante",
  },
  { value: "split", label: "Dividido", hint: "Mitad imagen, mitad panel sólido" },
];

// Bases de color de las pantallas de adentro. El color de acento las tiñe.
const BASES: { value: MyTotemSettings["theme"]; label: string; hint: string }[] = [
  { value: "oscuro", label: "Oscura", hint: "Fondo negro tibio, teñido con tu color" },
  { value: "claro", label: "Clara", hint: "Fondo claro, para panaderías y cafés" },
  { value: "calido", label: "Cálida", hint: "Marrones y tierra, para parrillas y bodegones" },
  { value: "noche", label: "Noche", hint: "Azul profundo, serio, para marcas frías" },
  { value: "arena", label: "Arena", hint: "Claro cálido tipo papel, amable" },
  { value: "bosque", label: "Bosque", hint: "Verde profundo, para comida sana y verdulerías" },
];

// Parejas de tipografías, no fuentes sueltas: el dueño elige un aire y no se
// arriesga a que el título no combine con el texto o no se lea de parado.
const FUENTES: { value: MyTotemSettings["fontTheme"]; label: string; hint: string }[] = [
  { value: "impacto", label: "Impacto", hint: "Títulos condensados y gritones. El de siempre" },
  { value: "elegante", label: "Elegante", hint: "Con serifas, para algo más de categoría" },
  { value: "moderno", label: "Moderno", hint: "Bien negro y macizo, urbano" },
  { value: "redondeado", label: "Redondeado", hint: "Simpático, para heladerías y cafés" },
  { value: "sobrio", label: "Sobrio", hint: "Sin adornos, todo en la misma familia" },
  { value: "geometrica", label: "Geométrica", hint: "Gruesa y prolija, de marca moderna" },
];

const ESQUINAS: { value: MyTotemSettings["corners"]; label: string; hint: string }[] = [
  { value: "redondeado", label: "Redondeadas", hint: "Amable, lo que está por defecto" },
  { value: "suave", label: "Suaves", hint: "Apenas curvadas, más neutro" },
  { value: "recto", label: "Rectas", hint: "Sin curvas, look técnico" },
];

const PATRONES: { value: MyTotemSettings["patron"]; label: string; hint: string }[] = [
  { value: "ninguno", label: "Ninguno", hint: "La portada y el menú sin adornos" },
  {
    value: "ondas",
    label: "Tiras onduladas",
    hint: "Tiras del color de la marca detrás de la portada, en la barra del menú y bajo cada categoría",
  },
];

const EMPTY: MyTotemSettings = {
  template: "clasico",
  theme: "oscuro",
  fontTheme: "impacto",
  corners: "redondeado",
  patron: "ninguno",
  heroImageUrl: "",
  eyebrow: "",
  title: "",
  titleAccent: "",
  subtitle: "",
  ctaLabel: "Empezar pedido",
  badge1: "",
  badge2: "",
  accentColor: "",
};

export function PortadaSection({
  panelClass,
  business,
}: {
  panelClass: string;
  business: MyBusiness;
}) {
  const readOnly = useReadOnly();
  const fetchSettings = useServerFn(getMyTotemSettings);
  const save = useServerFn(updateMyTotemSettings);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<MyTotemSettings>(EMPTY);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const s = await fetchSettings();
        if (mounted && s) setForm(s);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "No se pudo cargar la portada");
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [fetchSettings]);

  const set = <K extends keyof MyTotemSettings>(key: K, value: MyTotemSettings[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await save({ data: form });
      toast.success("Apariencia guardada");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo guardar");
    } finally {
      setSaving(false);
    }
  };

  const preview: TotemHomeData = {
    companyId: business.id,
    name: business.name,
    slug: business.slug,
    logoUrl: business.logo_url,
    primaryColor: business.primary_color,
    template: form.template,
    heroImageUrl: form.heroImageUrl || null,
    eyebrow: form.eyebrow || null,
    title: form.title.trim() || business.name,
    titleAccent: form.titleAccent || null,
    subtitle: form.subtitle || null,
    ctaLabel: form.ctaLabel.trim() || "Empezar pedido",
    theme: form.theme,
    fontTheme: form.fontTheme,
    corners: form.corners,
    patron: form.patron,
    badge1: form.badge1 || null,
    badge2: form.badge2 || null,
    accentColor: form.accentColor || null,
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-7 w-7 animate-spin text-primary" />
      </div>
    );
  }

  // La apariencia (base, letras, esquinas, acento) y la pantalla de inicio
  // (foto, textos) son de la empresa: las usan el tótem, el pedido online y la
  // mesa. Solo la plantilla y la vista previa grande son del tótem.
  const conTotem = business.totem_enabled;

  return (
    <div className="space-y-6">
      <div className={`flex flex-wrap items-center justify-between gap-4 p-6 ${panelClass}`}>
        <div>
          <h2 className="text-xl font-bold">Apariencia</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {conTotem
              ? "Los colores, las letras y la pantalla de inicio de tu menú, en el tótem y en el celular."
              : "Los colores, las letras y la pantalla de inicio con que tus clientes ven tu menú en el celular."}
          </p>
        </div>
        {conTotem && (
          <span className="text-xs text-muted-foreground">
            Los enlaces y QR de cada tótem están en la sección Tótems.
          </span>
        )}
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <form onSubmit={handleSubmit} className={`space-y-6 p-6 ${panelClass}`}>
          {conTotem && (
            <h3 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
              Colores y letras · tótem y pedido online
            </h3>
          )}

          <div className="space-y-2">
            <Label htmlFor="accent">Color de acento</Label>
            <div className="flex gap-2">
              <Input
                id="accent"
                type="color"
                value={form.accentColor || "#e11d2a"}
                onChange={(e) => set("accentColor", e.target.value)}
                className="h-11 w-16 cursor-pointer p-1"
              />
              <Input
                value={form.accentColor}
                onChange={(e) => set("accentColor", e.target.value)}
                placeholder="#e11d2a"
                className="h-11 flex-1"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Base de color</Label>
            <Select
              value={form.theme}
              onValueChange={(v) => set("theme", v as MyTotemSettings["theme"])}
            >
              <SelectTrigger className="h-11">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {BASES.map((b) => (
                  <SelectItem key={b.value} value={b.value}>
                    {b.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              {BASES.find((b) => b.value === form.theme)?.hint}. Manda en el menú, el carrito y el
              checkout, no solo en la portada.
            </p>
          </div>

          <div className="space-y-2">
            <Label>Tipografía</Label>
            <Select
              value={form.fontTheme}
              onValueChange={(v) => set("fontTheme", v as MyTotemSettings["fontTheme"])}
            >
              <SelectTrigger className="h-11">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {FUENTES.map((f) => (
                  <SelectItem key={f.value} value={f.value}>
                    {f.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              {FUENTES.find((f) => f.value === form.fontTheme)?.hint}.
            </p>
          </div>

          <div className="space-y-2">
            <Label>Esquinas</Label>
            <Select
              value={form.corners}
              onValueChange={(v) => set("corners", v as MyTotemSettings["corners"])}
            >
              <SelectTrigger className="h-11">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ESQUINAS.map((e) => (
                  <SelectItem key={e.value} value={e.value}>
                    {e.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              {ESQUINAS.find((e) => e.value === form.corners)?.hint}.
            </p>
          </div>

          <div className="space-y-2">
            <Label>Detalle de marca</Label>
            <Select
              value={form.patron}
              onValueChange={(v) => set("patron", v as MyTotemSettings["patron"])}
            >
              <SelectTrigger className="h-11">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PATRONES.map((p) => (
                  <SelectItem key={p.value} value={p.value}>
                    {p.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              {PATRONES.find((p) => p.value === form.patron)?.hint}. Se ve en el celular: pedido
              online y mesa.
            </p>
          </div>

          <h3 className="border-t border-white/10 pt-6 text-xs font-bold uppercase tracking-widest text-muted-foreground">
            {conTotem ? "Pantalla de inicio · tótem, pedido online y mesa" : "Pantalla de inicio"}
          </h3>

          {conTotem && (
            <div className="space-y-2">
              <Label>Plantilla</Label>
              <Select
                value={form.template}
                onValueChange={(v) => set("template", v as TotemTemplate)}
              >
                <SelectTrigger className="h-11">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TEMPLATES.map((t) => (
                    <SelectItem key={t.value} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {TEMPLATES.find((t) => t.value === form.template)?.hint}. En el celular la portada
                es siempre vertical: foto arriba y botón al pie.
              </p>
            </div>
          )}
          <>
            <ImageUploadField
              id="hero"
              maxSide={LADO_MAXIMO.portada}
              label="Imagen de portada"
              value={form.heroImageUrl}
              onChange={(url) => set("heroImageUrl", url)}
            />

            <div className="grid gap-5 md:grid-cols-2">
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="eyebrow">Volanta</Label>
                <Input
                  id="eyebrow"
                  value={form.eyebrow}
                  onChange={(e) => set("eyebrow", e.target.value)}
                  placeholder="Autoservicio premium"
                  className="h-11"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="title">Título</Label>
                <Input
                  id="title"
                  value={form.title}
                  onChange={(e) => set("title", e.target.value)}
                  placeholder={business.name}
                  className="h-11"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="titleAccent">Segunda línea (en color)</Label>
                <Input
                  id="titleAccent"
                  value={form.titleAccent}
                  onChange={(e) => set("titleAccent", e.target.value)}
                  placeholder="PEPE"
                  className="h-11"
                />
              </div>
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="subtitle">Bajada</Label>
                <Input
                  id="subtitle"
                  value={form.subtitle}
                  onChange={(e) => set("subtitle", e.target.value)}
                  placeholder="Tocá la pantalla y armá tu pedido en segundos."
                  className="h-11"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="cta">Texto del botón</Label>
                <Input
                  id="cta"
                  value={form.ctaLabel}
                  onChange={(e) => set("ctaLabel", e.target.value)}
                  required
                  className="h-11"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="badge1">Distintivo 1</Label>
                <Input
                  id="badge1"
                  value={form.badge1}
                  onChange={(e) => set("badge1", e.target.value)}
                  placeholder="Listo en 5 min"
                  className="h-11"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="badge2">Distintivo 2</Label>
                <Input
                  id="badge2"
                  value={form.badge2}
                  onChange={(e) => set("badge2", e.target.value)}
                  placeholder="Pago en caja"
                  className="h-11"
                />
              </div>
            </div>
          </>

          {!readOnly && (
            <Button type="submit" disabled={saving} className="h-12 gap-2 px-8 font-bold">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Guardar
            </Button>
          )}
        </form>

        <div className={`space-y-4 p-6 ${panelClass}`}>
          <div className="flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-muted-foreground" />
            <h3 className="font-bold">En el celular · pedido online y mesa</h3>
          </div>
          <div className="mx-auto max-w-[300px]">
            <PreviewFrame
              width={390}
              height={800}
              className="rounded-[2rem] border border-white/10"
            >
              {/* Sin acciones: el botón se ve pero no hace nada. */}
              <div
                className="totem-tipografia text-foreground"
                style={
                  themeVars(
                    preview.accentColor,
                    preview.theme,
                    preview.fontTheme,
                    preview.corners,
                  ) as React.CSSProperties
                }
              >
                <PortadaCelular datos={preview} />
              </div>
            </PreviewFrame>
          </div>
          {conTotem && (
            <>
              <div className="flex items-center gap-2 border-t border-white/10 pt-4">
                <Monitor className="h-4 w-4 text-muted-foreground" />
                <h3 className="font-bold">En el tótem</h3>
              </div>
              <PreviewFrame className="rounded-2xl border border-white/10">
                {/* Sin nav: el botón se ve pero no navega. El iframe comparte el
                router del panel, así que un clic acá te sacaba de la pantalla
                que estás editando. */}
                <TotemHome data={preview} nav={null} />
              </PreviewFrame>
              <p className="text-xs text-muted-foreground">
                Los cambios se reflejan al instante, pero se aplican al tótem recién cuando guardás.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
