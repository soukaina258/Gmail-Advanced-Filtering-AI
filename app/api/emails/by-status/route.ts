import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import type { EmailStatusType } from "@/lib/email-status"

// GET: Get emails by status
export async function GET(req: NextRequest) {
  const status = req.nextUrl.searchParams.get("status") as EmailStatusType
  const userEmail = req.nextUrl.searchParams.get("userEmail") || ""
  
  if (!status) {
    return NextResponse.json(
      { error: "Status parameter is required" },
      { status: 400 }
    )
  }
  
  try {
    const emails = await prisma.email.findMany({
      where: {
        status: status,
        trash: false, // Don't include emails in trash
      },
      select: {
        id: true,
      },
    })
    
    return NextResponse.json({
      emailIds: emails.map(email => email.id),
    })
  } catch (error) {
    console.error(`Error fetching emails with status ${status}:`, error)
    return NextResponse.json(
      { error: "Failed to fetch emails by status" },
      { status: 500 }
    )
  }
}