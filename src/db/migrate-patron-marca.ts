/**
 * Agrega `totem_settings.patron`: el detalle de marca ("ondas", las tiras
 * onduladas) que se ve en la portada y el menú del celular. Arranca en
 * "ninguno" para todas, así ninguna empresa cambia de aspecto sola.
 *
 * Es aditivo e idempotente. Correr en test y después en producción, ANTES de
 * desplegar el código que la lee:
 *   bun run src/db/migrate-patron-marca.ts
 *   bun --env-file=.env.produccion.local run src/db/migrate-patron-marca.ts
 */
import { sql } from "drizzle-orm";
import { db } from "./index";

async function main() {
  const [rows] = (await db.execute(
    sql`SELECT COUNT(*) AS n FROM information_schema.columns
        WHERE table_schema = DATABASE() AND table_name = 'totem_settings' AND column_name = 'patron'`,
  )) as unknown as [Array<{ n: number }>];

  if (Number(rows[0]?.n ?? 0) > 0) {
    console.log("totem_settings.patron ya existe.");
  } else {
    await db.execute(
      sql`ALTER TABLE totem_settings
          ADD COLUMN patron ENUM('ninguno','ondas') NOT NULL DEFAULT 'ninguno'`,
    );
    console.log("Columna totem_settings.patron agregada.");
  }
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
