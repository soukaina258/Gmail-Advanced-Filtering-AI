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

    const { email, refreshToken } = await req.json()

    if (!email || !refreshToken || typeof refreshToken !== "string") {
      console.error("🔴 Invalid request body:", { email, refreshToken })
      return NextResponse.json({ error: "Email and refreshToken are required" }, { status: 400 })
    }

    const oauth2Client = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
      process.env.NEXTAUTH_URL + "/api/auth/callback/google"
    )

    oauth2Client.setCredentials({ refresh_token: refreshToken })

    try {
      const { credentials } = await oauth2Client.refreshAccessToken()

      if (!credentials.access_token) {
        console.error("🔴 Google returned no access_token", credentials)
        return NextResponse.json({ error: "No access token returned by Google" }, { status: 500 })
      }

      return NextResponse.json({
        accessToken: credentials.access_token,
        refreshToken: credentials.refresh_token || refreshToken,
        expiresAt: credentials.expiry_date || Date.now() + 3600 * 1000,
      })
    } catch (error) {
      console.error("🔴 Failed to refresh token with Google:", error)
      return NextResponse.json({ error: "Failed to refresh token from Google" }, { status: 500 })
    }
  } catch (error) {
    console.error("❌ Server Error in token refresh route:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
