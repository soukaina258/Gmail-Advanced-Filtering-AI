import { type NextRequest, NextResponse } from "next/server"
import { getServerSession } from "next-auth/next"
import { authOptions } from "@/lib/auth"
import { google } from "googleapis"

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)

    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { action, email } = await req.json()

    switch (action) {
      case "refresh":
        return await refreshToken(email)
      default:
        return NextResponse.json({ error: "Invalid action" }, { status: 400 })
    }
  } catch (error) {
    console.error("Account API error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

async function refreshToken(email: string) {
  try {
    // In a real implementation, you would:
    // 1. Retrieve the refresh token for this email from your database
    // 2. Use the refresh token to get a new access token from Google
    // 3. Update the stored tokens

    // For this example, we'll simulate a token refresh
    const oauth2Client = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
      process.env.NEXTAUTH_URL + "/api/auth/callback/google",
    )

    // This would come from your database in a real implementation
    const refreshToken = "stored_refresh_token_for_this_email"

    oauth2Client.setCredentials({
      refresh_token: refreshToken,
    })

  
  const tokens = await oauth2Client.getAccessToken()
  const { expiry_date } = oauth2Client.credentials

  return NextResponse.json({
    accessToken: tokens.token,
    refreshToken, // Reuse existing refreshToken
    expiresAt: expiry_date || Date.now() + 3600 * 1000,
  })

  } catch (error) {
    console.error("Token refresh error:", error)
    return NextResponse.json({ error: "Failed to refresh token" }, { status: 500 })
  }
}

export async function GET() {
  try {
    const session = await getServerSession(authOptions)

    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // In a real implementation, you would retrieve all accounts for the current user
    // For this example, we'll just return the current session user

    return NextResponse.json({
      accounts: [
        {
          email: session.user?.email,
          name: session.user?.name,
          picture: session.user?.image,
          isActive: true,
        },
      ],
    })
  } catch (error) {
    console.error("Account API error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
