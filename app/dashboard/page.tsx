import { getServerSession } from "next-auth/next"
import { authOptions } from "@/lib/auth"
import { redirect } from "next/navigation"
import Dashboard from "@/components/dashboard"
import { getAgentTokenServer, type AgentTokenData } from "@/lib/agent-token"

export default async function DashboardPage() {
  const session = await getServerSession(authOptions)
  const agentTokenData: AgentTokenData | null = await getAgentTokenServer()

  if (!session?.user?.email) {
    redirect("/")
  }

  return <Dashboard session={session} agentTokenData={agentTokenData} />
}
