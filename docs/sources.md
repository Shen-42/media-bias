# Source check

This document records which outlets could be collected, and why the others were left out.

Checked 2026-11-18 and 2026-11-19 with the user agent in `config/config.toml`, from one network. Decisions are in [`decisions.md`](decisions.md) (D-19 to D-23).

| Outlet | robots.txt | Terms | Discovery | Status |
|---|---|---|---|---|
| CityNews Toronto (`toronto.citynews.ca`) | Allows articles; `Crawl-delay: 10` | Rogers Media: personal, non-commercial use; no redistribution; no scraping clause found | WordPress post sitemaps (`sitemap-pt-post-pN.xml`) | Included, 10 s delay |
| CTV News Toronto (`www.ctvnews.ca/toronto/`) | Allows articles | Bell Media: personal, non-commercial use; no scraping clause found | Daily Arc sitemaps; dates before about 2025 return empty | Included, shorter window |
| Global News (`globalnews.ca`) | Allows articles | Corus: non-commercial use of individual pages; no scraping clause found | Numbered sitemaps with `lastmod`; national, so Toronto relevance is checked in the text | Included |
| CBC Toronto (`www.cbc.ca`) | Timed out | Not checked | Not checked | Retry during collection; excluded if unreachable |
| Toronto Sun (`torontosun.com`) | Allows articles | Postmedia: "Web Scraping shall not be permitted under any circumstance without the prior consent of Postmedia." | n/a | **Excluded** (terms) |
| blogTO (`www.blogto.com`) | 403 | n/a | n/a | **Excluded** (blocks scripted access) |
| Toronto Today (`www.torontotoday.ca`) | 403, Cloudflare challenge | n/a | n/a | **Excluded** (blocks scripted access) |
| Toronto Police (`tps.ca`) | 403, Cloudflare challenge | n/a | Wayback Machine CDX, sequential release IDs | Wayback copies only; ~42% of 2023–2026 IDs archived |

Fetch rules: at least 2 s between requests to the same domain, or the site's crawl-delay if longer; robots.txt checked before every fetch; raw HTML kept in `data/raw/`, never committed.

Rechecked 2026-12-20 for the 2019 to 2022 history corpus (D-140, D-141):

- CityNews: the index lists 80 post sitemaps, the oldest from 2006. URLs carry their date.
- Global: `sitemap-index-2.xml` returned 404. The numbered pages `sitemap-<n>.xml` still answered: 21 pages between 600 and 910 each returned 1,000 URLs in article-ID order. Page 660 held articles from late December 2018 and page 900 began on 2023-01-05. The page numbers differ from the ones the main crawl recorded, so the site renumbered them. robots.txt does not disallow these pages.
- CTV: not rechecked. Its sitemaps returned nothing before about 2025.

## Comparison corpora (D-99 to D-101)

Collected into separate databases (`data/compare.sqlite`, `data/cities.sqlite`) under the same fetch rules.

| Outlet | robots.txt | Terms | Discovery | Status |
|---|---|---|---|---|
| Spacing Toronto (`spacing.ca/toronto`) | Allows articles | Copying for personal use only; no scraping clause found | WordPress post sitemaps | Included (urbanist) |
| The Local (`thelocal.to`) | Allows articles | No terms page found | WordPress post sitemap | Included (urbanist) |
| Canadian Cycling Magazine (`cyclingmagazine.ca`) | Allows articles | No terms page found | WordPress post sitemaps, slug filter | Included (urbanist) |
| CityNews Vancouver, Montreal | Allows articles; `Crawl-delay: 10` | Rogers Media, as for Toronto | Post sitemaps | Included, 10 s delay |
| CTV News Vancouver, Montreal | Allows articles | Bell Media, as for Toronto | Daily Arc sitemaps; 16 failed after retry | Included |
| Global News BC, Montreal | Allows articles | Corus, as for Toronto | Regional sections of the main crawl | Included |
| Radio-Canada (`ici.radio-canada.ca`) | Allows articles | No scraping or automated-access clause found | Wayback CDX index of article URLs; pages fetched live | Included (French, Montreal) |
| La Presse (`lapresse.ca`) | n/a | n/a | n/a | **Excluded** (405, blocks scripted access) |
| TVA Nouvelles, Journal de Montréal (Québecor) | n/a | Could not be confirmed | n/a | **Excluded** (terms) |
| Le Devoir, Métro | n/a | n/a | No historical sitemaps | **Excluded** (no discovery route) |
