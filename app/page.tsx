"use client"

import { useRouter, useSearchParams } from "next/navigation"
import { signIn } from "next-auth/react"
import { useState, useEffect, Suspense } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Shield, Users, Mail, ArrowRight, AlertTriangle } from "lucide-react"
import { LightModeWrapper } from "@/components/light-mode-wrapper"

// Component to handle search params (needs to be wrapped in Suspense)
function ErrorHandler({ onError }: { onError: (message: string) => void }) {
  const router = useRouter()
  const searchParams = useSearchParams()

  useEffect(() => {
    const error = searchParams.get('error')
    const message = searchParams.get('message')

    if (error === 'no_access' && message) {
      onError(decodeURIComponent(message))
      // Clear the URL parameters
      router.replace('/', { scroll: false })
    }
  }, [searchParams, router, onError])

  return null
}

export default function Home() {
  const router = useRouter()
  const [isLoading, setIsLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const handleAdminLogin = () => {
    router.push("/admin-login")
  }

  const handleAgentLogin = async () => {
    setIsLoading(true)
    setErrorMessage(null) // Clear any previous error messages
    try {
      await signIn("google", {
        callbackUrl: "/agent/login", // After Gmail auth, go to agent login
      })
    } catch (error) {
      console.error("Authentication error:", error)
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <LightModeWrapper>
      <Suspense fallback={null}>
        <ErrorHandler onError={setErrorMessage} />
      </Suspense>
      <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50 flex items-center justify-center p-4">
        <div className="w-full max-w-4xl">
        {/* Header */}
        <div className="text-center mb-12">
          <div className="flex items-center justify-center mb-6">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary">
              <Mail className="h-8 w-8 text-primary-foreground" />
            </div>
          </div>
          <h1 className="text-4xl font-bold text-gray-900 mb-4">
            Email Management System
          </h1>
          <p className="text-xl text-gray-600 max-w-2xl mx-auto">
            Choose your role to access the email management platform
          </p>
        </div>

        {/* Error Message */}
        {errorMessage && (
          <div className="max-w-3xl mx-auto mb-8">
            <Alert className="border-red-200 bg-red-50">
              <AlertTriangle className="h-4 w-4 text-red-600" />
              <AlertTitle className="text-red-800">Access Denied</AlertTitle>
              <AlertDescription className="text-red-700">
                {errorMessage}
              </AlertDescription>
            </Alert>
          </div>
        )}

        {/* Role Selection Cards */}
        <div className="grid md:grid-cols-2 gap-8 max-w-3xl mx-auto">
          {/* Admin Card */}
          <Card className="relative overflow-hidden border-2 hover:border-primary/50 transition-all duration-300 hover:shadow-lg group cursor-pointer">
            <CardHeader className="text-center pb-4">
              <div className="flex items-center justify-center mb-4">
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 group-hover:bg-primary/20 transition-colors">
                  <Shield className="h-8 w-8 text-primary" />
                </div>
              </div>
              <CardTitle className="text-2xl font-bold text-gray-900">
                Administrator
              </CardTitle>
              <CardDescription className="text-base">
                Manage agents, view analytics, and configure the system
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-0">
              <ul className="space-y-3 mb-6">
                <li className="flex items-center text-sm text-gray-600">
                  <div className="w-2 h-2 bg-primary rounded-full mr-3"></div>
                  Manage email agents
                </li>
                <li className="flex items-center text-sm text-gray-600">
                  <div className="w-2 h-2 bg-primary rounded-full mr-3"></div>
                  View performance analytics
                </li>
                <li className="flex items-center text-sm text-gray-600">
                  <div className="w-2 h-2 bg-primary rounded-full mr-3"></div>
                  System configuration
                </li>
                <li className="flex items-center text-sm text-gray-600">
                  <div className="w-2 h-2 bg-primary rounded-full mr-3"></div>
                  Monitor email processing
                </li>
              </ul>
              <Button
                className="w-full group-hover:bg-primary group-hover:text-primary-foreground transition-colors"
                variant="outline"
                onClick={handleAdminLogin}
              >
                Access Admin Panel
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </CardContent>
          </Card>

          {/* Agent Card */}
          <Card className="relative overflow-hidden border-2 hover:border-primary/50 transition-all duration-300 hover:shadow-lg group cursor-pointer">
            <CardHeader className="text-center pb-4">
              <div className="flex items-center justify-center mb-4">
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-green-100 group-hover:bg-green-200 transition-colors">
                  <Users className="h-8 w-8 text-green-600" />
                </div>
              </div>
              <CardTitle className="text-2xl font-bold text-gray-900">
                Agent
              </CardTitle>
              <CardDescription className="text-base">
                Handle emails, categorize messages, and respond to customers
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-0">
              <ul className="space-y-3 mb-6">
                <li className="flex items-center text-sm text-gray-600">
                  <div className="w-2 h-2 bg-green-600 rounded-full mr-3"></div>
                  Process incoming emails
                </li>
                <li className="flex items-center text-sm text-gray-600">
                  <div className="w-2 h-2 bg-green-600 rounded-full mr-3"></div>
                  Categorize messages
                </li>
                <li className="flex items-center text-sm text-gray-600">
                  <div className="w-2 h-2 bg-green-600 rounded-full mr-3"></div>
                  Respond to customers
                </li>
                <li className="flex items-center text-sm text-gray-600">
                  <div className="w-2 h-2 bg-green-600 rounded-full mr-3"></div>
                  Track performance
                </li>
              </ul>
              <Button
                className="w-full bg-green-600 hover:bg-green-700 text-white"
                onClick={handleAgentLogin}
                disabled={isLoading}
              >
                {isLoading ? "Connecting..." : "Sign in with Gmail"}
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </CardContent>
          </Card>
        </div>

        {/* Footer */}
        <div className="text-center mt-12">
          <p className="text-sm text-gray-500">
            Secure email management platform for teams
          </p>
        </div>
        </div>
      </div>
    </LightModeWrapper>
  )
}
