import { decode } from "jsonwebtoken"

export interface AgentTokenData {
  agentId: string
  username: string
  role: string
  isParentAccount?: boolean
  childAccounts?: Array<{ email: string; name: string }>
  exp: number
  iat: number
}

export async function getAgentTokenServer(): Promise<AgentTokenData | null> {
  try {
    const cookieStore = await import("next/headers").then((m) => m.cookies())
    const cookies = await cookieStore
    const token = cookies.get("agent-token")?.value

    if (token) {
      const decoded = decode(token) as AgentTokenData
      return decoded
    }
    return null
  } catch (error) {
    console.error("Error decoding agent token:", error)
    return null
  }
}


