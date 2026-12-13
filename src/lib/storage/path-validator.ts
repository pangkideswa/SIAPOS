export function isSafeStoragePath(path: string | undefined | null): boolean {
  if (!path) return false

  let decodedPath = path
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (
      decodedPath.startsWith("/") ||
      /^[a-z]:/i.test(decodedPath) ||
      decodedPath.includes("\\") ||
      decodedPath.includes("\0") ||
      decodedPath.split("/").some((segment) => segment === "." || segment === "..")
    ) {
      return false
    }

    try {
      const nextPath = decodeURIComponent(decodedPath)
      if (nextPath === decodedPath) return true
      decodedPath = nextPath
    } catch {
      return false
    }
  }

  return !decodedPath.includes("%")
}

export function assertValidMaterialPath(path: string, materialId?: number): boolean {
  if (!isSafeStoragePath(path)) return false
  if (materialId === undefined || !path.startsWith("materials/")) return true
  return path.split("/")[1] === String(materialId)
}

export function assertValidAvatarPath(path: string, type: 'teachers' | 'students', id?: number): boolean {
  if (!isSafeStoragePath(path) || !path.startsWith(`${type}/`)) return false
  if (id === undefined) return true

  const [, namespace, ...remainingPath] = path.split("/")
  return remainingPath.length === 0 || namespace === String(id)
}

export function assertValidUserAvatarPath(path: string, userId: number): boolean {
  if (!isSafeStoragePath(path)) return false
  const [root, owner, filename, ...rest] = path.split("/")
  return root === "users" && owner === String(userId) && !!filename && rest.length === 0
}

export function assertValidSettingsPath(path: string): boolean {
  return isSafeStoragePath(path)
}
