export type {
  CommitInfo,
  RefsInfo,
  HeadInfo,
  WorkdirStatus,
  ReflogEntry,
  RepoState,
  CommandResult,
  FileContent,
} from './types'

export { SimRepo } from './repo'
export type { CommitData, StashEntry } from './repo'

export { parseCommand } from './parser'
export type { ParsedCommand } from './parser'

export { dispatchCommand } from './commands'

export {
  createFile,
  editFile,
  deleteFile,
  readFile,
  listFiles,
} from './fileOps'

import { SimRepo } from './repo'
import { parseCommand } from './parser'
import { dispatchCommand } from './commands'
import type { CommandResult } from './types'

/**
 * Main entry point: parse a command string and execute it against a SimRepo.
 */
export function executeCommand(repo: SimRepo, input: string): CommandResult {
  const parsed = parseCommand(input)

  if (!parsed.command) {
    return { stdout: '', stderr: '', returncode: 0 }
  }

  if (parsed.command !== 'git') {
    return {
      stdout: '',
      stderr: `Command not found: ${parsed.command}. Only git commands are supported.`,
      returncode: 127,
    }
  }

  if (!parsed.subcommand) {
    return {
      stdout: 'usage: git [--version] [--help] <command> [<args>]',
      stderr: '',
      returncode: 1,
    }
  }

  return dispatchCommand(repo, parsed)
}
