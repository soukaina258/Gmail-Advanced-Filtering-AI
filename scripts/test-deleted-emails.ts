import { prisma } from "@/lib/prisma"
import { getValidAccessToken } from "@/lib/token-storage"
import { getGmailHistory, processDeletedEmails } from "@/lib/gmail-sync"

async function testDeletedEmails() {
  console.log("🔍 Testing deleted email detection...")
  
  try {
    // Get a test user
    const user = await prisma.user.findFirst({
      where: {
        historyId: { not: null },
        refreshToken: { not: null }
      }
    })
    
    if (!user) {
      console.log("❌ No user found with required tokens")
      return
    }
    
    console.log(`👤 Testing with user: ${user.email}`)
    
    // Get valid access token
    const accessToken = await getValidAccessToken(user.email)
    console.log("✅ Got valid access token")
    
    // Get Gmail history
    if (!user.historyId) {
      console.log("❌ No historyId found for user")
      return
    }
    
    console.log(`🔍 Fetching history since ${user.historyId}`)
    const history = await getGmailHistory(accessToken, user.historyId)
    console.log(`✅ Fetched history with ${history.history?.length || 0} records`)
    
    // Process deleted emails
    const deletedCount = await processDeletedEmails(user.email, history)
    console.log(`🗑️ Processed ${deletedCount} deleted emails`)
    
    console.log("✅ Test completed successfully")
  } catch (error) {
    console.error("❌ Test failed:", error)
  }
}

// Run the test
testDeletedEmails().catch(console.error)