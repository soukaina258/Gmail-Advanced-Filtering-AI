import { NextRequest, NextResponse } from "next/server"
import { getToken } from "next-auth/jwt"
import { prisma } from "@/lib/prisma"

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url)
    const checkType = url.searchParams.get('check') || 'all'

    const diagnostics: any = {
      timestamp: new Date().toISOString(),
      checks: {}
    }

    // Check 1: Current session
    if (checkType === 'all' || checkType === 'session') {
      try {
        const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET })
        diagnostics.checks.session = {
          status: 'SUCCESS',
          hasToken: !!token,
          userEmail: token?.email,
          hasAccessToken: !!token?.accessToken,
          hasRefreshToken: !!token?.refreshToken,
          expiresAt: token?.expiresAt,
          tokenExpired: token?.expiresAt ? Date.now() > token.expiresAt : null
        }
      } catch (error) {
        diagnostics.checks.session = {
          status: 'ERROR',
          error: error instanceof Error ? error.message : String(error)
        }
      }
    }

    // Check 2: Database schema
    if (checkType === 'all' || checkType === 'schema') {
      try {
        // Try to query the User table with new fields
        const userCount = await prisma.user.count()
        const userWithTokens = await prisma.user.count({
          where: {
            AND: [
              { accessToken: { not: null } },
              { refreshToken: { not: null } }
            ]
          }
        })

        diagnostics.checks.schema = {
          status: 'SUCCESS',
          totalUsers: userCount,
          usersWithTokens: userWithTokens,
          message: 'Database schema appears to be updated'
        }
      } catch (error) {
        diagnostics.checks.schema = {
          status: 'ERROR',
          error: error instanceof Error ? error.message : String(error),
          message: 'Database schema may need updating. Run: npx prisma db push'
        }
      }
    }

    // Check 3: User token storage
    if (checkType === 'all' || checkType === 'tokens') {
      try {
        const users = await prisma.user.findMany({
          select: {
            email: true,
            historyId: true,
            accessToken: true,
            refreshToken: true,
            tokenExpiresAt: true,
            createdAt: true,
            updatedAt: true
          }
        })

        diagnostics.checks.tokens = {
          status: 'SUCCESS',
          totalUsers: users.length,
          usersWithHistoryId: users.filter(u => u.historyId).length,
          usersWithAccessToken: users.filter(u => u.accessToken).length,
          usersWithRefreshToken: users.filter(u => u.refreshToken).length,
          users: users.map(u => ({
            email: u.email,
            hasHistoryId: !!u.historyId,
            hasAccessToken: !!u.accessToken,
            hasRefreshToken: !!u.refreshToken,
            tokenExpiry: u.tokenExpiresAt,
            lastUpdated: u.updatedAt
          }))
        }
      } catch (error) {
        diagnostics.checks.tokens = {
          status: 'ERROR',
          error: error instanceof Error ? error.message : String(error)
        }
      }
    }

    // Check 4: Cron job health
    if (checkType === 'all' || checkType === 'cron') {
      try {
        // Check if polling endpoint is accessible
        const pollResponse = await fetch(`${req.nextUrl.origin}/api/poll-gmail`, {
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${process.env.CRON_SECRET || 'dev-secret'}`
          }
        })

        diagnostics.checks.cron = {
          status: pollResponse.ok ? 'SUCCESS' : 'WARNING',
          pollEndpointStatus: pollResponse.status,
          message: pollResponse.ok 
            ? 'Polling endpoint is accessible' 
            : 'Polling endpoint returned error'
        }
      } catch (error) {
        diagnostics.checks.cron = {
          status: 'ERROR',
          error: error instanceof Error ? error.message : String(error),
          message: 'Failed to check polling endpoint'
        }
      }
    }

    return NextResponse.json(diagnostics)
  } catch (error) {
    console.error("❌ Gmail sync debug failed:", error)
    return NextResponse.json(
      {
        error: "Debug check failed",
        details: error instanceof Error ? error.message : String(error),
        timestamp: new Date().toISOString()
      },
      { status: 500 }
    )
  }
}

export async function POST(req: NextRequest) {
  try {
    const { action } = await req.json()

    if (action === 'force-token-refresh') {
      const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET })
      
      if (!token?.email) {
        return NextResponse.json(
          { error: "No valid session" },
          { status: 401 }
        )
      }

      // Force re-initialize tokens for current user
      try {
        const response = await fetch(`${req.nextUrl.origin}/api/init-user-tokens`, {
          method: 'POST',
          headers: {
            'Cookie': req.headers.get('cookie') || ''
          }
        })

        const result = await response.json()

        return NextResponse.json({
          action: 'force-token-refresh',
          success: response.ok,
          result
        })
      } catch (error) {
        return NextResponse.json({
          action: 'force-token-refresh',
          success: false,
          error: error instanceof Error ? error.message : String(error)
        }, { status: 500 })
      }
    }

    if (action === 'test-polling') {
      try {
        const response = await fetch(`${req.nextUrl.origin}/api/poll-gmail`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${process.env.CRON_SECRET || 'dev-secret'}`,
            'Content-Type': 'application/json'
          }
        })

        const result = await response.json()

        return NextResponse.json({
          action: 'test-polling',
          success: response.ok,
          result
        })
      } catch (error) {
        return NextResponse.json({
          action: 'test-polling',
          success: false,
          error: error instanceof Error ? error.message : String(error)
        }, { status: 500 })
      }
    }

    return NextResponse.json(
      { error: 'Invalid action' },
      { status: 400 }
    )
  } catch (error) {
    return NextResponse.json(
      {
        error: "POST request failed",
        details: error instanceof Error ? error.message : String(error)
      },
      { status: 500 }
    )
  }
}