export interface ParsedCommand {
  command: string          // "git"
  subcommand: string       // "commit"
  args: string[]           // positional args (not flags)
  flags: Record<string, string | boolean>  // { "--amend": true, "-m": "hello world" }
}

/**
 * Tokenize an input string, respecting single and double quotes.
 */
function tokenize(input: string): string[] {
  const tokens: string[] = []
  let current = ''
  let inSingleQuote = false
  let inDoubleQuote = false

  for (let i = 0; i < input.length; i++) {
    const ch = input[i]

    if (ch === "'" && !inDoubleQuote) {
      inSingleQuote = !inSingleQuote
      continue
    }

    if (ch === '"' && !inSingleQuote) {
      inDoubleQuote = !inDoubleQuote
      continue
    }

    if (ch === ' ' && !inSingleQuote && !inDoubleQuote) {
      if (current.length > 0) {
        tokens.push(current)
        current = ''
      }
      continue
    }

    current += ch
  }

  if (current.length > 0) {
    tokens.push(current)
  }

  return tokens
}

/**
 * Flags that expect a value argument after them.
 */
const FLAGS_WITH_VALUE = new Set(['-m', '-b', '-c', '-u', '--message'])

/**
 * Parse a user input command string into a structured ParsedCommand.
 */
export function parseCommand(input: string): ParsedCommand {
  const trimmed = input.trim()
  const tokens = tokenize(trimmed)

  if (tokens.length === 0) {
    return { command: '', subcommand: '', args: [], flags: {} }
  }

  const command = tokens[0]
  const subcommand = tokens.length > 1 ? tokens[1] : ''
  const args: string[] = []
  const flags: Record<string, string | boolean> = {}

  // Parse remaining tokens (skip command and subcommand)
  let i = 2
  while (i < tokens.length) {
    const token = tokens[i]

    if (token.startsWith('--')) {
      // Long flag: could be --flag or --flag=value
      const eqIndex = token.indexOf('=')
      if (eqIndex !== -1) {
        const key = token.slice(0, eqIndex)
        const value = token.slice(eqIndex + 1)
        flags[key] = value
      } else if (FLAGS_WITH_VALUE.has(token) && i + 1 < tokens.length) {
        flags[token] = tokens[i + 1]
        i++
      } else {
        flags[token] = true
      }
    } else if (token.startsWith('-') && token.length > 1) {
      // Short flag: handles -m"msg" (no space) as well as -m "msg" (with space)
      const shortFlag = token.slice(0, 2)  // e.g. "-m"
      const inlineValue = token.slice(2)   // e.g. "1" from "-m1", or "" from "-m"
      if (FLAGS_WITH_VALUE.has(shortFlag) && inlineValue.length > 0) {
        // -mValue form: value is attached directly after the flag letter
        flags[shortFlag] = inlineValue
      } else if (FLAGS_WITH_VALUE.has(token) && i + 1 < tokens.length) {
        // -m "value" form: value is the next token
        flags[token] = tokens[i + 1]
        i++
      } else if (FLAGS_WITH_VALUE.has(shortFlag) && i + 1 < tokens.length) {
        // -m "value" form matched by shortFlag
        flags[shortFlag] = tokens[i + 1]
        i++
      } else {
        flags[token] = true
      }
    } else {
      args.push(token)
    }

    i++
  }

  return { command, subcommand, args, flags }
}
