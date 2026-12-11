// Cache-busting version for a local asset: a short hash of its exact
// contents. Same contents -> same URL (cache keeps working); any change
// -> a new URL, so a browser or CDN holding the old CSS/JS can never pair
// it with new HTML. 40 bits is plenty for a handful of site assets.
import { createHash } from 'node:crypto';

export const contentVersion = (data) =>
  createHash('sha256').update(data).digest('hex').slice(0, 10);
