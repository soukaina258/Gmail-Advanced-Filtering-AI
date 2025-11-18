import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { v4 as uuidv4 } from "uuid"

// Define the request types that are supported
type AIRequestType = 'chat' | 'embedding' | 'completion'

interface AIRequestPayload {
  type: AIRequestType
  payload: any // OpenAI-compatible format
  clientId: string // Made required as per design spec
}

export async function POST(request: Request) {
  try {
    const body: AIRequestPayload = await request.json()
    
    // Validate required fields
    if (!body.type || !body.payload || !body.clientId) {
      return NextResponse.json(
        { error: "Missing required fields: type, payload, and clientId" },
        { status: 400 }
      )
    }

    // Validate request type
    const validTypes: AIRequestType[] = ['chat', 'embedding', 'completion']
    if (!validTypes.includes(body.type)) {
      return NextResponse.json(
        { error: `Invalid request type. Must be one of: ${validTypes.join(', ')}` },
        { status: 400 }
      )
    }

    // Basic payload validation for OpenAI compatibility
    if (body.type === 'chat') {
      if (!body.payload.messages || !Array.isArray(body.payload.messages)) {
        return NextResponse.json(
          { error: "Chat requests must include 'messages' array" },
          { status: 400 }
        )
      }
      if (body.payload.messages.length === 0) {
        return NextResponse.json(
          { error: "Chat requests must have at least one message" },
          { status: 400 }
        )
      }
    }

    // Generate unique request ID
    const requestId = uuidv4()
    
    // Create AI request in database
    const aiRequest = await prisma.aIRequest.create({
      data: {
        id: requestId,
        clientId: body.clientId,
        type: body.type,
        payload: body.payload,
        status: 'queued'
      }
    })

    console.log(`🤖 AI Request queued: ${requestId} (type: ${body.type})`)

    return NextResponse.json({
      requestId: aiRequest.id,
      status: aiRequest.status
    })

  } catch (error) {
    console.error("❌ Error in AI Controller request API:", error)
    
    return NextResponse.json(
      { error: "Failed to queue AI request" },
      { status: 500 }
    )
  }
}