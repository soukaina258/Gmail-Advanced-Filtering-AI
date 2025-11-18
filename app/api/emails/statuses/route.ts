import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import type { EmailStatusType } from "@/lib/email-status"

// GET: Fetch all email status data
export async function GET(req: NextRequest) {
  const userEmail = req.nextUrl.searchParams.get("userEmail") || ""
  
  try {
    const emails = await prisma.email.findMany({
      select: {
        isHandled: true,
        id: true,
        handledAt: true
      },
    })
    
    

      const statuses = Object.fromEntries(
        emails.map(email => [email.id, email.isHandled])
      )
      
      return NextResponse.json(statuses)
      

  
    
  } catch (error) {
    console.error("Error fetching all email status data:", error)
    return NextResponse.json(
      { error: "Failed to fetch all email status data" },
      { status: 500 }
    )
  }
}