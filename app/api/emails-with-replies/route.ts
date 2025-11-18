import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"

export async function POST(req: Request) {
  try {
    const raw = await req.text()

    if (!raw) {
      return NextResponse.json({ error: "Empty request body" }, { status: 400 })
    }

    let parsed: any
    try {
      parsed = JSON.parse(raw)
    } catch (e) {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 })
    }

    const { userEmail } = parsed

    if (!userEmail) {
      return NextResponse.json({ error: "User email is required" }, { status: 400 })
    }

    console.log(`📩 Fetching emails with replies for user: ${userEmail}`)

    const emails = await prisma.email.findMany({
      where: {
        userEmail,
        replies: {
          some: {},
        },
      },
      include: {
        replies: true,
        attachments: true,
      },
      orderBy: {
        date: "desc",
      },
    })

    return NextResponse.json({ emails })
  } catch (error) {
    console.error("❌ API error in /api/emails-with-replies:", error)
    const errorMessage = error instanceof Error ? error.message : "Unknown error"
    return NextResponse.json({ error: errorMessage }, { status: 500 })
  }
}
