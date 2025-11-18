import { NextResponse } from "next/server"
import { getMultipleAIRequestResults } from "@/lib/ai-request-processor"

interface BatchStatusRequest {
  requestIds: string[]
}

export async function POST(request: Request) {
  try {
    const body: BatchStatusRequest = await request.json()
    
    // Validate request
    if (!body.requestIds || !Array.isArray(body.requestIds)) {
      return NextResponse.json(
        { error: "requestIds array is required" },
        { status: 400 }
      )
    }

    if (body.requestIds.length === 0) {
      return NextResponse.json(
        { error: "At least one request ID is required" },
        { status: 400 }
      )
    }

    // Limit batch size to prevent abuse
    if (body.requestIds.length > 100) {
      return NextResponse.json(
        { error: "Maximum 100 request IDs allowed per batch" },
        { status: 400 }
      )
    }

    // Get results for all requested IDs
    const results = await getMultipleAIRequestResults(body.requestIds)

    return NextResponse.json({
      results,
      count: Object.keys(results).length
    })

  } catch (error) {
    console.error("❌ Error in AI Controller batch status API:", error)
    
    return NextResponse.json(
      { error: "Failed to get batch request status" },
      { status: 500 }
    )
  }
}