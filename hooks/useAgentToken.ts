import { useEffect, useState } from "react"
import { decode } from "jsonwebtoken"
import type { AgentTokenData } from "@/lib/agent-token"

// type now imported from lib/agent-token

// Client-side version of the hook
export function useAgentTokenClient() {
  const [tokenData, setTokenData] = useState<AgentTokenData | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    const fetchTokenData = () => {
      try {
        setIsLoading(true)
        
        // Log all cookies for debugging
        console.log("🚀 AGENT-TOKEN: All cookies:", document.cookie);
        
        // More robust cookie parsing
        const cookies = document.cookie.split(';').map(cookie => cookie.trim());
        let token = null;
        
        for (const cookie of cookies) {
          if (cookie.startsWith('agent-token')) {
            token = cookie.substring('agent-token'.length);
            break;
          }
        }
        
        console.log("🚀 AGENT-TOKEN: Found token:", token);
        
        if (token) {
          // Decode the JWT token
          const decoded = decode(token) as AgentTokenData
          console.log("🚀 AGENT-TOKEN: Decoded token data:", decoded);
          setTokenData(decoded)
        } else {
          console.log("🚀 AGENT-TOKEN: No agent-token cookie found");
        }
      } catch (error) {
        console.error("Error decoding agent token:", error)
      } finally {
        setIsLoading(false)
      }
    }

    // Add a small delay to ensure cookies are set
    const timer = setTimeout(fetchTokenData, 100);
    
    // Also check for token changes periodically (in case of cookie updates)
    const interval = setInterval(fetchTokenData, 1000);
    
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
    };
  }, [])

  return { tokenData, isLoading }
}

// Server-side version of the hook
// server-side util moved to lib/agent-token