import type { SimRepo } from './repo'

/**
 * Create a new file in the working directory.
 */
export function createFile(repo: SimRepo, name: string, content: string): void {
  repo.files.set(name, content)
}

/**
 * Edit an existing file in the working directory.
 * If the file doesn't exist, creates it.
 */
export function editFile(repo: SimRepo, name: string, content: string): void {
  repo.files.set(name, content)
}

/**
 * Delete a file from the working directory.
 */
export function deleteFile(repo: SimRepo, name: string): void {
  repo.files.delete(name)
}

/**
 * Read a file from the working directory.
 * Returns null if the file does not exist.
 */
export function readFile(repo: SimRepo, name: string): string | null {
  return repo.files.get(name) ?? null
}

/**
 * List all files in the working directory.
 */
export function listFiles(repo: SimRepo): string[] {
  return Array.from(repo.files.keys()).sort()
}
