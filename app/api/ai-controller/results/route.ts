import { NextResponse } from "next/server"
import { getCompletedResultsByClient, getFailedRequestsWithDetails } from "@/lib/ai-request-processor"

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const clientId = searchParams.get('clientId')
    const type = searchParams.get('type')
    const limit = parseInt(searchParams.get('limit') || '50')
    const includeFailures = searchParams.get('includeFailures') === 'true'

    if (!clientId) {
      return NextResponse.json(
        { error: "clientId parameter is required" },
        { status: 400 }
      )
    }

    // Validate limit
    if (limit < 1 || limit > 200) {
      return NextResponse.json(
        { error: "limit must be between 1 and 200" },
        { status: 400 }
      )
    }

    // Get completed results
    const completedResults = await getCompletedResultsByClient(
      clientId, 
      type || undefined, 
      limit
    )

    const response: any = {
      clientId,
      completed: completedResults,
      count: {
        completed: completedResults.length
      }
    }

    // Include failed requests if requested
    if (includeFailures) {
      const failedResults = await getFailedRequestsWithDetails(clientId, limit)
      response.failed = failedResults
      response.count.failed = failedResults.length
    }

    return NextResponse.json(response)

  } catch (error) {
    console.error("❌ Error in AI Controller results API:", error)
    
    return NextResponse.json(
      { error: "Failed to get client results" },
      { status: 500 }
    )
  }
}