import { NextRequest, NextResponse } from "next/server"
import { getToken } from "next-auth/jwt"
import { storeUserTokens } from "@/lib/token-storage"
import { initializeHistoryId } from "@/lib/gmail-sync"

/**
 * Manual endpoint to initialize tokens for existing users
 * Call this after logging in to set up Gmail sync for existing users
 */
export async function POST(req: NextRequest) {
  try {
    const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET })
    
    if (!token?.accessToken || !token?.email) {
      return NextResponse.json(
        { error: "No valid session. Please log in first." },
        { status: 401 }
      )
    }

    console.log(`🔧 HYBRID TOKEN ARCHITECTURE: Initializing stored tokens for cron job access`)
    console.log(`📝 NOTE: User APIs use session tokens, cron jobs use stored database tokens`)
    console.log(`🔧 Initializing tokens for user: ${token.email}`)

    try {
      // Initialize historyId if not already done
      await initializeHistoryId(token.accessToken, token.email)
      
      // Store tokens for cron job access
      await storeUserTokens(
        token.email,
        token.accessToken,
        token.refreshToken,
        token.expiresAt
      )

      console.log(`✅ Successfully initialized tokens for user: ${token.email}`)

      return NextResponse.json({
        success: true,
        message: "Tokens initialized successfully for cron job access",
        architecture: "HYBRID: Session tokens for user APIs, stored tokens for cron jobs",
        userEmail: token.email,
        cronJobReady: true
      })
      
    } catch (error) {
      console.error(`❌ Failed to initialize tokens for ${token.email}:`, error)
      return NextResponse.json(
        { 
          error: "Failed to initialize tokens",
          details: error instanceof Error ? error.message : String(error)
        },
        { status: 500 }
      )
    }
    
  } catch (error) {
    console.error("❌ Init user tokens failed:", error)
    return NextResponse.json(
      {
        error: "Request failed",
        details: error instanceof Error ? error.message : String(error)
      },
      { status: 500 }
    )
  }
}

export async function GET(req: NextRequest) {
  try {
    const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET })
    
    if (!token?.email) {
      return NextResponse.json(
        { error: "No valid session" },
        { status: 401 }
      )
    }

    // Check if user already has tokens stored
    const { getUsersWithTokens } = await import("@/lib/token-storage")
    const users = await getUsersWithTokens()
    const userHasTokens = users.some(u => u.email === token.email)

    return NextResponse.json({
      userEmail: token.email,
      hasTokensStored: userHasTokens,
      accessToken: !!token.accessToken,
      message: userHasTokens 
        ? "User already has tokens stored" 
        : "User needs token initialization"
    })
    
  } catch (error) {
    return NextResponse.json(
      {
        error: "Failed to check token status",
        details: error instanceof Error ? error.message : String(error)
      },
      { status: 500 }
    )
  }
}