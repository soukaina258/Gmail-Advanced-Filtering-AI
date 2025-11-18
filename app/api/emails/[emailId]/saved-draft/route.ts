import { NextRequest, NextResponse } from "next/server"
import { getServerSession } from "next-auth/next"
import { authOptions } from "@/lib/auth"
import { prisma } from "@/lib/prisma"

export async function GET(
  req: NextRequest,
  { params }: { params: { emailId: string } }
) {
  try {
    const session = await getServerSession(authOptions)
    
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { emailId } = params
    const userEmail = session.user.email

    // Get the email to verify ownership
    const email = await prisma.email.findUnique({
      where: { id: emailId },
      select: {
        userEmail: true,
        category: {
          select: {
            name: true,
            enableDraftSuggestion: true
          }
        }
      }
    })

    if (!email) {
      return NextResponse.json({ error: "Email not found" }, { status: 404 })
    }

    // Check if user owns this email
    if (email.userEmail !== userEmail) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 })
    }

    // Check if category has draft suggestion enabled
    if (!email.category || !email.category.enableDraftSuggestion) {
      return NextResponse.json({ 
        hasSavedDraft: false,
        message: email.category ? "Draft suggestion not enabled for this category" : "No category assigned to this email"
      })
    }

    // Check if there's a saved draft suggestion
    const savedDraft = await prisma.draftSuggestion.findUnique({
      where: { emailId: emailId },
      select: {
        content: true,
        categoryName: true
      }
    })

    if (!savedDraft) {
      return NextResponse.json({ 
        hasSavedDraft: false,
        message: "No saved draft suggestion found"
      })
    }

    console.log(`✅ Loaded saved draft suggestion for email ${emailId}`)

    return NextResponse.json({
      hasSavedDraft: true,
      draftContent: savedDraft.content,
      categoryName: savedDraft.categoryName
    })

  } catch (error) {
    console.error("Error loading saved draft suggestion:", error)
    return NextResponse.json(
      { error: "Failed to load saved draft suggestion" },
      { status: 500 }
    )
  }
}