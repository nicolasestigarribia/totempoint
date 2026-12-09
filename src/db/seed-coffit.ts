/**
 * Da de alta "COFFiT" (café y cocina saludable, Mar del Plata) para mostrárselo
 * como posible cliente: su carta real (el PDF "Carta COFFiT"), con sus precios,
 * sus colores —verde salvia sobre crema— y una tipografía geométrica gruesa
 * como la de la carta, en los tres canales: tótem, pedido online y pedido en
 * mesa con un salón armado.
 *
 * Las fotos son de Pexels (licencia libre, uso comercial sin atribución),
 * elegidas por parecido: no son las del local. Se guardan en `images` como una
 * subida desde el panel, así que se reemplazan por las reales desde el panel
 * sin tocar código. Lo que no tiene una foto parecida queda sin foto y se ve
 * como renglón de carta. Los productos sin TACC de la carta lo dicen en la
 * descripción.
 *
 * El logo y la portada salen de `src/db/assets/coffit/`. Otro logo:
 *   COFFIT_LOGO=ruta/al/logo.png bun run src/db/seed-coffit.ts
 *
 * El dueño es `coffit`. En la base de pruebas su contraseña es `coffit123`. En
 * producción hay que pasarla explícita en COFFIT_CLAVE y debe cumplir la regla
 * de `password-policy.ts`, o no corre; y no se imprime.
 *
 * Correr con:  bun run src/db/seed-coffit.ts
 * En producción:
 *   COFFIT_CLAVE=... bun --env-file=.env.produccion.local run src/db/seed-coffit.ts
 * Es idempotente: si la empresa ya existe, le rehace el catálogo, la portada y
 * el salón, y no toca al dueño.
 */
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "./index";
import {
  companies,
  locations,
  totems,
  users,
  userRoles,
  userLocations,
  categories,
  products,
  combos,
  comboProducts,
  images,
  totemSettings,
  onlineSettings,
  diningTables,
  diningRooms,
  mesaSettings,
} from "./schema";
import { hashPassword } from "@/lib/auth/password";
import { checkPassword } from "@/lib/auth/password-policy";
import { cargarMotivosBase } from "@/lib/stock/motivos-base";
import { formatoDeImagen } from "@/lib/image-format";

const SLUG = "coffit";
const NOMBRE = "COFFIT";
const SUCURSAL = "COFFIT Mar del Plata";
const SLUG_SUCURSAL = "mar-del-plata";
const USUARIO = "coffit";
const CLAVE = process.env.COFFIT_CLAVE || "coffit123";
/** El verde de su logo y su vaso. */
const VERDE = "#7F8E5E";

// ---------- Fotos ----------
const ANCHO = 900;
const BASE = "https://images.pexels.com/photos";

/**
 * Id de la foto en Pexels, o la ruta entera cuando el archivo no se llama
 * "pexels-photo-<id>.jpeg". Son las mismas que ya usó la demo de NastyMondays.
 */
const FOTOS = {
  catClasicos: 9050518,
  catEspeciales: 30119453,
  catFrios: 28901490,
  catPasteleria: 5386665,
  catTostones: 19559056,
  catMeriendas: 10553647,
  catEntrePanes: 17780276,
  catBebidas: 6541793,

  espresso: 30910187,
  cortado: 10633964,
  latte: 12620633,
  latteSaborizado: 12703064,
  flatWhite: 544113,
  capuccino: 8983399,
  mocaccino: 849646,
  te: 6634296,
  submarino: 3309748,
  chocolatada: 3309658,
  icedLatte: 9035556,
  icedSaborizado: 5305639,

  cookies: 301972,
  medialuna: 30550061,
  croissant: 17582424,
  tortas: 5386665,
  rollCanela: 4610166,

  avocadoToast: 14587654,
  toston: 19559056,
  granola: 11394986,
  tostadasMermelada: 4397307,
  bananaToast: 6659698,

  tostadoArabe: 17780276,
  tostadoMolde: 15110224,
  bagel: "6492/food-breakfast-fork-bagel.jpg",
  baconEgg: 6529599,

  limonada: 6541793,
  exprimido: "158053/fresh-orange-juice-squeezed-refreshing-citrus-158053.jpeg",
  licuado: 775032,
  licuado2: 2424034,
} as const;

type FotoKey = keyof typeof FOTOS;

/**
 * Lo que mandó el local vive en `assets/coffit/`: el logo (las dos tiras
 * onduladas) y la foto real de su croissant con Nutella y frutillas, que es la
 * portada y también la foto de ese producto.
 */
const ASSETS = join(import.meta.dir, "assets", "coffit");
const LOGO = process.env.COFFIT_LOGO || join(ASSETS, "logo.png");
const CROISSANT_NUTELLA = join(ASSETS, "croissant-nutella.jpg");
const PORTADA = CROISSANT_NUTELLA;

/** Una imagen local se guarda una sola vez aunque la usen la portada y un producto. */
const locales = new Map<string, string>();
async function imagenLocal(companyId: number, ruta: string): Promise<string> {
  const guardada = locales.get(ruta);
  if (guardada) return guardada;
  const data = readFileSync(ruta);
  const mimeType = formatoDeImagen(data);
  if (!mimeType) throw new Error(`${ruta} no es una imagen que se pueda servir`);
  const [{ id }] = await db.insert(images).values({ companyId, mimeType, data }).$returningId();
  locales.set(ruta, `/img/${id}`);
  return `/img/${id}`;
}

const cache = new Map<FotoKey, string>();
async function foto(companyId: number, key: FotoKey): Promise<string | null> {
  const guardada = cache.get(key);
  if (guardada) return guardada;

  const id = FOTOS[key];
  const ruta = typeof id === "string" ? id : `${id}/pexels-photo-${id}.jpeg`;
  const url = `${BASE}/${ruta}?auto=compress&cs=tinysrgb&w=${ANCHO}`;
  const res = await fetch(url);
  if (!res.ok) {
    // Una foto que no baja no puede frenar el alta entera: el producto queda
    // sin imagen y el dueño la sube desde el panel.
    console.warn(`  (sin foto para ${key}: Pexels respondió ${res.status})`);
    return null;
  }
  const mimeType = res.headers.get("content-type")?.split(";")[0] ?? "image/jpeg";
  const data = Buffer.from(await res.arrayBuffer());

  const [{ id: imgId }] = await db
    .insert(images)
    .values({ companyId, mimeType, data })
    .$returningId();
  const enlace = `/img/${imgId}`;
  cache.set(key, enlace);
  return enlace;
}

// ---------- El catálogo, tal cual la carta ----------

interface ProductoSeed {
  name: string;
  description?: string;
  price: string;
  foto?: FotoKey;
  /** Una foto real del local, en `assets/coffit/`. Gana sobre `foto`. */
  fotoLocal?: string;
}

interface CategoriaSeed {
  name: string;
  tagline: string;
  foto?: FotoKey;
  productos: ProductoSeed[];
}

const SABORES = "Caramelo, vainilla o pistacho.";
const SIN_TACC = "Sin TACC.";
const AL_PLATO = "Con ensalada o papas fritas.";
const MILANESA_SANDWICH =
  "con mayonesa de ajo y perejil con ralladura de limón, rúcula y morrones asados.";

const CATALOGO: CategoriaSeed[] = [
  {
    name: "Clásicos",
    tagline: "Leche de almendras, descremada, 0% proteína o crema, +$1.000",
    foto: "catClasicos",
    productos: [
      { name: "Espresso", price: "4000", foto: "espresso" },
      { name: "Café / Cortado / Lágrima", price: "4000", foto: "cortado" },
      { name: "Café con leche / Lágrima doble", price: "4700", foto: "latte" },
      { name: "Flat White / Cortado doble / Café doble", price: "5000", foto: "flatWhite" },
      { name: "Latte", price: "5000", foto: "latte" },
      { name: "Té", price: "4000", foto: "te" },
      { name: "Submarino", price: "5500", foto: "submarino" },
      { name: "Chocolatada", price: "5500", foto: "chocolatada" },
      {
        name: "Adicional de leche o crema",
        description: "Leche de almendras, leche descremada, leche 0% proteína o crema.",
        price: "1000",
      },
    ],
  },
  {
    name: "Especiales",
    tagline: "Para darse un gusto",
    foto: "catEspeciales",
    productos: [
      { name: "Capuchino", price: "5300", foto: "capuccino" },
      { name: "Capuchino italiano", price: "6500", foto: "capuccino" },
      {
        name: "Café moka",
        description: "Espresso con chocolate y leche.",
        price: "5800",
        foto: "mocaccino",
      },
      {
        name: "Latte saborizado",
        description: SABORES,
        price: "5800",
        foto: "latteSaborizado",
      },
      { name: "Café bombón", description: "Café con leche condensada.", price: "5800" },
      {
        name: "Golden milk",
        description: "Leche a elección, cúrcuma, pimienta negra, jengibre y canela.",
        price: "5800",
      },
      { name: "Verde matcha", description: "Matcha con leche a elección.", price: "5800" },
    ],
  },
  {
    name: "Fríos",
    tagline: "Con mucho hielo",
    foto: "catFrios",
    productos: [
      { name: "Iced latte", price: "5300", foto: "icedLatte" },
      {
        name: "Iced latte saborizado",
        description: SABORES,
        price: "5800",
        foto: "icedSaborizado",
      },
    ],
  },
  {
    name: "Pastelería",
    tagline: "Para acompañar el café",
    foto: "catPasteleria",
    productos: [
      { name: "Cookies", price: "5500", foto: "cookies" },
      { name: "Medialuna", price: "1500", foto: "medialuna" },
      { name: "Medialuna de jamón y queso", price: "2500", foto: "croissant" },
      { name: "Budín de limón", price: "5000", foto: "tortas" },
      { name: "Budín de chocolate", price: "6000", foto: "tortas" },
      { name: "Carrot cake", price: "5000", foto: "tortas" },
      { name: "Mini postres", description: "Consultá las opciones del día.", price: "5000" },
      { name: "Croissant", price: "4000", foto: "croissant" },
      {
        name: "Croissant relleno de Nutella",
        price: "8000",
        fotoLocal: CROISSANT_NUTELLA,
      },
      {
        name: "Torta Capri",
        description: `Harina de almendras y chocolate. ${SIN_TACC}`,
        price: "9000",
      },
      { name: "Roll de canela", price: "4000", foto: "rollCanela" },
      { name: "Chipá", description: `2 unidades de 60 g. ${SIN_TACC}`, price: "4000" },
      {
        name: "Barrita COFFIT",
        description: "Avena, miel, chocolate amargo y frutos secos.",
        price: "3000",
      },
    ],
  },
  {
    name: "Tostones",
    tagline: "Pan a elección: arroz o centeno",
    foto: "catTostones",
    productos: [
      {
        name: "Ricota saborizada",
        description: "Con ricota, palta y huevo a la plancha. Adicional: queso crema con verdeo.",
        price: "11000",
        foto: "toston",
      },
      {
        name: "Tostón tierra",
        description: "Guacamole, cebolla caramelizada y hongos salteados.",
        price: "10000",
      },
      {
        name: "Cherrys confitados",
        description: "Con queso crema, cherrys confitados y rúcula.",
        price: "9000",
      },
      {
        name: "Avocado",
        description: "Con palta y huevo.",
        price: "10000",
        foto: "avocadoToast",
      },
    ],
  },
  {
    name: "Meriendas & desayunos",
    tagline: "Todos incluyen café",
    foto: "catMeriendas",
    productos: [
      {
        name: "Pancakes dulces",
        description:
          "Pancakes de banana y avena, con miel, yogurt natural y frutos rojos. Adicional: mantequilla de maní.",
        price: "13000",
        foto: "bananaToast",
      },
      {
        name: "Pancakes salados",
        description:
          "Pancakes de avena con espinaca, queso parmesano con huevo revuelto y panceta.",
        price: "13000",
      },
      {
        name: "Clásico",
        description:
          "Tostada de pan de masa madre con queso crema, mermelada + limonada de menta y jengibre.",
        price: "10500",
        foto: "tostadasMermelada",
      },
      {
        name: "Yogurt natural",
        description:
          "Con fruta de estación, frutos rojos y granola. Adicional: mantequilla de maní o miel.",
        price: "14500",
        foto: "granola",
      },
      {
        name: "Protéico",
        description:
          "Huevos revueltos, tostada de masa madre, jamón cocido natural y dip de queso crema.",
        price: "15000",
        foto: "baconEgg",
      },
      {
        name: "Tradicional",
        description: "Dos medialunas.",
        price: "7500",
        foto: "medialuna",
      },
      {
        name: "Merienda para dos",
        description: "2 cafés con leche, 2 mini jugos, 2 medialunas o ½ tostado.",
        price: "23000",
      },
      {
        name: "Mediterráneo",
        description: "2 cafés con leche, tostadas, huevo revuelto, jamón y 2 mini jugos.",
        price: "24000",
      },
    ],
  },
  {
    name: "Entre panes",
    tagline: "Tostados, bagels y más",
    foto: "catEntrePanes",
    productos: [
      {
        name: "Tostado de chipá",
        description: `Rellenos: jamón natural y queso, o queso dambo, tomate y pesto de albahaca. ${SIN_TACC}`,
        price: "14500",
      },
      {
        name: "Tostado COFFIT jamón crudo, queso y huevo",
        description: `Tostado a base de espinaca y quinoa. ${SIN_TACC}`,
        price: "16000",
      },
      {
        name: "Tostado COFFIT jamón, queso y huevo",
        description: `Tostado a base de espinaca y quinoa. ${SIN_TACC}`,
        price: "15500",
      },
      {
        name: "Pan de campo prensado",
        description: "Tostado de jamón y queso gratinado.",
        price: "11000",
        foto: "tostadoMolde",
      },
      { name: "Croissant de jamón y queso", price: "9000", foto: "croissant" },
      { name: "Árabe de jamón y queso", price: "11000", foto: "tostadoArabe" },
      { name: "Tostado de miga de jamón y queso", price: "11000", foto: "tostadoMolde" },
      { name: "Miga jamón y queso", price: "10000" },
      { name: "Bagel jamón y queso", price: "10000", foto: "bagel" },
      {
        name: "Bagel relleno",
        description: "Palta, tomate, rúcula, huevo y queso.",
        price: "15000",
        foto: "bagel",
      },
    ],
  },
  {
    name: "Ensaladas",
    tagline: "Frescas y completas",
    productos: [
      {
        name: "Ensalada quinoa",
        description: "Quinoa, tomate, huevo, palta, calabaza horneada y hojas verdes.",
        price: "11000",
      },
      {
        name: "Ensalada Caesar",
        description:
          "Mix de lechugas, pechuga de pollo, queso parmesano en escamas, crutones y aderezo César.",
        price: "12000",
      },
      {
        name: "Ensalada protéica",
        description: "Tomate, lechuga, repollo, pollo, crema de palta y mix de semillas.",
        price: "12000",
      },
    ],
  },
  {
    name: "Almuerzos",
    tagline: "Consultá por adicionales",
    productos: [
      {
        name: "Wrap veggie",
        description: "Tomate, zanahoria rallada, queso dambo, palta, rúcula y hummus de garbanzo.",
        price: "12000",
      },
      {
        name: "Wrap Caesar",
        description: "Mix de lechuga, queso en escamas, pollo en láminas y aderezo César.",
        price: "13000",
      },
      {
        name: "Omelette de espinaca con ensalada",
        description: "Espinaca, hongos salteados, cebolla caramelizada y queso dambo.",
        price: "13000",
      },
      {
        name: "Omelette de jamón y queso con ensalada",
        description: "Jamón, queso y/o tomate.",
        price: "11000",
      },
      {
        name: "Sandwich de bondiola",
        description:
          "Rúcula, cherrys confitados, cebolla caramelizada y mayonesa con cilantro en pan de ciabatta, con batatas.",
        price: "15000",
      },
      {
        name: "Sandwich de pechuga",
        description:
          "Rúcula, palta, cherrys confitados y mayonesa de cilantro en pan de ciabatta, con papas fritas.",
        price: "18000",
      },
      {
        name: "Sandwich de ojo de bife",
        description: "Huevo a la plancha, morrón asado y mayonesa.",
        price: "18500",
      },
      {
        name: "Sandwich de milanesa de carne",
        description: `Milanesa de carne ${MILANESA_SANDWICH}`,
        price: "15000",
      },
      {
        name: "Sandwich de milanesa de pollo",
        description: `Milanesa de pollo ${MILANESA_SANDWICH}`,
        price: "14000",
      },
      { name: "Tortilla de papa", price: "13500" },
      { name: "Milanesa de carne al plato", description: AL_PLATO, price: "14000" },
      { name: "Milanesa de pollo al plato", description: AL_PLATO, price: "13000" },
    ],
  },
  {
    name: "Bebidas",
    tagline: "Jugos, licuados y más",
    foto: "catBebidas",
    productos: [
      { name: "Agua", price: "4000" },
      { name: "Gaseosas línea Coca-Cola", price: "4000" },
      {
        name: "Licuados",
        description: "Frutas de estación.",
        price: "7000",
        foto: "licuado",
      },
      { name: "Limonada con menta y jengibre", price: "4500", foto: "limonada" },
      { name: "Limonada con frutos rojos", price: "5000", foto: "licuado2" },
      { name: "Batido proteico", price: "5000" },
      { name: "Exprimido", price: "5000", foto: "exprimido" },
      { name: "Detox", description: "Manzana, apio, pepino y espinaca.", price: "6500" },
      { name: "Antioxidante", description: "Remolacha, arándanos y jengibre.", price: "6500" },
      {
        name: "Antiinflamatorio",
        description: "Zanahoria, naranja, cúrcuma, jengibre y pimienta.",
        price: "6500",
      },
    ],
  },
  {
    name: "Bebidas con alcohol",
    tagline: "Para la tarde",
    productos: [
      { name: "Vermú", price: "5000" },
      { name: "Gin", price: "8000" },
      { name: "Negroni", price: "7000" },
      { name: "Corona 330 cc", price: "5500" },
      { name: "Corona 710 cc", price: "8000" },
      { name: "Whisky", price: "14000" },
      { name: "Champagne", price: "25000" },
      { name: "Copa de vino", description: "Nicasia Malbec o Chardonnay.", price: "5000" },
      { name: "Botella de vino", description: "Nicasia Malbec o Chardonnay.", price: "16000" },
    ],
  },
];

/** Un café mediano: mesas para dos sobre la ventana, cuatro de cuatro, una larga y una barra. */
const SALON = { columnas: 20, filas: 12 };
const MESAS: {
  number: number;
  seats: number;
  shape: "redonda" | "cuadrada" | "rectangular";
  x: number;
  y: number;
  w: number;
  h: number;
}[] = [
  { number: 1, seats: 2, shape: "redonda", x: 1, y: 1, w: 2, h: 2 },
  { number: 2, seats: 2, shape: "redonda", x: 5, y: 1, w: 2, h: 2 },
  { number: 3, seats: 2, shape: "redonda", x: 9, y: 1, w: 2, h: 2 },
  { number: 4, seats: 4, shape: "cuadrada", x: 1, y: 5, w: 3, h: 3 },
  { number: 5, seats: 4, shape: "cuadrada", x: 6, y: 5, w: 3, h: 3 },
  { number: 6, seats: 4, shape: "cuadrada", x: 11, y: 5, w: 3, h: 3 },
  { number: 7, seats: 6, shape: "rectangular", x: 2, y: 9, w: 6, h: 2 },
  { number: 8, seats: 4, shape: "rectangular", x: 15, y: 1, w: 2, h: 9 },
];

// ---------- Alta ----------

const MODULOS = { totemEnabled: true, onlineOrdering: true, mesasEnabled: true };

async function empresa(): Promise<number> {
  const [existente] = await db
    .select({ id: companies.id })
    .from(companies)
    .where(eq(companies.slug, SLUG))
    .limit(1);

  if (existente) {
    console.log(`La empresa ya existía (id ${existente.id}): se le rehace el catálogo.`);
    await db
      .update(companies)
      .set({ ...MODULOS, name: NOMBRE, primaryColor: VERDE, active: true })
      .where(eq(companies.id, existente.id));
    return existente.id;
  }

  const [{ id }] = await db
    .insert(companies)
    .values({ ...MODULOS, name: NOMBRE, slug: SLUG, primaryColor: VERDE, active: true })
    .$returningId();
  console.log(`Empresa creada (id ${id}).`);
  return id;
}

async function sucursalYDuenio(companyId: number) {
  const [local] = await db
    .select({ id: locations.id })
    .from(locations)
    .where(eq(locations.companyId, companyId))
    .limit(1);

  let locationId = local?.id;
  if (!locationId) {
    const [{ id }] = await db
      .insert(locations)
      .values({ companyId, name: SUCURSAL, slug: SLUG_SUCURSAL, active: true })
      .$returningId();
    locationId = id;
    console.log("Sucursal creada.");
  } else {
    await db.update(locations).set({ name: SUCURSAL }).where(eq(locations.id, locationId));
  }

  const [totem] = await db
    .select({ id: totems.id })
    .from(totems)
    .where(and(eq(totems.locationId, locationId), eq(totems.number, 1)))
    .limit(1);
  if (!totem) {
    await db.insert(totems).values({ locationId, number: 1, label: "Mostrador", active: true });
    console.log("Tótem 1 creado.");
  }

  const [duenio] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.username, USUARIO))
    .limit(1);

  if (!duenio) {
    const [{ id: userId }] = await db
      .insert(users)
      .values({
        email: "coffit@totempoint.com",
        username: USUARIO,
        passwordHash: await hashPassword(CLAVE),
        companyId,
        locationId,
        active: true,
      })
      .$returningId();
    await db.insert(userRoles).values({ userId, role: "owner" });
    await db.insert(userLocations).values({ userId, locationId });
    console.log(`Dueño creado: ${USUARIO}${process.env.COFFIT_CLAVE ? "" : ` / ${CLAVE}`}.`);
  } else {
    console.log("El dueño ya existía, no se toca.");
  }

  // Retiro y efectivo: el envío necesita marcar la sucursal en el mapa, desde el panel.
  const [online] = await db
    .select({ id: onlineSettings.id })
    .from(onlineSettings)
    .where(eq(onlineSettings.locationId, locationId))
    .limit(1);
  if (!online) {
    await db.insert(onlineSettings).values({
      companyId,
      locationId,
      enabled: true,
      pickupEnabled: true,
      deliveryEnabled: false,
      cashEnabled: true,
    });
    console.log("Pedido online prendido (retiro y efectivo).");
  }

  return locationId;
}

async function salon(companyId: number, locationId: number) {
  await db
    .insert(diningRooms)
    .values({ locationId, columns: SALON.columnas, rows: SALON.filas })
    .onDuplicateKeyUpdate({ set: { columns: SALON.columnas, rows: SALON.filas } });
  await db
    .insert(mesaSettings)
    .values({ companyId, autoAccept: true })
    .onDuplicateKeyUpdate({ set: { autoAccept: true } });

  // Las mesas que ya existen conservan su token: un QR ya impreso o mandado sigue andando.
  const existentes = await db
    .select({ id: diningTables.id, number: diningTables.number })
    .from(diningTables)
    .where(eq(diningTables.locationId, locationId));
  const porNumero = new Map(existentes.map((m) => [m.number, m.id]));

  for (const m of MESAS) {
    const id = porNumero.get(m.number);
    if (id) {
      await db
        .update(diningTables)
        .set({ ...m, active: true })
        .where(eq(diningTables.id, id));
    } else {
      await db
        .insert(diningTables)
        .values({ ...m, locationId, active: true, token: randomBytes(12).toString("base64url") });
    }
  }
  const sobran = existentes.filter((e) => !MESAS.some((m) => m.number === e.number));
  if (sobran.length > 0) {
    await db.delete(diningTables).where(
      inArray(
        diningTables.id,
        sobran.map((s) => s.id),
      ),
    );
  }
  console.log(`Salón armado: ${MESAS.length} mesas.`);
}

async function limpiarCatalogo(companyId: number) {
  const viejosCombos = await db
    .select({ id: combos.id })
    .from(combos)
    .where(eq(combos.companyId, companyId));
  if (viejosCombos.length > 0) {
    await db.delete(comboProducts).where(
      inArray(
        comboProducts.comboId,
        viejosCombos.map((c) => c.id),
      ),
    );
    await db.delete(combos).where(eq(combos.companyId, companyId));
  }
  await db.delete(products).where(eq(products.companyId, companyId));
  await db.delete(categories).where(eq(categories.companyId, companyId));
}

async function main() {
  // Un dueño con contraseña débil no puede quedar en la base real.
  const [[base]] = (await db.execute(sql`SELECT DATABASE() AS nombre`)) as unknown as [
    { nombre: string }[],
  ];
  if (base.nombre === "railway") {
    const chequeo = checkPassword(process.env.COFFIT_CLAVE ?? "");
    if (!process.env.COFFIT_CLAVE || !chequeo.ok) {
      console.error(
        "En producción pasá en COFFIT_CLAVE una contraseña que cumpla la regla:",
        chequeo.problemas.join(", "),
      );
      process.exit(1);
    }
  }

  const companyId = await empresa();
  const locationId = await sucursalYDuenio(companyId);
  await limpiarCatalogo(companyId);
  const motivos = await cargarMotivosBase(companyId);
  if (motivos > 0) console.log(`${motivos} motivos de movimiento cargados.`);
  await salon(companyId, locationId);

  // Logo
  const logoUrl = await imagenLocal(companyId, LOGO);
  await db.update(companies).set({ logoUrl }).where(eq(companies.id, companyId));
  console.log("Logo cargado.");

  // Catálogo
  for (const [i, cat] of CATALOGO.entries()) {
    const photoUrl = cat.foto ? await foto(companyId, cat.foto) : null;
    const [{ id: categoryId }] = await db
      .insert(categories)
      .values({ companyId, name: cat.name, tagline: cat.tagline, photoUrl, sort: i, active: true })
      .$returningId();

    for (const [j, p] of cat.productos.entries()) {
      const fotoProducto = p.fotoLocal
        ? await imagenLocal(companyId, p.fotoLocal)
        : p.foto
          ? await foto(companyId, p.foto)
          : null;
      await db.insert(products).values({
        companyId,
        categoryId,
        name: p.name,
        description: p.description ?? null,
        price: p.price,
        photoUrl: fotoProducto,
        sort: j,
        active: true,
      });
    }
    console.log(`Categoría "${cat.name}": ${cat.productos.length} productos.`);
  }

  // Portada del tótem: fondo claro, el verde del logo de acento y la tipografía gruesa de la carta.
  const portada = await imagenLocal(companyId, PORTADA);
  const ajustes = {
    companyId,
    template: "split" as const,
    theme: "claro" as const,
    fontTheme: "geometrica" as const,
    corners: "redondeado" as const,
    patron: "ondas" as const,
    heroImageUrl: portada,
    eyebrow: "Café & cocina saludable · Mar del Plata",
    title: "COFF",
    titleAccent: "IT",
    subtitle:
      "Café de especialidad, tostones, desayunos y almuerzos. Pedí acá y te avisamos cuando esté.",
    ctaLabel: "Pedir",
    badge1: "Opciones sin TACC",
    badge2: "Desayunos y almuerzos",
    accentColor: VERDE,
  };
  const [settings] = await db
    .select({ id: totemSettings.id })
    .from(totemSettings)
    .where(eq(totemSettings.companyId, companyId))
    .limit(1);
  if (settings) {
    await db.update(totemSettings).set(ajustes).where(eq(totemSettings.id, settings.id));
  } else {
    await db.insert(totemSettings).values(ajustes);
  }
  console.log("Portada configurada.");

  const mesa1 = await db
    .select({ token: diningTables.token })
    .from(diningTables)
    .where(and(eq(diningTables.locationId, locationId), eq(diningTables.number, 1)))
    .limit(1);
  console.log(
    `\nListo.\n  Tótem:  /t/${SLUG}/${SLUG_SUCURSAL}/1\n  Online: /p/${SLUG}/${SLUG_SUCURSAL}\n  Mesa 1: /m/${mesa1[0]?.token}\n  Panel:  ${USUARIO}${process.env.COFFIT_CLAVE ? "" : ` / ${CLAVE}`}`,
  );
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
