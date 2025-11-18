import { NextRequest, NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { getRobustJobStatus } from "@/lib/robust-batch-processor"
import { prisma } from "@/lib/prisma"

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
}

export async function OPTIONS() {
  return NextResponse.json({}, { headers: corsHeaders })
}

// GET: Get batch processing status for user
export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const userEmail = session.user.email
    const { searchParams } = new URL(req.url)
    const jobId = searchParams.get('jobId')

    if (jobId) {
      // Get specific job status
      const job = await getRobustJobStatus(jobId)
      
      if (!job || job.userEmail !== userEmail) {
        return NextResponse.json({ error: "Job not found" }, { status: 404 })
      }

      return NextResponse.json({
        job,
        timestamp: new Date().toISOString()
      }, { headers: corsHeaders })
    }

    // Get all active jobs for user
    const activeJobs = await prisma.processingSession.findMany({
      where: {
        userEmail,
        status: { in: ['active'] }
      },
      orderBy: { createdAt: 'desc' }
    })

    // Get completed jobs from last 24 hours
    const yesterday = new Date()
    yesterday.setDate(yesterday.getDate() - 1)

    const recentJobs = await prisma.processingSession.findMany({
      where: {
        userEmail,
        status: { in: ['completed', 'failed'] },
        updatedAt: { gte: yesterday }
      },
      orderBy: { updatedAt: 'desc' },
      take: 5
    })

    // Get total "Autre" emails count
    const autreCategory = await prisma.category.findFirst({
      where: { userEmail, name: "Autre" }
    })

    let autreEmailsCount = 0
    if (autreCategory) {
      const sevenDaysAgo = new Date()
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)

      autreEmailsCount = await prisma.email.count({
        where: {
          userEmail,
          categoryId: autreCategory.id,
          trash: false,
          date: { gte: sevenDaysAgo }
        }
      })
    }

    return NextResponse.json({
      activeJobs,
      recentJobs,
      autreEmailsCount,
      isProcessing: activeJobs.length > 0,
      timestamp: new Date().toISOString()
    }, { headers: corsHeaders })

  } catch (error) {
    console.error("❌ BATCH-STATUS: Error getting status:", error)
    return NextResponse.json(
      { error: "Failed to get batch status" },
      { status: 500, headers: corsHeaders }
    )
  }
}