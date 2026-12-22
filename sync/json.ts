/**
 * Where a JSON file is broken. JavaScript's own message quotes the file, and config/guild.json holds player
 * names while the logs are public: we only tell the line.
 */
export function brokenLine(text: string): number | null {
  const lines = text.replace(/\s+$/, "").split("\n");
  const problem = (s: string): "none" | "cut" | "broken" => {
    try {
      JSON.parse(s);
      return "none";
    } catch (err) {
      const { message } = err as Error;
      if (/end of JSON input/.test(message)) return "cut";
      if (/Unterminated string/.test(message)) return "broken"; // a string can't go on to the next line
      const at = message.match(/position (\d+)/);
      return at && Number(at[1]) >= s.trimEnd().length ? "cut" : "broken";
    }
  };
  if (problem(text) === "none") return null;
  for (let n = 1; n <= lines.length; n++) if (problem(lines.slice(0, n).join("\n")) === "broken") return n;
  return lines.length;
}
