/** New ids for records created in the browser. Kept outside components so render stays pure. */
export function newCampaignIdentity(): { id: string; seed: string } {
  const id = `c-${Date.now().toString(36)}`;
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  const seed = `${id}-${[...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
  return { id, seed };
}

export function newOptOutId(): string {
  return `oo-${Date.now().toString(36)}`;
}
