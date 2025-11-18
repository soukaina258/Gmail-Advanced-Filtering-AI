import { prisma } from "@/lib/prisma"

async function testDraftSuggestion() {
  try {
    // Find an email with a category that has draft suggestion enabled
    const email = await prisma.email.findFirst({
      where: {
        category: {
          enableDraftSuggestion: true
        }
      },
      include: {
        category: true
      }
    })

    if (!email) {
      console.log("No email found with draft suggestion enabled")
      return
    }

    console.log(`Testing draft suggestion for email: ${email.subject}`)
    console.log(`Category: ${email.category?.name}`)
    console.log(`Draft suggestion enabled: ${email.category?.enableDraftSuggestion}`)

    // Check if draft suggestion already exists
    const existingDraft = await prisma.draftSuggestion.findUnique({
      where: { emailId: email.id }
    })

    if (existingDraft) {
      console.log("Draft suggestion already exists:")
      console.log(existingDraft.content)
    } else {
      console.log("No existing draft suggestion found")
    }
  } catch (error) {
    console.error("Error testing draft suggestion:", error)
  }
}

testDraftSuggestion()