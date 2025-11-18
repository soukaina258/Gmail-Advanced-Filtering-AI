"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useSession } from "next-auth/react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Users, Eye, EyeOff, Mail, ArrowLeft } from "lucide-react"
import { useToast } from "@/components/ui/use-toast"
import { LightModeWrapper } from "@/components/light-mode-wrapper"

export default function AgentLoginPage() {
  const [isLoading, setIsLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const router = useRouter()
  const { data: session, status } = useSession()
  const { toast } = useToast()

  // Redirect to home if not authenticated with Gmail
  if (status === "loading") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-green-50 via-white to-blue-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div>
          <p className="mt-2 text-gray-600">Loading...</p>
        </div>
      </div>
    )
  }

  if (status === "unauthenticated") {
    router.push("/")
    return null
  }

  const handleLogin = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setIsLoading(true)

    const formData = new FormData(event.currentTarget)
    const username = formData.get("username") as string
    const password = formData.get("password") as string

    try {
      // TODO: Replace with actual agent authentication API call
      const response = await fetch("/api/agent/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ username, password }),
      })

      if (response.ok) {
        const result = await response.json()
        console.log("Agent login successful:", result)

        if (result.mustChangePassword) {
          toast({
            title: "Password Change Required",
            description: "Please change your password to continue.",
          })
        } else {
          toast({
            title: "Login Successful",
            description: "Welcome to your dashboard!",
          })
        }

        // Redirect based on response
        const redirectTo = result.redirectTo || "/dashboard"
        window.location.assign(redirectTo)

      } else {
        const error = await response.json()
        console.log("Agent login failed:", error)

        // Check if this is an access denied error that requires Gmail re-authentication
        if (error.redirectToGmail) {
          toast({
            title: "Access Denied",
            description: error.error || "You don't have permission to access this Gmail account.",
            variant: "destructive",
          })

          // Redirect back to the main page with error parameters
          const errorMessage = encodeURIComponent(error.error || "You don't have permission to access this Gmail account. Please contact your administrator.")
          setTimeout(() => {
            window.location.href = `/?error=no_access&message=${errorMessage}`
          }, 2000)
        } else {
          toast({
            title: "Login Failed",
            description: error.error || error.message || "Invalid credentials.",
            variant: "destructive",
          })
        }
      }
    } catch (error) {
      console.error("Login error:", error)
      toast({
        title: "Login Error",
        description: "An error occurred during login. Please try again.",
        variant: "destructive",
      })
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <LightModeWrapper>
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-green-50 via-white to-blue-50 p-4">
        <Button 
          variant="ghost" 
          onClick={() => router.push("/")}
          className="absolute top-4 left-4 flex items-center text-gray-600 hover:text-gray-900"
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Main Page
        </Button>
        <div className="w-full max-w-md">
          <div className="text-center mb-8">
            <div className="flex justify-center mb-6">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-green-600 shadow-lg">
                <Users className="h-8 w-8 text-white" />
              </div>
            </div>
            <h2 className="text-3xl font-bold text-gray-900 mb-2">
              Agent Login
            </h2>
            <p className="text-gray-600 mb-4">
              Enter your agent credentials to continue
            </p>
            
            {/* Gmail Account Info */}
            {session?.user && (
              <div className="flex items-center justify-center gap-2 text-sm text-gray-600 bg-green-50 rounded-lg p-3">
                <Mail className="h-4 w-4 text-green-600" />
                <span>Gmail: {session.user.email}</span>
              </div>
            )}
          </div>

          <Card className="shadow-xl border-0 bg-white/80 backdrop-blur-sm">
            <CardHeader className="text-center pb-6">
              <CardTitle className="text-xl font-semibold">Agent Access</CardTitle>
              <CardDescription className="text-gray-600">
                Use your personal agent credentials
              </CardDescription>
            </CardHeader>
            <CardContent className="px-6 pb-6">
              <form onSubmit={handleLogin} className="space-y-6">
                <div className="space-y-2">
                  <Label htmlFor="username" className="text-sm font-medium text-gray-700">Username</Label>
                  <Input
                    id="username"
                    name="username"
                    type="text"
                    autoComplete="username"
                    required
                    placeholder="agent001"
                    className="w-full h-12 border-gray-200 focus:border-green-500 focus:ring-green-500"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="password" className="text-sm font-medium text-gray-700">Password</Label>
                  <div className="relative">
                    <Input
                      id="password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      required
                      placeholder="••••••••"
                      className="w-full h-12 pr-12 border-gray-200 focus:border-green-500 focus:ring-green-500"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="absolute right-0 top-0 h-12 w-12 hover:bg-gray-100 rounded-r-md"
                      onClick={() => setShowPassword(!showPassword)}
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4 text-gray-500" />
                      ) : (
                        <Eye className="h-4 w-4 text-gray-500" />
                      )}
                    </Button>
                  </div>
                </div>

                <Button
                  type="submit"
                  className="w-full h-12 text-base font-semibold bg-green-600 hover:bg-green-700 transition-colors"
                  disabled={isLoading}
                >
                  {isLoading ? "Signing in..." : "Sign In"}
                </Button>
              </form>
            </CardContent>
          </Card>

          <div className="text-center mt-6">
            <p className="text-xs text-gray-500 mt-2">
              Contact your administrator if you need help with your credentials.
            </p>
          </div>
        </div>
      </div>
    </LightModeWrapper>
  )
}