// Steam's library art (the wide hero, the tall box cover) isn't in the store
// details we sync, but it sits next to the header image on Steam's image
// servers. Older games keep it at a fixed path; newer ones keep each file in
// a content-hashed folder, which only the store's own header_image URL
// reveals. So there are two places to try, and some games have no such art.

const FIXED = "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps";

/**
 * Where a library art file may be, most likely first: the folder of the
 * game's header image (hashed or not), then the fixed path.
 */
export function steamArtCandidates(appid: number, headerImage: string | null, file: string): string[] {
  const urls: string[] = [];
  if (headerImage) {
    try {
      const u = new URL(headerImage);
      u.search = "";
      u.pathname = u.pathname.replace(/[^/]+$/, file);
      if (u.pathname.includes(`/apps/${appid}/`)) urls.push(u.toString());
    } catch {
      // Not a URL: skip it.
    }
  }
  const fixed = `${FIXED}/${appid}/${file}`;
  if (!urls.includes(fixed)) urls.push(fixed);
  return urls;
}
