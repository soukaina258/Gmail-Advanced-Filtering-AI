import { useEffect, useState } from "react"

export function useEmailCount() {
  const [count, setCount] = useState<number | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    const fetchCount = async () => {
      try {
        const response = await fetch("/api/emails/count", {
          credentials: "include",
        })
        if (response.ok) {
          const data = await response.json()
          setCount(data.count)
        }
      } catch (error) {
        console.error("Failed to fetch email count:", error)
      } finally {
        setIsLoading(false)
      }
    }

    fetchCount()
  }, [])

  return { count, isLoading }
}