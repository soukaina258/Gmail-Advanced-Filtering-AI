import { NextRequest, NextResponse } from "next/server"
import { getToken } from "next-auth/jwt"
import { getUserTokens } from "@/lib/token-storage"

/**
 * Verify that automatic token storage is working
 * This endpoint checks if the user has stored tokens after login
 */
export async function GET(req: NextRequest) {
  try {
    const sessionToken = await getToken({ req, secret: process.env.NEXTAUTH_SECRET })
    
    if (!sessionToken?.email) {
      return NextResponse.json(
        { error: "No valid session. Please log in first." },
        { status: 401 }
      )
    }

    try {
      // Check if user has stored tokens for cron jobs
      const storedTokens = await getUserTokens(sessionToken.email)
      
      return NextResponse.json({
        success: true,
        userEmail: sessionToken.email,
        sessionTokens: {
          hasAccessToken: !!sessionToken.accessToken,
          hasRefreshToken: !!sessionToken.refreshToken,
          expiresAt: sessionToken.expiresAt
        },
        storedTokens: {
          hasAccessToken: !!storedTokens.accessToken,
          hasRefreshToken: !!storedTokens.refreshToken,
          expiresAt: storedTokens.expiresAt
        },
        message: "✅ AUTOMATIC TOKEN STORAGE IS WORKING! Both session and stored tokens available.",
        cronJobReady: true
      })
      
    } catch (storageError) {
      return NextResponse.json({
        success: false,
        userEmail: sessionToken.email,
        sessionTokens: {
          hasAccessToken: !!sessionToken.accessToken,
          hasRefreshToken: !!sessionToken.refreshToken,
          expiresAt: sessionToken.expiresAt
        },
        storedTokens: {
          hasAccessToken: false,
          hasRefreshToken: false,
          expiresAt: null
        },
        error: "Session tokens work but stored tokens missing",
        message: "❌ AUTOMATIC TOKEN STORAGE FAILED - cron jobs won't work",
        cronJobReady: false,
        details: storageError instanceof Error ? storageError.message : String(storageError)
      })
    }
    
  } catch (error) {
    return NextResponse.json(
      {
        error: "Failed to verify token status",
        details: error instanceof Error ? error.message : String(error)
      },
      { status: 500 }
    )
  }
}