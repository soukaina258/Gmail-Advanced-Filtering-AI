import { prisma } from "@/lib/prisma";

async function testSimplifiedPolling() {
  console.log("Testing simplified Gmail polling implementation...");
  
  // Get a test user
  const user = await prisma.user.findFirst();
  if (!user) {
    console.log("No users found in database");
    return;
  }
  
  console.log(`Test user: ${user.email}`);
  console.log(`Current historyId: ${user.historyId}`);
  
  // Test finding emails that need auto-response
  const emailsNeedingResponse = await prisma.email.findMany({
    where: {
      userEmail: user.email,
      read: false,
      category: {
        enableAutoResponse: true
      }
    },
    include: {
      category: true
    },
    take: 5
  });
  
  console.log(`Found ${emailsNeedingResponse.length} emails needing auto-response:`);
  
  for (const email of emailsNeedingResponse) {
    console.log(`- ${email.subject} (${email.category?.name})`);
  }
  
  // Test the auto-response engine
  const { AutoResponseEngine } = await import('@/lib/auto-response-engine');
  const engine = AutoResponseEngine.getInstance();
  
  console.log("Auto-response engine initialized");
}

// Run the test
testSimplifiedPolling().catch(console.error);