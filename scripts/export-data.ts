import fs from "fs";
import { PrismaClient } from "../lib/generated/prisma";

async function exportFullDB() {
  const prisma = new PrismaClient();
  const exportedData = {} as Record<string, any[]>;

  try {
    // List of all model names from the schema
    const modelNames = [
      "Email",
      "Category",
      "User",
      "Admin",
      "EmailAddress",
      "AgentEmailAccess",
      "Agent",
      "Team",
      "TeamMember",
      "TeamEmailAccess",
      "EmailAction",
      "AgentStatistics",
      "EmailReply",
      "Attachment",
      "ProcessingJob",
      "EmailPresence",
      "ProcessingSession",
      "ReplyTemplate",
      "AutoResponseRule",
      "AutoResponseCondition",
      "AutoResponseTemplate",
      "AutoResponseAction",
      "AutoResponseConfig",
      "AutoResponseLog"
    ];

    console.log("📦 Detected models:", modelNames.join(", "));

    for (const model of modelNames) {
      console.log(`→ Exporting ${model}...`);
      const data = await (prisma as any)[model].findMany();
      exportedData[model] = data;
    }

    await fs.promises.writeFile(
      "export.json",
      JSON.stringify(exportedData, null, 2)
    );
    console.log("✅ Export complete → export.json");
  } catch (error) {
    console.error("❌ Export failed:", error);
  } finally {
    await prisma.$disconnect();
  }
}

exportFullDB();
