import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const tableSeed = [
  { number: 1, capacityMax: 2, positionMeta: { x: 18.4, y: 67.7, w: 10.1, h: 9.8, label: "1" } },
  { number: 2, capacityMax: 2, positionMeta: { x: 18.4, y: 51.7, w: 10.1, h: 9.8, label: "2" } },
  { number: 3, capacityMax: 2, positionMeta: { x: 18.4, y: 35.7, w: 10.1, h: 9.8, label: "3" } },
  { number: 4, capacityMax: 2, positionMeta: { x: 18.4, y: 19.6, w: 10.1, h: 9.8, label: "4" } },
  { number: 5, capacityMax: 6, positionMeta: { x: 33, y: 15.2, w: 17.5, h: 15.2, label: "5" } },
  { number: 6, capacityMax: 6, positionMeta: { x: 66.2, y: 15.2, w: 17.5, h: 15.2, label: "6" } },
  { number: 7, capacityMax: 3, positionMeta: { x: 41.4, y: 53.5, w: 16.5, h: 16, label: "7" } },
  { number: 8, capacityMax: 3, positionMeta: { x: 68.9, y: 53.5, w: 16.5, h: 16, label: "8" } }
];

async function main() {
  for (const table of tableSeed) {
    await prisma.table.upsert({
      where: { number: table.number },
      update: { capacityMax: table.capacityMax, positionMeta: table.positionMeta },
      create: table
    });
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
