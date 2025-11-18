import { NextResponse } from "next/server"
import { getAIRequestResult } from "@/lib/ai-request-processor"

interface RouteParams {
  params: {
    id: string
  }
}

export async function GET(request: Request, { params }: RouteParams) {
  try {
    const { id } = params

    if (!id) {
      return NextResponse.json(
        { error: "Request ID is required" },
        { status: 400 }
      )
    }

    // Use the enhanced result processing function
    const requestResult = await getAIRequestResult(id)

    // Return the comprehensive request information
    const response: any = {
      id: id,
      status: requestResult.status,
      type: requestResult.type,
      clientId: requestResult.clientId,
      createdAt: requestResult.createdAt,
      updatedAt: requestResult.updatedAt
    }

    // Include result if completed
    if (requestResult.status === 'completed' && requestResult.result) {
      response.result = requestResult.result
      response.processedAt = requestResult.processedAt
    }

    // Include detailed error information if failed
    if (requestResult.status === 'failed' && requestResult.error) {
      response.error = requestResult.error
    }

    return NextResponse.json(response)

  } catch (error) {
    console.error("❌ Error in AI Controller status API:", error)
    
    // Check if it's a "not found" error
    if (error instanceof Error && error.message.includes('not found')) {
      return NextResponse.json(
        { error: "Request not found" },
        { status: 404 }
      )
    }
    
    return NextResponse.json(
      { error: "Failed to get request status" },
      { status: 500 }
    )
  }
}