import "dotenv/config";
import { pool } from "./index";
import { seedDatabase } from "./seed-data";

async function main() {
  const result = await seedDatabase();
  console.log(
    `[VigoPark seed] OK — zonas nuevas: ${result.zonesInserted}, cámaras nuevas: ${result.camerasInserted}, avisos nuevos: ${result.reportsInserted}`
  );
}

main()
  .catch((err) => {
    console.error("[VigoPark seed] Error:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
