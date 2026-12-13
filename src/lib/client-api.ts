export interface ApiClientError {
  message: string
  status: number
  errors?: Record<string, string[]>
}

export interface ApiFetchOptions extends RequestInit {
  onWarning?: (message: string) => void
}

export async function apiFetch<T = unknown>(
  url: string,
  options: ApiFetchOptions = {}
): Promise<T> {
  const { onWarning, ...requestOptions } = options
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(requestOptions.headers as Record<string, string>),
  }

  const isFormData = requestOptions.body instanceof FormData
  if (!isFormData && requestOptions.body !== undefined) {
    headers["Content-Type"] = "application/json"
  }

  const response = await fetch(url, {
    ...requestOptions,
    headers,
  })

  const json = await response.json().catch(() => null)

  if (!response.ok) {
    const error: ApiClientError = {
      message:
        (json as { message?: string } | null)?.message ??
        "Terjadi kesalahan",
      status: response.status,
      errors: (json as { errors?: Record<string, string[]> } | null)?.errors,
    }
    throw error
  }

  const warning = (json as { warning?: unknown } | null)?.warning
  if (typeof warning === "string" && warning) onWarning?.(warning)

  return (json as { data?: T })?.data as T
}
