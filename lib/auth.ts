import type { NextAuthOptions } from "next-auth"
import GoogleProvider from "next-auth/providers/google"
import { google } from "googleapis"
import { JWT } from "next-auth/jwt"

async function refreshAccessToken(token: JWT): Promise<JWT> {
  try {
    const oauth2Client = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
      process.env.NEXTAUTH_URL + "/api/auth/callback/google"
    )

    oauth2Client.setCredentials({ refresh_token: token.refreshToken })

    const { credentials } = await oauth2Client.refreshAccessToken()

    return {
      ...token,
      accessToken: credentials.access_token,
      expiresAt: credentials.expiry_date || Date.now() + 3600 * 1000,
      refreshToken: credentials.refresh_token || token.refreshToken,
    } as JWT
  } catch (error) {
    console.error("🔴 Failed to refresh token:", error)
    return { ...token, error: "RefreshAccessTokenError" } as JWT
  }
}

export const authOptions: NextAuthOptions = {
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
      authorization: {
        params: {
          scope:
            "https://www.googleapis.com/auth/gmail.modify https://www.googleapis.com/auth/userinfo.profile https://www.googleapis.com/auth/userinfo.email",
          prompt: "consent",
          access_type: "offline",
        },
      },
    }),
  ],
  callbacks: {
    async jwt({ token, account, profile, user, trigger, isNewUser }) {
      // First sign-in or account linking
      if (account && profile && profile.email) {
        console.log(`🔄 HYBRID TOKEN APPROACH: Processing login for ${profile.email}`)
        console.log(`📝 Storing tokens for cron job access during OAuth flow`)
        
        // Initialize Gmail historyId and store tokens for new users
        if (account.access_token) {
          try {
            const { initializeHistoryId } = await import("@/lib/gmail-sync")
            const { storeUserTokens } = await import("@/lib/token-storage")
            
            console.log(`🔄 Initializing Gmail historyId for ${profile.email}...`)
            // Initialize historyId
            await initializeHistoryId(account.access_token, profile.email)
            console.log(`✅ Gmail historyId initialized for ${profile.email}`)
            
            console.log(`🔐 Storing OAuth tokens for cron job access for ${profile.email}...`)
            // Store tokens securely for cron job access
            await storeUserTokens(
              profile.email,
              account.access_token,
              account.refresh_token,
              account.expires_at ? account.expires_at * 1000 : undefined
            )
            console.log(`✅ OAuth tokens stored successfully for ${profile.email} - cron jobs now enabled`)
            
            // Verify tokens were stored (optional verification)
            try {
              const { getUserTokens } = await import("@/lib/token-storage")
              const storedTokens = await getUserTokens(profile.email)
              console.log(`✅ Verification: Tokens successfully retrieved from database for ${profile.email}`)
              console.log(`📊 Token status: accessToken=${!!storedTokens.accessToken}, refreshToken=${!!storedTokens.refreshToken}`)
            } catch (verifyError) {
              console.warn(`⚠️ Verification failed - tokens may not be properly stored for ${profile.email}:`, verifyError)
            }
            
          } catch (error) {
            console.error(`❌ Failed to initialize Gmail sync for ${profile.email}:`, error)
            console.error(`🔧 Token storage error details:`, {
              hasAccessToken: !!account.access_token,
              hasRefreshToken: !!account.refresh_token,
              expiresAt: account.expires_at,
              errorMessage: error instanceof Error ? error.message : String(error)
            })
            // Don't fail the login process if initialization fails
          }
        } else {
          console.warn(`⚠️ No access token available for ${profile.email} during OAuth`)
        }

        console.log(`📝 Returning JWT token for session (user-facing APIs) for ${profile.email}`)
        return {
          ...token,
          accessToken: account.access_token,
          refreshToken: account.refresh_token,
          expiresAt: account.expires_at ? account.expires_at * 1000 : Date.now() + 3600 * 1000,
          email: profile.email,
          name: profile.name,
        } as JWT
      }

      // If access token has not expired yet, return it
      if (token.expiresAt && Date.now() < token.expiresAt) return token

      // Access token expired — try to refresh
      return await refreshAccessToken(token)
    },

    async session({ session, token }) {
      session.accessToken = token.accessToken as string
      session.refreshToken = token.refreshToken as string
      session.expiresAt = token.expiresAt as number
      session.error = token.error as string
      return session
    },
  },
  secret: process.env.NEXTAUTH_SECRET,
  pages: {
    signIn: "/",
  },
}
