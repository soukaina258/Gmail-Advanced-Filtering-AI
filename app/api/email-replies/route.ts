import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"

export async function POST(req: Request) {
  try {
    const { emailId } = await req.json()

    if (!emailId) {
      console.error("Missing emailId in request")
      return NextResponse.json({ error: "Email ID is required" }, { status: 400 })
    }

    console.log(`Fetching ALL replies for email: ${emailId}`)

    // Fetch ALL replies for this email, ordered by creation time (ascending)
    const replies = await prisma.emailReply.findMany({
      where: { emailId },
      orderBy: { createdAt: "asc" }, // Oldest first, like Gmail
    })

    console.log(`Found ${replies.length} total replies for email ${emailId}`)

    // Log each reply for debugging
    replies.forEach((reply, index) => {
      console.log(`Reply ${index + 1}:`, {
        id: reply.id,
        emailId: reply.emailId,
        createdAt: reply.createdAt,
        bodyLength: reply.body?.length || 0,
        bodyPreview: reply.body?.substring(0, 50) + (reply.body?.length > 50 ? "..." : ""),
      })
    })

    // Convert Prisma DateTime to string for JSON serialization
    const serializedReplies = replies.map((reply) => ({
      id: reply.id,
      emailId: reply.emailId,
      body: reply.body,
      createdAt: reply.createdAt.toISOString(),
    }))

    return NextResponse.json({ replies: serializedReplies })
  } catch (error) {
    console.error("API error in email-replies:", error)

    // More detailed error logging
    if (error instanceof Error) {
      console.error("Error name:", error.name)
      console.error("Error message:", error.message)
      console.error("Error stack:", error.stack)
    }

    const errorMessage = error instanceof Error ? error.message : "Unknown error"
    return NextResponse.json(
      {
        error: errorMessage,
        details: error instanceof Error ? error.stack : "No stack trace available",
      },
      { status: 500 },
    )
  }
}
