// O*NET OnLine's page for one occupation (UC-7). Shared by the server's source list and the
// career cards, so both always link to the same address.
// Pure: no imports, so the server, the browser and `node --test` can all use it.

/** An O*NET-SOC code such as 29-1141.00 (lib/client/sse.ts also checks each card's code on arrival). */
export const ONET_CODE = /^\d{2}-\d{4}\.\d{2}$/;

/** Only a valid code makes a link: anything else returns null, so no other text can reach an address. */
export function onetUrl(code: string): string | null {
  return ONET_CODE.test(code) ? `https://www.onetonline.org/link/summary/${code}` : null;
}
