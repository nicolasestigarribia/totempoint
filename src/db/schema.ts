import { sql } from "drizzle-orm";
import { PANEL_SECTIONS } from "@/lib/auth/permissions";
import {
  mysqlTable,
  varchar,
  boolean,
  timestamp,
  int,
  decimal,
  mysqlEnum,
  text,
  customType,
  date,
  json,
  unique,
  index,
} from "drizzle-orm/mysql-core";

// Empresas (cliente que compra el sistema / tenant)
export const companies = mysqlTable("companies", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 120 }).notNull(),
  slug: varchar("slug", { length: 60 }).notNull().unique(),
  logoUrl: varchar("logo_url", { length: 500 }),
  primaryColor: varchar("primary_color", { length: 9 }).default("#000000"),
  /**
   * Link corto de la empresa entera para el pedido online: /{alias} lleva a
   * /p/{empresa}, donde el cliente pone su dirección y elige la sucursal que le
   * llega. Único en la plataforma junto con los alias de cada sucursal.
   */
  onlineAlias: varchar("online_alias", { length: 40 }),
  active: boolean("active").notNull().default(true),
  /**
   * Módulo pedido online: el link /p/... desde el celular del cliente. Lo
   * prende y lo apaga el superadmin, porque se vende aparte. Apagado, la empresa no ve
   * la sección y su link no toma pedidos, pero su configuración se conserva
   * para cuando lo vuelva a contratar.
   */
  onlineOrdering: boolean("online_ordering").notNull().default(false),
  /**
   * Módulo tótem: las tablets del mostrador (/t/...). Se vende por separado del
   * pedido online, así que una empresa puede tener solo uno de los dos. El menú,
   * la comandera, los cobros y la apariencia son de la empresa y no dependen de
   * ningún módulo.
   */
  totemEnabled: boolean("totem_enabled").notNull().default(true),
  /**
   * Módulo mesas: un QR en cada mesa del salón (/m/{token}) con el que el
   * cliente pide desde su celular y el pedido llega a la comanda con el número
   * de mesa. Se vende aparte, como los otros dos.
   */
  mesasEnabled: boolean("mesas_enabled").notNull().default(false),
  /**
   * La empresa es un balneario: en el Salón puede llamar a sus lugares carpa o
   * sombrilla y crearlos de a muchos. Lo prende el superadmin. Apagado, todo
   * dice "Mesa" como siempre, aunque haya un lugar guardado
   * (`dining_rooms.lugar`), para que ninguna otra empresa vea cambios.
   */
  balneario: boolean("balneario").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
});

// Locales (sucursales de una empresa)
export const locations = mysqlTable(
  "locations",
  {
    id: int("id").autoincrement().primaryKey(),
    companyId: int("company_id").notNull(),
    name: varchar("name", { length: 120 }).notNull(),
    // Slug del local, para la URL del tótem /t/{empresa}/{local}/{totem}. Único por empresa.
    slug: varchar("slug", { length: 60 }).notNull(),
    address: varchar("address", { length: 255 }),
    /**
     * El punto de la sucursal en el mapa, elegido al cargarla con la ayuda de
     * Google. Es desde donde se mide la distancia de los envíos online: al
     * guardarlo acá se sincroniza como origen en `online_settings`, para no
     * marcar el mapa dos veces.
     */
    lat: decimal("lat", { precision: 9, scale: 6 }),
    lng: decimal("lng", { precision: 9, scale: 6 }),
    phone: varchar("phone", { length: 40 }),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("locations_company_idx").on(t.companyId),
    unique("locations_company_slug_uq").on(t.companyId, t.slug),
  ],
);

// Tótems físicos de un local. La URL del cliente es /t/{empresa}/{local}/{number}.
export const totems = mysqlTable(
  "totems",
  {
    id: int("id").autoincrement().primaryKey(),
    locationId: int("location_id").notNull(),
    number: int("number").notNull(),
    label: varchar("label", { length: 60 }),
    active: boolean("active").notNull().default(true),
    /**
     * Impresora térmica asignada a este tótem, grabada desde el panel. Es el
     * respaldo de la asociación tablet↔impresora: la tablet la lee si perdió su
     * cache local, y permite cambiarla desde otra PC. Igual la impresora tiene
     * que estar emparejada por Bluetooth en la tablet; la MAC sola no conecta.
     */
    printerMac: varchar("printer_mac", { length: 20 }),
    printerName: varchar("printer_name", { length: 80 }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    unique("totems_location_number_uq").on(t.locationId, t.number),
    index("totems_location_idx").on(t.locationId),
  ],
);

/**
 * Las mesas del salón de una sucursal, ubicadas en una grilla por el dueño
 * (sección Salón). El QR de cada mesa lleva a /m/{token}: un token aleatorio y
 * no el número, para que renumerar una mesa no invalide el QR ya impreso y
 * para que nadie pida "desde la mesa 8" cambiando un número en la URL.
 */
export const diningTables = mysqlTable(
  "dining_tables",
  {
    id: int("id").autoincrement().primaryKey(),
    locationId: int("location_id").notNull(),
    number: int("number").notNull(),
    seats: int("seats").notNull(),
    shape: mysqlEnum("shape", ["redonda", "cuadrada", "rectangular"]).notNull(),
    /** Celda de la grilla del salón donde está la esquina superior izquierda. */
    x: int("x").notNull(),
    y: int("y").notNull(),
    /**
     * Cuántas celdas ocupa, de ancho y de largo. Lo decide el dueño en el
     * editor y no depende de los lugares: una mesa de 4 puede ser una barra
     * larga o una mesa cuadrada grande.
     */
    w: int("w").notNull(),
    h: int("h").notNull(),
    token: varchar("token", { length: 24 }).notNull(),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    unique("dining_tables_location_number_uq").on(t.locationId, t.number),
    unique("dining_tables_token_uq").on(t.token),
    index("dining_tables_location_idx").on(t.locationId),
  ],
);

/**
 * "Llamar al mozo" y "pedir la cuenta" desde el celular de la mesa. La
 * comandera los muestra hasta que alguien los marca atendidos. El número de
 * mesa queda congelado, como en el pedido.
 */
export const tableCalls = mysqlTable(
  "table_calls",
  {
    id: int("id").autoincrement().primaryKey(),
    locationId: int("location_id").notNull(),
    tableId: int("table_id").notNull(),
    tableNumber: int("table_number").notNull(),
    tipo: mysqlEnum("tipo", ["mozo", "cuenta"]).notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    attendedAt: timestamp("attended_at"),
  },
  (t) => [
    index("table_calls_location_idx").on(t.locationId, t.attendedAt),
    index("table_calls_table_idx").on(t.tableId),
  ],
);

/**
 * El tamaño del salón de cada sucursal, en celdas de la grilla. Sin fila, el
 * salón tiene el tamaño por defecto (`COLUMNAS` × `FILAS` en src/lib/salon.ts).
 */
export const diningRooms = mysqlTable("dining_rooms", {
  locationId: int("location_id").primaryKey(),
  columns: int("grid_columns").notNull(),
  rows: int("grid_rows").notNull(),
  /**
   * Cómo se llama donde se sienta el cliente: mesa, o carpa / sombrilla en un
   * balneario. Lo ven la cocina, el ticket y el cliente ("Carpa 23"). Sin
   * fila, es mesa. Ver `src/lib/lugar.ts`.
   */
  lugar: mysqlEnum("lugar", ["mesa", "carpa", "sombrilla"]).notNull().default("mesa"),
});

/** Configuración del pedido en mesa, una fila por empresa. */
export const mesaSettings = mysqlTable("mesa_settings", {
  companyId: int("company_id").primaryKey(),
  /**
   * Con true el pedido de mesa entra directo a la cocina, como el del tótem.
   * Con false espera en "Por aceptar", como el online, para frenar pedidos de
   * broma desde una mesa.
   */
  autoAccept: boolean("auto_accept").notNull().default(true),
  /**
   * Con false la mesa solo cobra con Mercado Pago: nadie se levanta sin pagar.
   * Si Mercado Pago deja de andar, el efectivo vuelve solo (como en el online).
   */
  cashEnabled: boolean("cash_enabled").notNull().default(true),
});

// Usuarios propios. superadmin: companyId/locationId null; owner/encargado: ligados
// a una empresa. locationId queda como local por defecto (legacy): el alcance real
// de un encargado son las filas de user_locations.
export const users = mysqlTable(
  "users",
  {
    id: int("id").autoincrement().primaryKey(),
    email: varchar("email", { length: 255 }).notNull().unique(),
    username: varchar("username", { length: 60 }).unique(),
    passwordHash: varchar("password_hash", { length: 255 }).notNull(),
    companyId: int("company_id"),
    locationId: int("location_id"),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("users_company_idx").on(t.companyId), index("users_location_idx").on(t.locationId)],
);

// Sesiones (cookie httpOnly). id = token secreto aleatorio, NO autoincrement.
export const sessions = mysqlTable(
  "sessions",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    userId: int("user_id").notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    // Última vez que se usó la sesión: sirve para cerrarla por inactividad,
    // que es lo único que limita una tablet que quedó logueada.
    lastSeenAt: timestamp("last_seen_at").notNull().defaultNow(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

// Intentos fallidos de login, para frenar a quien prueba contraseñas de a miles.
// Se cuenta por usuario/email: una racha de fallos bloquea ese identificador
// unos minutos. Un acierto borra la fila.
export const loginAttempts = mysqlTable("login_attempts", {
  identifier: varchar("identifier", { length: 255 }).primaryKey(),
  failedCount: int("failed_count").notNull().default(0),
  lockedUntil: timestamp("locked_until"),
  updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
});

// Roles (un usuario puede tener varios).
// superadmin: equipo de desarrollo, ve todo el sistema y da de alta empresas.
// owner: dueno de una empresa, ve todos los locales de su empresa.
// encargado: lo da de alta el owner, solo ve los locales que tiene asignados
// en user_locations.
// kitchen: pantalla de comandas; se mantiene del modelo anterior.
export const userRoles = mysqlTable(
  "user_roles",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("user_id").notNull(),
    role: mysqlEnum("role", ["superadmin", "owner", "encargado", "kitchen"]).notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [unique("user_roles_user_role_uq").on(t.userId, t.role)],
);

// Locales asignados a un usuario (un encargado puede estar a cargo de 1 a N locales).
// El owner no necesita filas aca: ve todos los locales de su empresa.
export const userLocations = mysqlTable(
  "user_locations",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("user_id").notNull(),
    locationId: int("location_id").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    unique("user_locations_user_location_uq").on(t.userId, t.locationId),
    index("user_locations_location_idx").on(t.locationId),
  ],
);

export { PANEL_SECTIONS };

// Permisos que el dueño le da a cada operador, sección por sección.
// Sin fila = no ve la sección. "ver" = solo lectura, "editar" = puede modificar.
// El dueño y el superadmin no llevan filas acá: pueden todo.
// Resumen, Negocios y Operadores no se delegan: son del dueño.
export const userPermissions = mysqlTable(
  "user_permissions",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("user_id").notNull(),
    section: mysqlEnum("section", PANEL_SECTIONS).notNull(),
    level: mysqlEnum("level", ["ver", "editar"]).notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [unique("user_permissions_user_section_uq").on(t.userId, t.section)],
);

// Los bytes tal cual. Antes eran base64 en un MEDIUMTEXT, que ocupa un 33% más
// por la misma imagen; ver src/db/migrate-images-blob.ts. 16 MB de tope, de
// sobra para lo que entra por uploadImage.
const mediumblob = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "mediumblob",
});

// Imágenes subidas por cada negocio, guardadas en la propia base para no
// depender de un storage externo. El navegador las comprime antes de
// subirlas; se sirven por /img/:id desde src/lib/images.ts.
export const images = mysqlTable(
  "images",
  {
    id: int("id").autoincrement().primaryKey(),
    companyId: int("company_id").notNull(),
    mimeType: varchar("mime_type", { length: 40 }).notNull(),
    data: mediumblob("data").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("images_company_idx").on(t.companyId)],
);

// Portada del tótem, una fila por empresa. Reemplaza lo que antes estaba
// hardcodeado en la home: cada rubro (hamburguesería, discoteca, sanguchería)
// carga su propia imagen, textos y plantilla desde el panel admin.
/**
 * Credenciales de cobro de cada empresa.
 *
 * Va en su propia tabla y no en `companies` a propósito: acá vive un secreto
 * que cobra plata, y separarlo hace evidente que no se puede devolver junto
 * con los datos de marca. Ninguna consulta del tótem, que es pública, toca
 * esta tabla más que para preguntar si hay algo configurado.
 *
 * El dinero entra en la cuenta de cada negocio, no en una de la plataforma:
 * cada empresa pega su propio access token.
 */
export const paymentSettings = mysqlTable(
  "payment_settings",
  {
    id: int("id").autoincrement().primaryKey(),
    companyId: int("company_id").notNull(),
    /** Access token de Mercado Pago. Nunca sale del servidor. */
    mpAccessToken: varchar("mp_access_token", { length: 255 }),
    /** Apagar el cobro sin borrar las credenciales, por ejemplo si falla. */
    mpEnabled: boolean("mp_enabled").notNull().default(false),
    /**
     * Si el token es de una cuenta de prueba de Mercado Pago. Se resuelve al
     * guardarlo, porque por el token no se distingue de uno real y la
     * diferencia importa: una cuenta de prueba no puede cobrarle a nadie real.
     */
    mpTestAccount: boolean("mp_test_account").notNull().default(false),
    updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
  },
  (t) => [unique("payment_settings_company_uq").on(t.companyId)],
);

export const totemSettings = mysqlTable(
  "totem_settings",
  {
    id: int("id").autoincrement().primaryKey(),
    companyId: int("company_id").notNull(),
    template: mysqlEnum("template", ["clasico", "completo", "split"]).notNull().default("clasico"),
    // Base de color de las pantallas de adentro del tótem. El color de acento
    // las tiñe encima, así el menú sigue la marca y no queda un negro plano.
    theme: mysqlEnum("theme", ["oscuro", "claro", "calido", "noche", "arena", "bosque"])
      .notNull()
      .default("oscuro"),
    /**
     * Combinación tipográfica. No se deja elegir una fuente cualquiera a
     * propósito: son parejas ya probadas de títulos y texto, para que nadie
     * termine con un menú que no se puede leer de parado a un metro.
     */
    fontTheme: mysqlEnum("font_theme", [
      "impacto",
      "elegante",
      "moderno",
      "redondeado",
      "sobrio",
      "geometrica",
    ])
      .notNull()
      .default("impacto"),
    /** Qué tan redondeadas van las esquinas. Cambia bastante el carácter. */
    corners: mysqlEnum("corners", ["redondeado", "suave", "recto"]).notNull().default("redondeado"),
    /**
     * Un detalle gráfico de la marca en la portada y el menú del celular, pintado
     * con su color: "ondas" son las tiras onduladas (las del vaso de COFFIT).
     * Apagado por defecto, así ninguna empresa cambia sola.
     */
    patron: mysqlEnum("patron", ["ninguno", "ondas"]).notNull().default("ninguno"),
    heroImageUrl: varchar("hero_image_url", { length: 500 }),
    eyebrow: varchar("eyebrow", { length: 60 }),
    title: varchar("title", { length: 60 }),
    titleAccent: varchar("title_accent", { length: 60 }),
    subtitle: varchar("subtitle", { length: 255 }),
    ctaLabel: varchar("cta_label", { length: 40 }).notNull().default("Empezar pedido"),
    badge1: varchar("badge_1", { length: 40 }),
    badge2: varchar("badge_2", { length: 40 }),
    accentColor: varchar("accent_color", { length: 9 }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
  },
  (t) => [unique("totem_settings_company_uq").on(t.companyId)],
);

// Categorías del menú (a nivel empresa)
export const categories = mysqlTable(
  "categories",
  {
    id: int("id").autoincrement().primaryKey(),
    companyId: int("company_id").notNull(),
    name: varchar("name", { length: 80 }).notNull(),
    // La bajada: lo que hay que saber de la categoría ("grandes como dos de
    // miga tradicionales, calculamos 2 por persona"). Hasta 255 caracteres.
    tagline: varchar("tagline", { length: 255 }),
    photoUrl: varchar("photo_url", { length: 500 }),
    sort: int("sort").notNull().default(0),
    active: boolean("active").notNull().default(true),
    // "Cada 12, 2 de regalo": cada `regaloCada` unidades de esta categoría el
    // local regala `regaloCantidad`. Null = sin regalo. Ver `src/lib/regalo.ts`.
    regaloCada: int("regalo_cada"),
    regaloCantidad: int("regalo_cantidad"),
    // Pizza mitad y mitad: un producto de esta categoría se puede pedir con
    // la otra mitad de otro gusto de la misma categoría.
    mitades: boolean("mitades").notNull().default(false),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("categories_company_idx").on(t.companyId)],
);

// Productos (a nivel empresa)
export const products = mysqlTable(
  "products",
  {
    id: int("id").autoincrement().primaryKey(),
    companyId: int("company_id").notNull(),
    categoryId: int("category_id"),
    name: varchar("name", { length: 120 }).notNull(),
    description: text("description"),
    price: decimal("price", { precision: 10, scale: 2 }).notNull(),
    photoUrl: varchar("photo_url", { length: 500 }),
    // stockable = producto de reventa con stock propio (ej: bebidas). Se descuenta al vender.
    // No stockable = preparado; su stock deriva de los ingredientes de la receta.
    stockable: boolean("stockable").notNull().default(false),
    // Si el cliente puede sacarle ingredientes desde el tótem. Lo decide el
    // dueño producto por producto y no es una regla general: un sánguche de
    // miga viene como viene, una hamburguesa no. Apagado, el tótem ni ofrece
    // la opción; encendido, sólo se pueden sacar los ingredientes marcados
    // como `removable` en `product_ingredients`.
    customizable: boolean("customizable").notNull().default(false),
    // El pan, en las casas de sándwiches de miga: "blanco" o "negro" si se hace
    // solo en uno (se informa, no se elige), "ambos" si el cliente elige al
    // pedirlo. Null = el producto no tiene pan que elegir (una bebida).
    pan: mysqlEnum("pan", ["blanco", "negro", "ambos"]),
    // Los tamaños, en lo que se vende en más de uno (pizza grande / chica):
    // cada uno con su precio. El primero es el que viene marcado. Vacío o null =
    // un solo tamaño, al precio del producto. Con tamaños, `price` guarda el del
    // primero, para ordenar y mostrar "desde".
    tamanios: json("tamanios").$type<{ nombre: string; precio: string }[]>(),
    // Unidad y unidades por bulto: sólo aplican a productos stockable (reventa).
    unit: varchar("unit", { length: 20 }),
    unitsPerBulk: decimal("units_per_bulk", { precision: 10, scale: 2 }).notNull().default("1"),
    active: boolean("active").notNull().default(true),
    sort: int("sort").notNull().default(0),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("products_company_idx").on(t.companyId)],
);

// Categorías de ingredientes. companyId null = global; seteado = privado de la empresa.
export const ingredientCategories = mysqlTable(
  "ingredient_categories",
  {
    id: int("id").autoincrement().primaryKey(),
    companyId: int("company_id").notNull(),
    name: varchar("name", { length: 80 }).notNull(),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("ingredient_categories_company_idx").on(t.companyId)],
);

// Ingredientes. companyId null = global (gestiona superadmin); seteado = privado de la empresa.
export const ingredients = mysqlTable(
  "ingredients",
  {
    id: int("id").autoincrement().primaryKey(),
    companyId: int("company_id").notNull(),
    categoryId: int("category_id"),
    name: varchar("name", { length: 120 }).notNull(),
    unit: varchar("unit", { length: 20 }),
    // Unidades base por bulto/caja (ej: 1 caja de coca = 6). 1 = no viene en bulto.
    unitsPerBulk: decimal("units_per_bulk", { precision: 10, scale: 2 }).notNull().default("1"),
    // Costo de compra unitario. Sirve para costear recetas. No tiene precio de venta (no se vende solo).
    cost: decimal("cost", { precision: 10, scale: 2 }),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("ingredients_company_idx").on(t.companyId)],
);

// Ingredientes de un producto (M:N). quantity = cantidad usada por este producto.
export const productIngredients = mysqlTable(
  "product_ingredients",
  {
    id: int("id").autoincrement().primaryKey(),
    productId: int("product_id").notNull(),
    ingredientId: int("ingredient_id").notNull(),
    quantity: decimal("quantity", { precision: 10, scale: 2 }),
    // Si este ingrediente en particular se puede sacar. La carne de una
    // hamburguesa no; la cebolla sí. Sólo cuenta si el producto además está
    // marcado como `customizable`.
    removable: boolean("removable").notNull().default(false),
    // Si se puede pedir de más ("+carne", "+queso"). A diferencia de sacar, el
    // extra sí cuesta y suma stock. El precio es por producto: un extra de carne
    // puede valer distinto en la hamburguesa que en el lomo. `extraMax` es el
    // tope de unidades extra que el cliente puede pedir de este ingrediente.
    extraAllowed: boolean("extra_allowed").notNull().default(false),
    extraPrice: decimal("extra_price", { precision: 10, scale: 2 }),
    extraMax: int("extra_max"),
  },
  (t) => [
    unique("product_ingredients_uq").on(t.productId, t.ingredientId),
    index("product_ingredients_product_idx").on(t.productId),
  ],
);

// Disponibilidad de producto por local (override). Ausencia = disponible si product.active.
export const locationProducts = mysqlTable(
  "location_products",
  {
    id: int("id").autoincrement().primaryKey(),
    locationId: int("location_id").notNull(),
    productId: int("product_id").notNull(),
    available: boolean("available").notNull().default(true),
  },
  (t) => [
    unique("location_products_uq").on(t.locationId, t.productId),
    index("location_products_location_idx").on(t.locationId),
  ],
);

// Disponibilidad de categoría por local (override).
export const locationCategories = mysqlTable(
  "location_categories",
  {
    id: int("id").autoincrement().primaryKey(),
    locationId: int("location_id").notNull(),
    categoryId: int("category_id").notNull(),
    available: boolean("available").notNull().default(true),
  },
  (t) => [
    unique("location_categories_uq").on(t.locationId, t.categoryId),
    index("location_categories_location_idx").on(t.locationId),
  ],
);

// Disponibilidad de combo por local (override). Ausencia = disponible.
//
// Además del override, un combo se cae solo en el local que tenga apagado
// alguno de los productos que lleva adentro: si la sucursal no tiene el
// componente, no puede armar el combo. Esa parte se calcula, no se guarda.
export const locationCombos = mysqlTable(
  "location_combos",
  {
    id: int("id").autoincrement().primaryKey(),
    locationId: int("location_id").notNull(),
    comboId: int("combo_id").notNull(),
    available: boolean("available").notNull().default(true),
  },
  (t) => [
    unique("location_combos_uq").on(t.locationId, t.comboId),
    index("location_combos_location_idx").on(t.locationId),
  ],
);

// Precio por local de un producto o combo (override). Ausencia = usa el precio base.
export const locationPrices = mysqlTable(
  "location_prices",
  {
    id: int("id").autoincrement().primaryKey(),
    locationId: int("location_id").notNull(),
    itemType: mysqlEnum("item_type", ["product", "combo"]).notNull(),
    itemId: int("item_id").notNull(),
    price: decimal("price", { precision: 10, scale: 2 }).notNull(),
    updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
  },
  (t) => [
    unique("location_prices_uq").on(t.locationId, t.itemType, t.itemId),
    index("location_prices_location_idx").on(t.locationId),
  ],
);

// Auditoría de cambios de precio por local. oldPrice null = no había override (venía del base).
export const priceChanges = mysqlTable(
  "price_changes",
  {
    id: int("id").autoincrement().primaryKey(),
    companyId: int("company_id").notNull(),
    locationId: int("location_id").notNull(),
    itemType: mysqlEnum("item_type", ["product", "combo"]).notNull(),
    itemId: int("item_id").notNull(),
    oldPrice: decimal("old_price", { precision: 10, scale: 2 }),
    newPrice: decimal("new_price", { precision: 10, scale: 2 }).notNull(),
    userId: int("user_id").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("price_changes_company_idx").on(t.companyId),
    index("price_changes_location_idx").on(t.locationId),
    index("price_changes_item_idx").on(t.itemType, t.itemId),
  ],
);

// Stock por local de un ítem stockable: ingrediente O producto de reventa (exactamente uno).
// stockActual = columna generada: ingresos - ventas - egresos.
export const artistock = mysqlTable(
  "artistock",
  {
    id: int("id").autoincrement().primaryKey(),
    companyId: int("company_id").notNull(),
    ingredientId: int("ingredient_id"), // null si el stock es de un producto de reventa
    productId: int("product_id"), // null si el stock es de un ingrediente
    locationId: int("location_id").notNull(),
    ipLocal: decimal("ip_local", { precision: 10, scale: 2 }).notNull().default("0"),
    vpLocal: decimal("vp_local", { precision: 10, scale: 2 }).notNull().default("0"),
    epLocal: decimal("ep_local", { precision: 10, scale: 2 }).notNull().default("0"),
    stockActual: decimal("stock_actual", { precision: 10, scale: 2 }).generatedAlwaysAs(
      sql`ip_local - vp_local - ep_local`,
      { mode: "virtual" },
    ),
    // Desde cuándo se controla este stock: la primera vez que alguien cargó un
    // ingreso acá. Null = nunca se cargó, así que no frena la venta (si no, una
    // empresa que todavía no contó su inventario no vendería nada). Con fecha,
    // lo que llega a cero deja de ofrecerse. Ver `src/lib/stock/control.ts`.
    controlDesde: timestamp("control_desde"),
    updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
  },
  (t) => [
    unique("artistock_location_ingredient_uq").on(t.locationId, t.ingredientId),
    unique("artistock_location_product_uq").on(t.locationId, t.productId),
    index("artistock_location_idx").on(t.locationId),
    index("artistock_ingredient_idx").on(t.ingredientId),
    index("artistock_product_idx").on(t.productId),
    index("artistock_company_idx").on(t.companyId),
  ],
);

// Catálogo de códigos de acción para movements. companyId null = global/sistema.
export const actionCodes = mysqlTable(
  "action_codes",
  {
    id: int("id").autoincrement().primaryKey(),
    companyId: int("company_id").notNull(),
    code: varchar("code", { length: 40 }).notNull(),
    label: varchar("label", { length: 120 }).notNull(),
    type: mysqlEnum("type", ["stock", "caja"]).notNull(),
    direction: mysqlEnum("direction", ["ingreso", "egreso"]).notNull(),
    auto: boolean("auto").notNull().default(false), // generado por el sistema (no cargable a mano)
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("action_codes_company_idx").on(t.companyId),
    unique("action_codes_company_code_uq").on(t.companyId, t.code),
  ],
);

// Movements: libro mayor transversal. type = dominio (stock o caja).
// actionCode = motivo (ING_COMPRA, EGR_VENCIMIENTO, VENTA, ...).
// amount ya viene firmado (+ ingreso, − egreso). Desde acá se derivan stock y caja.
export const movements = mysqlTable(
  "movements",
  {
    id: int("id").autoincrement().primaryKey(),
    companyId: int("company_id").notNull(),
    locationId: int("location_id").notNull(),
    ingredientId: int("ingredient_id"), // null para caja o para stock de producto de reventa
    productId: int("product_id"), // seteado para stock de producto de reventa
    // Pedido que originó el movimiento, para las ventas automáticas. Null en
    // todo lo que se carga a mano. Es lo que permite devolver exactamente lo
    // que salió cuando se cancela un pedido, sin recalcular recetas que
    // pudieron cambiar desde entonces.
    orderId: int("order_id"),
    type: mysqlEnum("type", ["stock", "caja"]).notNull().default("stock"),
    actionCode: varchar("action_code", { length: 40 }).notNull(),
    amount: decimal("amount", { precision: 12, scale: 2 }).notNull(),
    detail: varchar("detail", { length: 255 }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("movements_company_idx").on(t.companyId),
    index("movements_order_idx").on(t.orderId),
    index("movements_location_idx").on(t.locationId),
    index("movements_ingredient_idx").on(t.ingredientId),
    index("movements_product_idx").on(t.productId),
    index("movements_type_idx").on(t.type),
  ],
);

// Límites de stock por empresa (mínimo por ingrediente, aplica a todos los locales de la empresa).
export const stockLimits = mysqlTable(
  "stock_limits",
  {
    id: int("id").autoincrement().primaryKey(),
    companyId: int("company_id").notNull(),
    ingredientId: int("ingredient_id"), // null si el límite es de un producto de reventa
    productId: int("product_id"), // null si el límite es de un ingrediente
    minStock: decimal("min_stock", { precision: 10, scale: 2 }).notNull().default("0"),
    updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
  },
  (t) => [
    unique("stock_limits_company_ingredient_uq").on(t.companyId, t.ingredientId),
    unique("stock_limits_company_product_uq").on(t.companyId, t.productId),
    index("stock_limits_company_idx").on(t.companyId),
  ],
);

// Combos (a nivel empresa): agrupan varios productos a un precio propio
export const combos = mysqlTable(
  "combos",
  {
    id: int("id").autoincrement().primaryKey(),
    companyId: int("company_id").notNull(),
    name: varchar("name", { length: 120 }).notNull(),
    description: text("description"),
    price: decimal("price", { precision: 10, scale: 2 }).notNull(),
    photoUrl: varchar("photo_url", { length: 500 }),
    active: boolean("active").notNull().default(true),
    sort: int("sort").notNull().default(0),
    /**
     * Lo que el cliente elige dentro del combo: "18 empanadas clásicas" con los
     * gustos que quiera de las categorías indicadas. Se suma a los productos
     * fijos de `combo_products` (la "Planazo" son 8 a elección + 2 cervezas
     * fijas). Null o vacío = combo de gustos fijos, como siempre.
     */
    grupos: json("grupos").$type<{ nombre: string; cantidad: number; categoriaIds: number[] }[]>(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("combos_company_idx").on(t.companyId)],
);

// Productos que componen un combo (con cantidad)
export const comboProducts = mysqlTable(
  "combo_products",
  {
    id: int("id").autoincrement().primaryKey(),
    comboId: int("combo_id").notNull(),
    productId: int("product_id").notNull(),
    quantity: int("quantity").notNull().default(1),
  },
  (t) => [
    unique("combo_products_uq").on(t.comboId, t.productId),
    index("combo_products_combo_idx").on(t.comboId),
  ],
);

// Pedidos (por local)
export const orders = mysqlTable(
  "orders",
  {
    id: int("id").autoincrement().primaryKey(),
    locationId: int("location_id").notNull(),
    /**
     * Tótem que tomó el pedido. Nullable a propósito: un local con una sola
     * tablet no lo necesita y varias tablets pueden compartir un tótem. Sirve
     * para trazar ventas por dispositivo cuando el local separa cajas. No entra
     * en ninguna unique key: la numeración sigue siendo por local y jornada.
     */
    totemId: int("totem_id"),
    orderNumber: int("order_number").notNull(),
    // El código de verificación que el cliente muestra al retirar (ver
    // src/lib/codigo-pedido.ts). Null en los pedidos anteriores a que existiera.
    codigo: varchar("codigo", { length: 8 }),
    /**
     * La clave con que el carrito mandó este pedido. Si el mismo intento llega
     * otra vez (la respuesta se perdió y el cliente reintentó), se devuelve
     * este pedido en lugar de crear uno igual. Null en pedidos viejos.
     */
    clave: varchar("clave", { length: 40 }),
    /**
     * Por dónde entró el pedido: el tótem del mostrador o el link de pedido
     * online que el cliente abre en su celular. Un pedido online espera que
     * alguien del local lo acepte (`acceptedAt`) antes de ir a la cocina.
     */
    channel: mysqlEnum("channel", ["totem", "online", "mesa"]).notNull().default("totem"),
    /** Mesa de la que salió un pedido del canal mesa. */
    tableId: int("table_id"),
    /**
     * Número de la mesa, congelado como el nombre en `order_items`: si después
     * se renumera o se borra la mesa, el pedido sigue diciendo "Mesa 7".
     */
    tableNumber: int("table_number"),
    /**
     * Cliente registrado al que pertenece el pedido (perfil global por teléfono).
     * Nullable: el tótem no registra, y el online solo liga si el cliente aceptó
     * guardar sus datos. El nombre/teléfono del pedido quedan igual en sus
     * propias columnas, congelados, aunque después el cliente cambie su perfil.
     */
    customerId: int("customer_id"),
    customerName: varchar("customer_name", { length: 120 }).notNull(),
    /** "envio" es solo del canal online: el tótem ofrece comer acá o retirar. */
    deliveryMethod: mysqlEnum("delivery_method", ["local", "mostrador", "envio"]).notNull(),
    /** Obligatorio en el canal online: es cómo el local y el repartidor lo encuentran. */
    customerPhone: varchar("customer_phone", { length: 40 }),
    /**
     * Sin uso desde que el envío se cobra por distancia: era la zona que el
     * cliente elegía de una lista. Queda por los pedidos de prueba que la
     * tienen; no la vuelvas a usar.
     */
    deliveryZoneName: varchar("delivery_zone_name", { length: 80 }),
    /** Costo del envío, congelado. Ya está sumado en `total`; va aparte para desglosarlo. */
    deliveryFee: decimal("delivery_fee", { precision: 10, scale: 2 }),
    /** La dirección que eligió o escribió el cliente ("Avellano y Cerezo, Cariló"). */
    deliveryAddress: varchar("delivery_address", { length: 255 }),
    /** Piso, depto, entre calles, "sombrilla roja": lo que el mapa no dice. */
    deliveryDetails: varchar("delivery_details", { length: 255 }),
    /**
     * El punto exacto que confirmó en el mapa. Es a donde navega el repartidor,
     * y de donde sale la distancia que define el costo del envío.
     */
    deliveryLat: decimal("delivery_lat", { precision: 9, scale: 6 }),
    deliveryLng: decimal("delivery_lng", { precision: 9, scale: 6 }),
    /**
     * El mapa no tenía la altura (en Cariló, OpenStreetMap tiene las calles sin
     * numeración) y el cliente no movió el pin: el punto es algún lugar de la
     * calle. Entonces el repartidor navega por la dirección escrita y no por el
     * punto, que lo dejaría en la cuadra equivocada.
     */
    deliveryApprox: boolean("delivery_approx").notNull().default(false),
    /** Distancia en línea recta desde la sucursal, congelada como el costo. */
    deliveryDistanceKm: decimal("delivery_distance_km", { precision: 6, scale: 2 }),
    /** "Pago con $20.000": para que el repartidor salga con el vuelto. */
    cashPaysWith: decimal("cash_pays_with", { precision: 10, scale: 2 }),
    /**
     * Unidades de regalo que corresponden a este pedido ("cada 12, 2 más"),
     * calculadas acá con las reglas de las categorías y congeladas: la comanda
     * le dice a la cocina cuántas agregar. Qué se regala lo elige el local.
     */
    regaloUnidades: int("regalo_unidades").notNull().default(0),
    /**
     * Lo que se descontó porque el cliente agregó sus sándwiches de regalo (con
     * 14, paga 12): ya está restado del total. `regaloUnidades` son los que le
     * correspondían y no agregó, que la cocina pone a elección.
     */
    regaloDescuento: decimal("regalo_descuento", { precision: 10, scale: 2 })
      .notNull()
      .default("0"),
    /** Cuándo lo aceptó el local. Null en un pedido online = todavía por aceptar. */
    acceptedAt: timestamp("accepted_at"),
    /** Demora que prometió el local al aceptar, en minutos. */
    etaMinutes: int("eta_minutes"),
    /**
     * Cuándo salió el repartidor con un pedido de envío ("En camino"). No es un
     * estado más: el pedido sigue "en preparación" para la comandera, y esto
     * solo le cuenta al cliente que ya va para su casa.
     */
    dispatchedAt: timestamp("dispatched_at"),
    /**
     * Código aleatorio de la página de seguimiento del cliente. No se usa el id
     * porque es correlativo: cualquiera podría recorrer pedidos ajenos y ver
     * nombre, teléfono y dirección.
     */
    trackingToken: varchar("tracking_token", { length: 40 }),
    comments: text("comments"),
    status: mysqlEnum("status", ["recibido", "preparacion", "entregado", "cancelado"])
      .notNull()
      .default("recibido"),
    total: decimal("total", { precision: 10, scale: 2 }).notNull(),
    /**
     * Día al que pertenece el pedido. No se deriva de createdAt porque la
     * numeración visible se reinicia cada mañana y el cierre de caja se hace
     * por jornada: hace falta poder agrupar por ese día sin depender de la hora.
     */
    businessDate: date("business_date", { mode: "string" }).notNull(),
    paymentMethod: mysqlEnum("payment_method", ["efectivo", "mercadopago"])
      .notNull()
      .default("efectivo"),
    /**
     * "reembolso_pendiente" es el caso del pedido pagado por Mercado Pago que se
     * cancela: la plata se devuelve a mano, el sistema solo lo deja anotado.
     */
    paymentStatus: mysqlEnum("payment_status", ["pendiente", "pagado", "reembolso_pendiente"])
      .notNull()
      .default("pendiente"),
    cancelledAt: timestamp("cancelled_at"),
    cancelledBy: int("cancelled_by"),
    /** Preferencia de Mercado Pago creada para este pedido, si se paga por ahí. */
    mpPreferenceId: varchar("mp_preference_id", { length: 80 }),
    /** Pago concreto que confirmó Mercado Pago, para no acreditar dos veces. */
    mpPaymentId: varchar("mp_payment_id", { length: 40 }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("orders_location_idx").on(t.locationId),
    index("orders_totem_idx").on(t.totemId),
    index("orders_table_idx").on(t.tableId),
    index("orders_customer_idx").on(t.customerId),
    // El número se repite todos los días, así que la unicidad es por jornada.
    // Sigue siendo la red de seguridad: el número se asigna con order_sequences,
    // pero esta unique key garantiza que dos pedidos nunca compartan número.
    unique("orders_location_date_number_uq").on(t.locationId, t.businessDate, t.orderNumber),
    unique("orders_tracking_token_uq").on(t.trackingToken),
    // La clave del intento: el mismo pedido mandado dos veces es uno solo.
    unique("orders_location_clave_uq").on(t.locationId, t.clave),
  ],
);

/**
 * Clientes del pedido online. Es un perfil **global** de la plataforma, no de
 * una empresa: la identidad es el teléfono, así el mismo cliente sirve en
 * cualquier comercio de Totempoint. No tiene contraseña ni login —se "registra"
 * completando sus datos en el checkout, con su consentimiento—; sirve para que
 * cada dueño arme su base de clientes (quién le compró sale de `orders`).
 *
 * El teléfono se guarda normalizado (solo dígitos) para que sea una llave
 * estable: el mismo número escrito con espacios o guiones no duplica el cliente.
 */
export const customers = mysqlTable(
  "customers",
  {
    id: int("id").autoincrement().primaryKey(),
    phone: varchar("phone", { length: 40 }).notNull(),
    name: varchar("name", { length: 120 }).notNull(),
    email: varchar("email", { length: 255 }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
  },
  (t) => [unique("customers_phone_uq").on(t.phone)],
);

/**
 * Cómo toma pedidos online cada sucursal: una fila por sucursal. Sin fila, o
 * con `enabled` apagado, el link de pedido online muestra que no está tomando
 * pedidos — nadie empieza a recibir envíos sin haberlo prendido.
 */
export const onlineSettings = mysqlTable(
  "online_settings",
  {
    id: int("id").autoincrement().primaryKey(),
    companyId: int("company_id").notNull(),
    locationId: int("location_id").notNull(),
    /** El interruptor de "estamos tomando pedidos". */
    enabled: boolean("enabled").notNull().default(false),
    pickupEnabled: boolean("pickup_enabled").notNull().default(true),
    deliveryEnabled: boolean("delivery_enabled").notNull().default(false),
    /** Si se acepta efectivo. Mercado Pago depende de la sección Cobros. */
    cashEnabled: boolean("cash_enabled").notNull().default(true),
    /** Pedido mínimo, sobre lo pedido y sin contar el envío. 0 = sin mínimo. */
    minOrder: decimal("min_order", { precision: 10, scale: 2 }).notNull().default("0"),
    /**
     * Desde dónde salen los envíos: el punto de la sucursal en el mapa. Sin esto
     * no hay distancia que medir, así que el envío no se ofrece.
     */
    originLat: decimal("origin_lat", { precision: 9, scale: 6 }),
    originLng: decimal("origin_lng", { precision: 9, scale: 6 }),
    /**
     * Link corto del pedido online: /{alias}, en vez de /p/{empresa}/{sucursal}.
     * Es lo que se pega en WhatsApp, en el perfil o en un QR, así que tiene que
     * ser fácil de dictar. Único en toda la plataforma, porque va directo
     * después del dominio.
     */
    alias: varchar("alias", { length: 40 }),
    /**
     * Cuándo toma pedidos: turnos por día de la semana (0 = domingo), en hora
     * argentina. Null o sin turnos = siempre que `enabled` esté encendido.
     * Fuera de horario el menú se ve pero no se puede pedir. Ver `src/lib/horario.ts`.
     */
    horarios: json("horarios").$type<{ desde: string; hasta: string }[][]>(),
    updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
  },
  (t) => [
    unique("online_settings_location_uq").on(t.locationId),
    unique("online_settings_alias_uq").on(t.alias),
  ],
);

/**
 * Tramos de costo de envío de una sucursal, por distancia: "hasta 2 km, $1.500".
 * El tramo más largo es el alcance máximo. El sistema mide la distancia entre
 * la sucursal y el punto que el cliente marcó en el mapa y elige el tramo; el
 * cliente nunca elige nada. Ver `src/lib/delivery.ts`.
 */
export const deliveryTiers = mysqlTable(
  "delivery_tiers",
  {
    id: int("id").autoincrement().primaryKey(),
    companyId: int("company_id").notNull(),
    locationId: int("location_id").notNull(),
    upToKm: decimal("up_to_km", { precision: 5, scale: 2 }).notNull(),
    price: decimal("price", { precision: 10, scale: 2 }).notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("delivery_tiers_location_idx").on(t.locationId)],
);

// Contador de numeración por local y jornada.
//
// El número visible del pedido no se puede sacar con MAX(order_number)+1: es una
// lectura no bloqueante, así que dos pedidos simultáneos del mismo local leen el
// mismo máximo y chocan contra la unique key. Con miles de locales pegándole a
// la base a la vez eso sería un pedido perdido cada tanto. Esta fila se
// incrementa de forma atómica (INSERT ... ON DUPLICATE KEY UPDATE con
// LAST_INSERT_ID), y el lock de fila serializa solo los pedidos del mismo local
// y día: locales distintos son filas distintas y no compiten entre sí.
export const orderSequences = mysqlTable(
  "order_sequences",
  {
    locationId: int("location_id").notNull(),
    businessDate: date("business_date", { mode: "string" }).notNull(),
    lastNumber: int("last_number").notNull(),
  },
  (t) => [unique("order_sequences_location_date_uq").on(t.locationId, t.businessDate)],
);

// Ítems del pedido (snapshot de nombre y precio)
export const orderItems = mysqlTable(
  "order_items",
  {
    id: int("id").autoincrement().primaryKey(),
    orderId: int("order_id").notNull(),
    productId: int("product_id"),
    productName: varchar("product_name", { length: 120 }).notNull(),
    unitPrice: decimal("unit_price", { precision: 10, scale: 2 }).notNull(),
    quantity: int("quantity").notNull(),
    // El pan con que se hace esta línea, congelado como el nombre: el que eligió
    // el cliente, o el único en que se hace el producto. Null si no tiene pan.
    pan: mysqlEnum("pan", ["blanco", "negro"]),
    // El tamaño que eligió ("Grande"), congelado como el nombre y el precio.
    // Null si el producto se vende en un solo tamaño.
    tamanio: varchar("tamanio", { length: 40 }),
    /** La otra mitad de una pizza mitad y mitad; el nombre ya va en `productName`. */
    mitadProductId: int("mitad_product_id"),
  },
  (t) => [index("order_items_order_idx").on(t.orderId)],
);

// Los gustos que eligió el cliente en un combo a elección: "6 Humita, 6 Capresse
// y 6 Jamón y mozzarella" de las 18 clásicas. Nombre congelado como en
// `order_items`, para que la comanda de un pedido viejo diga lo mismo; el id del
// producto, para descontar su stock y devolverlo si se cancela.
export const orderItemElecciones = mysqlTable(
  "order_item_elecciones",
  {
    id: int("id").autoincrement().primaryKey(),
    orderItemId: int("order_item_id").notNull(),
    grupo: varchar("grupo", { length: 120 }).notNull(),
    productId: int("product_id"),
    productName: varchar("product_name", { length: 120 }).notNull(),
    quantity: int("quantity").notNull(),
  },
  (t) => [index("order_item_elecciones_item_idx").on(t.orderItemId)],
);

// Qué ingredientes sacó el cliente de una línea del pedido: el "sin cebolla".
//
// Congela el nombre del ingrediente igual que `order_items` congela el del
// producto, porque la comanda de un pedido viejo tiene que seguir diciendo lo
// mismo aunque después se renombre o se borre el ingrediente. Guarda también
// el id para poder devolver el stock que no se consumió.
export const orderItemRemovals = mysqlTable(
  "order_item_removals",
  {
    id: int("id").autoincrement().primaryKey(),
    orderItemId: int("order_item_id").notNull(),
    ingredientId: int("ingredient_id").notNull(),
    ingredientName: varchar("ingredient_name", { length: 120 }).notNull(),
  },
  (t) => [
    unique("order_item_removals_uq").on(t.orderItemId, t.ingredientId),
    index("order_item_removals_item_idx").on(t.orderItemId),
  ],
);

// Qué ingredientes extra pidió el cliente en una línea: el "+carne", "+queso".
//
// Espeja `order_item_removals` pero con precio: un extra cuesta y ya está
// cobrado, así que congela el precio unitario del extra además del nombre y la
// cantidad. El precio de la línea (`order_items.unit_price`) ya incluye estos
// extras; esta tabla es el detalle de qué se agregó, para la comanda y para
// devolver el stock al cancelar.
export const orderItemExtras = mysqlTable(
  "order_item_extras",
  {
    id: int("id").autoincrement().primaryKey(),
    orderItemId: int("order_item_id").notNull(),
    ingredientId: int("ingredient_id").notNull(),
    ingredientName: varchar("ingredient_name", { length: 120 }).notNull(),
    quantity: int("quantity").notNull(),
    unitPrice: decimal("unit_price", { precision: 10, scale: 2 }).notNull(),
  },
  (t) => [
    unique("order_item_extras_uq").on(t.orderItemId, t.ingredientId),
    index("order_item_extras_item_idx").on(t.orderItemId),
  ],
);

// Auditoría de cambios críticos del panel: permisos, precios, cobros, accesos.
//
// Es append-only: nada la edita ni la borra. Guarda el mail de quien hizo el
// cambio además de su id porque un operador se puede dar de baja, y el
// registro tiene que seguir diciendo quién fue.
export const auditLog = mysqlTable(
  "audit_log",
  {
    id: int("id").autoincrement().primaryKey(),
    /** Empresa afectada. Null solo para acciones de plataforma sin empresa. */
    companyId: int("company_id"),
    userId: int("user_id").notNull(),
    userEmail: varchar("user_email", { length: 255 }).notNull(),
    /** El superadmin haciendo algo dentro de la empresa, no alguien de ella. */
    asSuperadmin: boolean("as_superadmin").notNull().default(false),
    category: mysqlEnum("category", [
      "permisos",
      "precios",
      "cobros",
      "pedidos",
      "sucursales",
      "empresa",
    ]).notNull(),
    action: varchar("action", { length: 60 }).notNull(),
    /** Frase legible, ya armada: es lo que se muestra en la lista. */
    summary: varchar("summary", { length: 500 }).notNull(),
    /** Antes y después, para quien quiera ver el detalle. JSON serializado. */
    details: text("details"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("audit_log_company_date_idx").on(t.companyId, t.createdAt)],
);

/**
 * Registro de errores y excepciones del sistema. A diferencia de `audit_log`
 * (cambios deliberados del panel, legibles), esto guarda lo que falló: una
 * excepción no manejada, una devolución de stock que no salió, Mercado Pago que
 * no respondió. Se diferencia por empresa y sucursal cuando el error las conoce
 * (en los catches con contexto); en los crashes globales suele quedar en null.
 *
 * Lo escribe `registrarError` (nunca tira). Lo ve el superadmin; se purgan solos
 * los de más de 90 días.
 */
export const logs = mysqlTable(
  "logs",
  {
    id: int("id").autoincrement().primaryKey(),
    /** Dónde / qué operación falló, ej. "orders.devolverVenta", "request". */
    context: varchar("context", { length: 120 }).notNull(),
    message: text("message").notNull(),
    stack: text("stack"),
    companyId: int("company_id"),
    locationId: int("location_id"),
    userId: int("user_id"),
    userEmail: varchar("user_email", { length: 255 }),
    /** Datos sueltos útiles para reproducir (ids, input). JSON serializado. */
    extra: text("extra"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("logs_created_idx").on(t.createdAt), index("logs_company_idx").on(t.companyId)],
);
