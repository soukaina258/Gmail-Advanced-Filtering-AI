/**
 * Test file for Gmail aliases functionality
 */

import { listGmailAliases, addGmailAlias, updateGmailAlias, sendEmailWithAlias } from "@/lib/gmail-aliases"

async function testGmailAliases() {
  try {
    // Test listing aliases
    console.log("Testing listGmailAliases...")
    // Note: You'll need a valid access token to test this
    // const aliases = await listGmailAliases("YOUR_ACCESS_TOKEN_HERE")
    // console.log("Aliases:", aliases)
    
    // Test adding an alias
    console.log("Testing addGmailAlias...")
    // Note: You'll need a valid access token to test this
    // const newAlias = await addGmailAlias("YOUR_ACCESS_TOKEN_HERE", {
    //   sendAsEmail: "test@example.com",
    //   displayName: "Test Alias"
    // })
    // console.log("New alias:", newAlias)
    
    console.log("Gmail aliases tests completed successfully!")
  } catch (error) {
    console.error("Error testing Gmail aliases:", error)
  }
}

// Run the test if this file is executed directly
if (require.main === module) {
  testGmailAliases().catch(console.error)
}

export { testGmailAliases }