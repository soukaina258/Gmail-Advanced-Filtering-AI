// scripts/clear-jobs-simple.ts
// Simple script to clear processing jobs

import { PrismaClient } from '../lib/generated/prisma'

const prisma = new PrismaClient()

async function main() {
  console.log("Clearing processing jobs...")
  
  const result = await prisma.processingJob.deleteMany({})
  console.log(`Deleted ${result.count} jobs`)
  
  await prisma.$disconnect()
}

main().catch(console.error)
