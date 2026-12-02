/** Parses JSON that may contain comments and trailing commas, as VS Code allows. */
export function parseJsonc(source: string): unknown {
  return JSON.parse(stripTrailingCommas(stripComments(source)))
}

function stripComments(source: string): string {
  let output = ""
  for (let i = 0; i < source.length; i++) {
    const char = source.charAt(i)
    const next = source.charAt(i + 1)
    if (char === '"') {
      const end = stringEnd(source, i)
      output += source.slice(i, end)
      i = end - 1
    } else if (char === "/" && next === "/") {
      while (i < source.length && source[i] !== "\n") i++
      output += "\n"
    } else if (char === "/" && next === "*") {
      const end = source.indexOf("*/", i + 2)
      i = end === -1 ? source.length : end + 1
    } else {
      output += char
    }
  }
  return output
}

function stripTrailingCommas(source: string): string {
  let output = ""
  for (let i = 0; i < source.length; i++) {
    const char = source.charAt(i)
    if (char === '"') {
      const end = stringEnd(source, i)
      output += source.slice(i, end)
      i = end - 1
    } else if (char === "," && /^\s*[}\]]/.test(source.slice(i + 1))) {
      continue
    } else {
      output += char
    }
  }
  return output
}

/** Index just past the string literal that starts at `start`. */
function stringEnd(source: string, start: number): number {
  for (let i = start + 1; i < source.length; i++) {
    if (source[i] === "\\") i++
    else if (source[i] === '"') return i + 1
  }
  return source.length
}
