import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import type { EmailStatusType } from "@/lib/email-status"

// GET: Fetch all email status data
export async function GET(req: NextRequest) {
  const userEmail = req.nextUrl.searchParams.get("userEmail") || ""
  
  try {
    const emails = await prisma.email.findMany({
      select: {
        id: true,
        status: true,
        handledAt: true,
        read: true,
      },
    })
    
    // Convert to the format expected by the client
    const statusData: Record<string, any> = {}
    
    emails.forEach((email) => {
      statusData[email.id] = {
        status: (email.status as EmailStatusType) || "à traiter",
        updatedAt: email.handledAt?.toISOString() || new Date().toISOString(),
        notes: [], // Notes would need to be stored separately or added to schema
        isRead: email.read,
      }
    })
    
    return NextResponse.json(statusData)
  } catch (error) {
    console.error("Error fetching all email status data:", error)
    return NextResponse.json(
      { error: "Failed to fetch all email status data" },
      { status: 500 }
    )
  }
}