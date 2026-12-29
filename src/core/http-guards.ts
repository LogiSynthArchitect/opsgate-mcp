export const MAX_BODY_BYTES = 65_536;

export type ReadBodyResult =
  | { ok: true; text: string; bytes: number }
  | { ok: false; status: 413; error: string };

/**
 * Reads a request body via ReadableStream with a hard byte counter so spoofed
 * or omitted Content-Length headers cannot bypass the 64 KB cap.
 * @internal
 */
export async function readBodyWithByteCap(
  request: Request,
  maxBytes: number = MAX_BODY_BYTES,
): Promise<ReadBodyResult> {
  if (!request.body) {
    return { ok: true, text: "", bytes: 0 };
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      if (!value) {
        continue;
      }
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return {
          ok: false,
          status: 413,
          error: `Request body exceeds maximum allowed size of ${maxBytes} bytes.`,
        };
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const combined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return {
    ok: true,
    text: new TextDecoder().decode(combined),
    bytes: total,
  };
}

/**
 * Masks IPv6 addresses to their /64 prefix so callers rotating interface IDs
 * cannot trivially defeat coarse per-PoP rate limiting.
 * @internal
 */
export function maskClientIpKey(rawIp: string | null): string {
  const ip = (rawIp ?? "").trim();
  if (!ip) {
    return "no-cf-ip";
  }
  const low = ip.toLowerCase();
  if (low.startsWith("::ffff:")) {
    const mapped = low.slice(7);
    if (!mapped.includes(":")) {
      return mapped || "no-cf-ip";
    }
  }
  if (!ip.includes(":")) {
    return ip;
  }

  // Expand compressed IPv6 "::" safely into 8 hextets and take the first 4 (/64).
  const [headPart = "", tailPart = ""] = ip.split("::");
  const head = headPart ? headPart.split(":").filter(Boolean) : [];
  const tail = ip.includes("::") && tailPart ? tailPart.split(":").filter(Boolean) : [];
  const missing = Math.max(0, 8 - head.length - tail.length);
  const full = [...head, ...Array<string>(missing).fill("0"), ...tail].slice(0, 8);
  const prefix = full.slice(0, 4).map((h) => h.toLowerCase().padStart(4, "0"));
  return `${prefix.join(":")}::/64`;
}
