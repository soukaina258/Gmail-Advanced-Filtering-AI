import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"

export async function GET(req: NextRequest) {
  try {
    // Check database connectivity
    await prisma.$queryRaw`SELECT 1`
    
    // Get stats about pending tasks
    const pendingTasks = await prisma.processingJob.count({
      where: {
        status: 'queued',
        type: {
          in: ['email_processing', 'reply_email', 'new_email']
        }
      }
    })
    
    const processingTasks = await prisma.processingJob.count({
      where: {
        status: 'processing',
        type: {
          in: ['email_processing', 'reply_email', 'new_email']
        }
      }
    })
    
    const failedTasks = await prisma.processingJob.count({
      where: {
        status: 'failed',
        type: {
          in: ['email_processing', 'reply_email', 'new_email']
        }
      }
    })
    
    const healthStatus = {
      status: "healthy",
      timestamp: new Date().toISOString(),
      database: "connected",
      tasks: {
        pending: pendingTasks,
        processing: processingTasks,
        failed: failedTasks
      }
    }
    
    return NextResponse.json(healthStatus)
  } catch (error) {
    console.error("Health check failed:", error)
    return NextResponse.json(
      { 
        status: "unhealthy", 
        error: error instanceof Error ? error.message : "Unknown error"
      },
      { status: 500 }
    )
  }
}