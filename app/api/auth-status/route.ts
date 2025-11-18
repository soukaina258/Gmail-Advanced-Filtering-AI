import { NextRequest, NextResponse } from "next/server"
import { getToken } from "next-auth/jwt"
import { verifyAgentToken } from "@/lib/agent-auth"

export async function GET(req: NextRequest) {
  try {
    // Check Gmail OAuth status
    const gmailToken = await getToken({ req, secret: process.env.NEXTAUTH_SECRET })
    
    // Check Agent authentication status
    const agentAuth = await verifyAgentToken(req)
    
    return NextResponse.json({
      gmail: {
        authenticated: !!gmailToken,
        email: gmailToken?.email || null,
        accessToken: !!gmailToken?.accessToken
      },
      agent: {
        authenticated: agentAuth.success,
        agent: agentAuth.agent || null,
        error: agentAuth.error || null
      }
    })
    
  } catch (error) {
    console.error("Auth status check error:", error)
    return NextResponse.json(
      { error: "Failed to check authentication status" },
      { status: 500 }
    )
  }
}
