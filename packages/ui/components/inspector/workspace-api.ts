"use client"

import { getMiddlewareConnection, middlewareFetch } from "@/lib/middleware-client"

export type RemoteWorkspaceEntry = {
  name: string
  path: string
  type: "file" | "directory"
  size: number
  modifiedAt?: string
}

export type RemoteWorkspaceCapabilities = {
  canTree: boolean
  canStat: boolean
  canRead: boolean
  canWrite: boolean
  canDownloadFile: boolean
  canCreateDir: boolean
  canMoveEntry: boolean
  canDeleteEntry: boolean
}

/**
 * workspaceBasePath(null)  → real global workspace (/api/workspace)
 * workspaceBasePath(undefined) → legacy: falls back to localStorage activeProjectId
 * workspaceBasePath("project_x") → project-scoped workspace
 */
function workspaceBasePath(projectId?: string | null): string {
  // Explicit null means "global workspace" — no localStorage fallback
  if (projectId === null) return "/api/workspace"
  const id = projectId ?? (typeof window !== "undefined" ? localStorage.getItem("openclaw.activeProjectId") : null)
  return id ? `/api/projects/${id}/workspace` : "/api/workspace"
}

function requireMiddleware() {
  const connection = getMiddlewareConnection()
  if (!connection) throw new Error("Middleware connection is not configured")
  return connection
}

function pathQuery(path?: string) {
  const params = new URLSearchParams()
  if (path) params.set("path", path)
  const query = params.toString()
  return query ? `?${query}` : ""
}

export async function fetchRemoteWorkspaceTree(input: {
  sessionKey: string
  projectId?: string | null
  path?: string
  all?: boolean
}): Promise<{ entries: RemoteWorkspaceEntry[] }> {
  requireMiddleware()
  return middlewareFetch(`${workspaceBasePath(input.projectId)}/tree${pathQuery(input.path)}`)
}

export async function fetchRemoteWorkspaceCapabilities(projectIdOrSessionKey?: string | null): Promise<{ capabilities: RemoteWorkspaceCapabilities }> {
  requireMiddleware()
  // The old API accepted a session key. New middleware capabilities are workspace-scoped;
  // if a project id is available in localStorage, workspaceBasePath() will use it.
  const projectId = typeof projectIdOrSessionKey === "string" && projectIdOrSessionKey.startsWith("project_")
    ? projectIdOrSessionKey
    : undefined
  return middlewareFetch(`${workspaceBasePath(projectId)}/capabilities`)
}

export async function fetchRemoteWorkspaceStat(input: {
  sessionKey: string
  projectId?: string | null
  path: string
}): Promise<{ entry: RemoteWorkspaceEntry }> {
  requireMiddleware()
  return middlewareFetch(`${workspaceBasePath(input.projectId)}/stat${pathQuery(input.path)}`)
}

export async function fetchRemoteWorkspaceFile(input: {
  sessionKey: string
  projectId?: string | null
  path: string
}): Promise<{ path: string; content: string; encoding: string }> {
  requireMiddleware()
  return middlewareFetch(`${workspaceBasePath(input.projectId)}/file${pathQuery(input.path)}`)
}

export async function saveRemoteWorkspaceFile(input: {
  sessionKey: string
  projectId?: string | null
  path: string
  content: string
}): Promise<void> {
  requireMiddleware()
  await middlewareFetch(`${workspaceBasePath(input.projectId)}/file`, {
    method: "PUT",
    body: JSON.stringify({ path: input.path, content: input.content }),
  })
}

export async function deleteRemoteWorkspaceEntry(input: {
  sessionKey: string
  projectId?: string | null
  path: string
}): Promise<void> {
  requireMiddleware()
  await middlewareFetch(`${workspaceBasePath(input.projectId)}/file${pathQuery(input.path)}`, { method: "DELETE" })
}

export async function createRemoteWorkspaceDirectory(input: {
  sessionKey: string
  projectId?: string | null
  path: string
}): Promise<void> {
  requireMiddleware()
  await middlewareFetch(`${workspaceBasePath(input.projectId)}/mkdir`, {
    method: "POST",
    body: JSON.stringify({ path: input.path }),
  })
}

export async function moveRemoteWorkspaceEntry(input: {
  sessionKey: string
  projectId?: string | null
  fromPath: string
  toPath: string
}): Promise<void> {
  requireMiddleware()
  await middlewareFetch(`${workspaceBasePath(input.projectId)}/move`, {
    method: "POST",
    body: JSON.stringify({ fromPath: input.fromPath, toPath: input.toPath }),
  })
}

export function remoteWorkspaceDownloadUrl(_sessionKey?: string | null, path: string = "", projectId?: string | null): string {
  const connection = getMiddlewareConnection()
  const rawBase = connection?.url || (typeof window !== "undefined" && window.location?.origin ? window.location.origin : "http://127.0.0.1:8787")
  const baseUrl = rawBase.trim().replace(/\/+$/, "")
  const token = connection?.token?.trim() ?? ""
  const tokenQuery = token ? `&token=${encodeURIComponent(token)}` : ""
  return `${baseUrl}${workspaceBasePath(projectId)}/download${pathQuery(path)}${tokenQuery}`
}

export function remoteWorkspaceRawUrl(_sessionKey?: string | null, path: string = "", projectId?: string | null): string {
  const connection = getMiddlewareConnection()
  const rawBase = connection?.url || (typeof window !== "undefined" && window.location?.origin ? window.location.origin : "http://127.0.0.1:8787")
  const baseUrl = rawBase.trim().replace(/\/+$/, "")
  const token = connection?.token?.trim() ?? ""
  const tokenQuery = token ? `&token=${encodeURIComponent(token)}` : ""
  return `${baseUrl}${workspaceBasePath(projectId)}/raw${pathQuery(path)}${tokenQuery}`
}

const EXTENSION_MIME_TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  svg: "image/svg+xml",
  ico: "image/x-icon",
  bmp: "image/bmp",
  avif: "image/avif",
  heic: "image/heic",
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  mkv: "video/x-matroska",
  avi: "video/x-msvideo",
  m4v: "video/mp4",
  ogv: "video/ogg",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  ogg: "audio/ogg",
  m4a: "audio/mp4",
  aac: "audio/aac",
  flac: "audio/flac",
  wma: "audio/x-ms-wma",
  pdf: "application/pdf",
  json: "application/json",
  txt: "text/plain",
  html: "text/html",
  css: "text/css",
  js: "text/javascript",
}

export function getWorkspaceFileMimeType(fileName: string): string {
  const ext = fileName.split(".").pop()?.toLowerCase() || ""
  return EXTENSION_MIME_TYPES[ext] || "application/octet-stream"
}

export async function fetchRemoteWorkspaceBlob(input: {
  sessionKey?: string | null
  projectId?: string | null
  path: string
  mimeType?: string
}): Promise<{ url: string; cleanup: () => void }> {
  const connection = getMiddlewareConnection()
  const rawBase = connection?.url || (typeof window !== "undefined" && window.location?.origin ? window.location.origin : "http://127.0.0.1:8787")
  const baseUrl = rawBase.trim().replace(/\/+$/, "")
  const token = connection?.token?.trim() ?? ""
  const headers: Record<string, string> = {}
  if (token) headers["Authorization"] = `Bearer ${token}`

  const basePath = workspaceBasePath(input.projectId)
  const tokenQuery = token ? `&token=${encodeURIComponent(token)}` : ""
  const query = pathQuery(input.path)

  // Try /raw endpoint first, fallback to /download if not found
  const rawUrl = `${baseUrl}${basePath}/raw${query}${tokenQuery}`
  const downloadUrl = `${baseUrl}${basePath}/download${query}${tokenQuery}`

  let response = await fetch(rawUrl, { headers }).catch(() => null)
  if (!response || !response.ok) {
    response = await fetch(downloadUrl, { headers })
  }

  if (!response.ok) {
    throw new Error(`Failed to load media file (${response.status})`)
  }

  const rawBlob = await response.blob()
  const mime = input.mimeType || getWorkspaceFileMimeType(input.path) || rawBlob.type || "application/octet-stream"
  const typedBlob = new Blob([rawBlob], { type: mime })
  const objectUrl = URL.createObjectURL(typedBlob)

  return {
    url: objectUrl,
    cleanup: () => URL.revokeObjectURL(objectUrl),
  }
}
