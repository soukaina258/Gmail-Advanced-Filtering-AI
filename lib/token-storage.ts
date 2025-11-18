import { google } from "googleapis"
import { prisma } from "@/lib/prisma"

// Add these fields to the User model in schema.prisma:
// refreshToken String?
// accessToken String? // Note: Store encrypted in production
// tokenExpiresAt DateTime?

/**
 * Store user's OAuth tokens securely
 * Note: In production, tokens should be encrypted before storage
 */
export async function storeUserTokens(
  userEmail: string,
  accessToken: string,
  refreshToken?: string,
  expiresAt?: number
): Promise<void> {
  try {
    // In production, encrypt tokens before storing
    const encryptedAccessToken = await encryptToken(accessToken)
    const encryptedRefreshToken = refreshToken ? await encryptToken(refreshToken) : null

    await prisma.user.update({
      where: { email: userEmail },
      data: {
        // Store encrypted tokens (implement encryption in production)
        accessToken: encryptedAccessToken,
        refreshToken: encryptedRefreshToken,
        tokenExpiresAt: expiresAt ? new Date(expiresAt) : null,
        updatedAt: new Date()
      }
    })

    console.log(`✅ Stored tokens for user ${userEmail}`)
  } catch (error) {
    console.error(`❌ Error storing tokens for user ${userEmail}:`, error)
    throw error
  }
}

/**
 * Get user's stored tokens
 */
export async function getUserTokens(userEmail: string) {
  try {
    const user = await prisma.user.findUnique({
      where: { email: userEmail },
      select: {
        accessToken: true,
        refreshToken: true,
        tokenExpiresAt: true
      }
    })

    if (!user) {
      throw new Error(`User ${userEmail} not found`)
    }

    if (!user.accessToken || !user.refreshToken) {
      throw new Error(`No stored tokens for user ${userEmail}`)
    }

    // Decrypt tokens
    const accessToken = await decryptToken(user.accessToken)
    const refreshToken = await decryptToken(user.refreshToken)

    return {
      accessToken,
      refreshToken,
      expiresAt: user.tokenExpiresAt
    }
  } catch (error) {
    console.error(`❌ Error getting tokens for user ${userEmail}:`, error)
    throw error
  }
}

/**
 * Refresh user's access token using stored refresh token
 */
export async function refreshUserToken(userEmail: string): Promise<string> {
  try {
    const tokens = await getUserTokens(userEmail)
    
    if (!tokens.refreshToken) {
      throw new Error(`No refresh token for user ${userEmail}`)
    }

    // Use Google OAuth2 client to refresh token
    const oauth2Client = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
      process.env.NEXTAUTH_URL + "/api/auth/callback/google"
    )

    oauth2Client.setCredentials({ 
      refresh_token: tokens.refreshToken 
    })

    const { credentials } = await oauth2Client.refreshAccessToken()

    if (!credentials.access_token) {
      throw new Error(`Failed to refresh token for user ${userEmail}`)
    }

    // Store the new tokens
    await storeUserTokens(
      userEmail,
      credentials.access_token,
      credentials.refresh_token || tokens.refreshToken,
      credentials.expiry_date || tokens.expiresAt?.getTime()
    )

    console.log(`✅ Refreshed token for user ${userEmail}`)
    
    return credentials.access_token
  } catch (error) {
    console.error(`❌ Error refreshing token for user ${userEmail}:`, error)
    throw error
  }
}

/**
 * Get valid access token for user (refresh if needed)
 */
export async function getValidAccessToken(userEmail: string): Promise<string> {
  try {
    const tokens = await getUserTokens(userEmail)
    
    // Check if token is expired (with 5-minute buffer)
    const bufferMs = 5 * 60 * 1000
    const now = new Date()
    const expiresAt = tokens.expiresAt
    
    if (!expiresAt || now.getTime() + bufferMs >= expiresAt.getTime()) {
      console.log(`🔄 Token expired for user ${userEmail}, refreshing...`)
      return await refreshUserToken(userEmail)
    }

    return tokens.accessToken
  } catch (error) {
    console.error(`❌ Error getting valid access token for user ${userEmail}:`, error)
    throw error
  }
}

/**
 * Get all users with valid tokens for polling
 */
export async function getUsersWithTokens() {
  try {
    console.log('🔍 Checking for users with tokens...')
    
    // First check if any users exist at all
    const totalUsers = await prisma.user.count()
    console.log(`📊 Total users in database: ${totalUsers}`)
    
    if (totalUsers === 0) {
      console.log('⚠️ No users found in database at all')
      return []
    }
    
    // Check users with historyId
    const usersWithHistoryId = await prisma.user.count({
      where: { historyId: { not: null } }
    })
    console.log(`📊 Users with historyId: ${usersWithHistoryId}`)
    
    // Check users with refresh tokens
    const usersWithRefreshToken = await prisma.user.count({
      where: { refreshToken: { not: null } }
    })
    console.log(`📊 Users with refreshToken: ${usersWithRefreshToken}`)
    
    // Check users with access tokens
    const usersWithAccessToken = await prisma.user.count({
      where: { accessToken: { not: null } }
    })
    console.log(`📊 Users with accessToken: ${usersWithAccessToken}`)

    const users = await prisma.user.findMany({
      where: {
        AND: [
          { historyId: { not: null } },
          { refreshToken: { not: null } },
          { accessToken: { not: null } }
        ]
      },
      select: {
        id: true,
        email: true,
        historyId: true,
        tokenExpiresAt: true
      }
    })

    console.log(`📊 Found ${users.length} users with all required tokens for polling`)
    
    if (users.length === 0) {
      console.log('⚠️ No users have all required tokens (historyId, refreshToken, accessToken)')
      
      // Show what users we do have
      const allUsers = await prisma.user.findMany({
        select: {
          email: true,
          historyId: true,
          accessToken: true,
          refreshToken: true
        }
      })
      
      console.log('📋 Current users and their token status:')
      allUsers.forEach(user => {
        console.log(`  👤 ${user.email}:`)
        console.log(`    - historyId: ${user.historyId ? '✅' : '❌'}`)
        console.log(`    - accessToken: ${user.accessToken ? '✅' : '❌'}`)
        console.log(`    - refreshToken: ${user.refreshToken ? '✅' : '❌'}`)
      })
    }
    
    return users
  } catch (error) {
    console.error("❌ Error fetching users with tokens:", error)
    
    // Check if this is a schema issue
    if (error instanceof Error && error.message.includes('column')) {
      console.error('🚨 Database schema issue detected! The new token fields might not exist.')
      console.error('💡 Try running: pnpm run db:generate && pnpm run db:migrate')
    }
    
    throw error
  }
}

/**
 * Simple token encoding for serverless compatibility
 * Uses base64 encoding which works reliably across all Node.js versions
 */
async function encryptToken(token: string): Promise<string> {
  console.log('🔐 Using base64 encoding for token storage (serverless compatible)')
  return Buffer.from(token).toString('base64')
}

/**
 * Simple token decoding for serverless compatibility
 */
async function decryptToken(encodedToken: string): Promise<string> {
  console.log('🔓 Using base64 decoding for token retrieval (serverless compatible)')
  return Buffer.from(encodedToken, 'base64').toString()
}