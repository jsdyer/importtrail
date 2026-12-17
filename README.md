# Import Trail

<!-- coolcode:guide -->
Open Origin shares and try green coffee from Brazil. Compare its share of Canadian import spending with Colombia’s, change the starting year or download the figures. The separate ISED lists identify major importers. Their length tells you how many entries ISED published. Individual company values are confidential.
<!-- /coolcode:guide -->

[Open Import Trail](https://coolcode.ca/importtrail/) · [Browse reports](https://coolcode.ca/importtrail/records/) · [Green coffee beans](https://coolcode.ca/importtrail/records/hs-090111/)

## Where do Canada’s imports come from?

[Compare green coffee from Brazil](https://coolcode.ca/importtrail/origin-share/?code=090111&origin=Brazil&year=2025&from=2022). In 2025, Brazil supplied $527,551,822 of the $2,353,886,830 worth of unroasted, non-decaffeinated coffee Canada imported. Its 22.41% share was up 3.54 percentage points from 2022. The leading alternative, Colombia, supplied $745,056,022. These percentages describe spending, which can shift with prices and product mix. They cannot establish shipment counts, volumes, availability of substitutes or individual companies’ purchases.

The origin view covers merchandise within the directory’s scope, including products without company lists. Choose any available HS6 code, trade year, starting year and origin. A code-only link opens the largest origin in the latest year available for that product. Unavailable codes show no result. Export every origin for the product with annual totals, changes and source links. When opening the CSV in a spreadsheet, import HS6 as text to keep leading zeroes. Duty Check receives the code, origin, HS edition and trade year for reference. Confirm the complete Canadian tariff item and treatment there.

Statistics Canada’s [customs imports](https://www150.statcan.gc.ca/n1/pub/71-607-x/2021004/concepts-eng.htm) come from [2017–22](https://open.canada.ca/data/en/dataset/b1126a07-fd85-4d56-8395-143aba1747a4) and [2023 onward](https://open.canada.ca/data/en/dataset/2909a648-5753-4924-878a-b069392d9cde). Adapted under the [Open Government Licence – Canada](https://open.canada.ca/en/open-government-licence-canada). The numerator sums the value in nominal Canadian dollars by origin and HS6 over all provinces, states and months. The denominator includes every origin for that product and year, including re-imports and unspecified origin. A missing amount leaves a blank. Comparisons require identical product descriptions and a reported figure for both years. Differences use unrounded shares.

Keep ISED figures separate. In these captures ISED reports $1,570,246,910 for HS 090111 in 2024 and Statistics Canada reports $1,421,724,365. Published coverage and revision dates can differ. Each calculation uses only its own source. A link to an older company list displays its own year.

The monthly refresh checks every configured archive and records its SHA-256. Changed editions must have twelve ordered months, known origins, valid Canadian provinces or territories, unambiguous active definitions and unique observation keys. Annual product and origin amounts in ODPFN015 must equal independently aggregated ten-digit amounts in ODPFN014. Monthly chapter totals must also agree with ODPFN022. Lost product codes or more than 2% fewer origin pairs stop a refresh for review. Reviews must account for legitimate revisions before updating receipts. Offline builds check each stored edition, counts and annual sums. Before publication, the build rereads the staged index and every product file. The receipt field `index_sha256` is the lowercase hexadecimal SHA-256 of the exact bytes of `data/origin-index.json`, including the trailing newline. The index’s `files` map records the corresponding hash of each four-digit heading file. The browser verifies the selected file against the published index and checks the denominator again. See the [origin receipt](https://coolcode.ca/importtrail/data/origin-status.json) for check dates and source hashes.

## Customs security

[Try the CARM calculator](https://coolcode.ca/importtrail/customs-security/). The balances are fictional and stay in the tab. An optional example query accepts steady, rush, small or large. Product values cannot identify a firm’s customs account. The cargo ship favicon also marks the header.

Each monthly refresh runs `python scripts/check_security.py` against the CBSA memorandum. A changed or unavailable PDF raises a warning. Check the memorandum landing page for superseding rules too. After reviewing, update the digest, date, examples and sources in web/customs-security, the tests and any related quiz figures. Build and publish as below.

## Compare two trade years

[See green coffee from Brazil](https://coolcode.ca/importtrail/records/hs-090111/?from=2023&to=2024&origin=Brazil#compare). In the saved 2023 and 2024 workbooks, five of eight earlier entries also appear in the ten later entries. Open either year beside a name to check the source row. Choose a year-only group to inspect differences. Search within a group locally, share the comparison without that private search or export all groups to CSV.

The comparison reads the product JSON on demand. It pairs each occurrence of the exact name, municipality and province or region once within the same published list. A unique similar spelling with the same full location can appear as a review link. It stays separate in the counts. A missing list prevents comparison. Presence on one list alone cannot establish when importing began or ended. Check differences in official wording and gaps in the descriptions before comparing the scope of an HS code.

## Importer highlights

[Explore the latest lists](https://coolcode.ca/importtrail/#highlights). ISED selects major importers separately for each product and each product and origin. One origin list can therefore have more entries than the national list. Only the concentration tables report combined dollar shares. No individual importer values appear. A dated evidence link can include `?year=2024` before the fragment. When a newer edition arrives, the browser follows the matching trade-year link. With scripts disabled, select the stated year manually.

## Using the directory

The [telescope and optical instrument report](https://coolcode.ca/importtrail/records/hs-900580/#origin-chart) has nine published origin lists in 2024. China has 26 importer entries, Japan 20 and the United States 15. The classification also includes monoculars and other instruments. A listed firm may handle only one kind of product in the category.

The 2023–24 snapshot covers 4,659 six-digit customs classifications and 9,284 product/year reports. The monthly collector discovers codes directly in ISED’s workbooks. A code needs at least one published national or origin entry in a retained edition to get a page. Other years for that code may have empty lists. The general merchandise directory excludes explosives, arms, military goods and certain specialist classes. See collectors/catalogue.py for the scope rules. The old 24-product selection supplied the initial display names. Its membership no longer gates publication.

Search accepts product names, everyday synonyms, six-digit HS codes (including 8471.70), company names, business locations and origin labels. Select a trade year and choose Goods from to restrict results to one published origin list. For example, try [Brazilian green coffee in 2023](https://coolcode.ca/importtrail/?q=090111&origin=Brazil&year=2023). Company and location searches use that edition and, with an origin selected, require an entry on that exact product and origin list. An exact name and location link opens the lists containing it. Search terms must match within a single product description group, origin label or business listing. An origin is where the goods came from. The company address may be elsewhere. The dated link keeps the selected year when you share a search or report. The full sector directory, reports, expandable origin lists, tables and year links work without JavaScript.

Each product links to Duty Check with its six-digit code, including leading zeroes. Pick the exact tariff item and applicable conditions there. Selected reports also link to Export Neighbours for the same code and calendar year, using a named example province. The export totals cannot identify a listed importer’s activity.

For green coffee beans (HS 090111), ISED’s 2024 cumulative concentration table reports 13 major importers accounting for CAD 1,246,106,976, or 79.36% of CAD 1,570,246,910. In the national list, Swiss Water is listed in Burnaby, British Columbia. The 2023 national workbook lists 11 entries. The report links to Maple Label for a different question about the origin claims on coffee packaging.

## Sources and interpretation

Innovation, Science and Economic Development Canada (ISED) produces the annual Canadian Importers Database. The initial editions are [2024](https://open.canada.ca/data/en/dataset/e5eae1d4-687c-4db2-9273-a8d2d711144c) and [2023](https://open.canada.ca/data/en/dataset/873cfcb0-1c9b-4a48-a366-076697069bb9). Contains information licensed under the [Open Government Licence – Canada](https://open.canada.ca/en/open-government-licence-canada). See [ISED’s methodology](https://ised-isde.canada.ca/site/ised/en/canadian-importers-database/frequently-asked-questions).

- The national table comes from the *Major Importers by HS6* workbook. Country lists come from the separate *Major Importers by HS6, country* workbook, which explicitly records both product and country for each entry.
- Import Trail deduplicates exact company, city and province/state tuples within each list. ISED can list brokers and non-resident importers. A business address identifies the importer’s location. The country field identifies the recorded origin of the goods. The same firm can appear under several origins.
- ISED identifies major importers collectively accounting for up to 80% of imports, subject to confidentiality rules. Where the national workbook contains no entries, the report says so. A zero entry count gives no estimate of import value.
- Concentration comes from the national HTML product report for the matching trade year. Canadian dollars and shares refer to cumulative groups. The source provides no individual firm amounts, ranks for the alphabetically listed firms, or retail-brand supply relationships.
- The description workbook supplies classification text. For some 2023 codes, the publisher supplies importer rows but omits the classification from its description workbook. Import Trail keeps those rows and labels any borrowed description with its source year. Check the edition files for changes in classification. Everyday names and search synonyms are navigation aids. They can describe only some goods in a class.
- Each report links to its edition and component files. The [source receipt](https://coolcode.ca/importtrail/data/editions.json) lists publisher URLs and SHA-256 hashes for each retained edition’s workbooks. Each report offers a compact JSON download. Its `firms` array holds name, city and province/state. Integer entries in `national` and `origins` index that same year’s array starting at zero. Each concentration row holds the cumulative importer count, CAD value, and percentage, with a null count marking all importers.

## Refresh and publication

The source collection runs on the seventh of each month at **10:47 UTC**, or on demand from **Actions → Check Canadian importer editions → Run workflow**. GitHub can delay the scheduled start. The collector finds the two newest dated ISED editions, verifies the licence and data columns, downloads both sets of workbooks and checks the configured concentration reports against the current trade year. It preserves older editions previously captured. An incompatible workbook or changed report year fails the check before replacing verified snapshots. The source check date and trade year appear separately on the site.

The six workbook hashes for the saved 2023 and 2024 editions were checked against the originals. Across the four importer workbooks, 1,570,940 data rows reconcile to 2,873 outside the directory’s scope, 95 repeated name and location combinations within their lists, and 1,567,972 retained list entries. Each company can appear in several lists. The separate description workbooks are counted independently. In data/editions.json, each year’s reconciliation records the row counts and a digest of the decoded product descriptions, firm identities and list assignments. Concentration reports come from separate pages and are excluded from this digest. Both collection and offline builds check the chapters against the receipts.

A missing product, lost official description, shorter list or changed identity in a previously captured year stops the refresh for review. Check the workbook hashes and affected entries against ISED before accepting a publisher correction. Rebuild that edition and its receipt together after review. Never hand-edit totals to silence an error.

The scheduled workflow saves validated data and explicitly dispatches the Pages workflow. Pages builds offline from the repository, runs unit and browser checks, and deploys successful main-branch builds. A failed build leaves the previous deployment available. The independent CoolCode watchdog can inspect [source status](https://coolcode.ca/importtrail/data/status.json). Its `checked_at` is the UTC time of the last successful source collection, `latest_year` is the newest observed trade year and `product_count` counts published product profiles. Its `products_by_year` values count profiles by trade year. Their sum is the number of dated reports. The separate weekly schedule guard covers `refresh.yml`.

## Expand or customize

1. Ordinary new product codes need no edit. The collector reads all three workbooks for each of the latest two years, groups listings by code and saves losslessly compressed JSON by year and two-digit chapter in data/chapters/. Inspect one with `xz -dc data/chapters/2024/90.json.xz | python -m json.tool`. Retained years outside the refresh window stay intact. The build derives static pages, per-product JSON downloads, counts, origin charts, search indexes and the child sitemap from those snapshots.
2. Comparisons appear automatically for codes with at least two retained years. The comparison menu uses the published origins for the selected editions. Optionally add a short product label and sector pair in config/products.json. Use six digits as a string to preserve leading zeroes. Other codes use official descriptions and sector defaults from collectors/catalogue.py. Edit config/browse.json to choose homepage cards or add search synonyms. For Export Neighbours, configure `exports` in that file by year and code, with the destination product key, province code and province name. Verify December year-to-date coverage in Export Neighbours before adding a link. To change the linked findings, edit highlights() in scripts/pages.py. It recalculates the counts and shares from the newest trade year and skips missing groups. Review the wording when changing the examples. Rebuild offline after label changes. A label alone cannot create an importer record.
3. To add cumulative national values, confirm that the current ISED HTML report contains a concentration table, then add the code to config/concentration.json. These four initial reports are a separate selection because the workbooks do not supply the value bands. Run a source refresh and review the edition and totals. If an expected report goes missing, review the configuration before publishing.
4. To add an origin example, append e.g. `["090111","CO","Green coffee · Colombia"]` to `examples` in config/origins.json. The first entry controls the default and homepage example. Add a calendar year to `years` only after the complete December edition is published. Keep all prior years. The collector currently accepts 2022–26 to stay within HS 2022. Review the classification before extending that range. Run `python collectors/origins.py` for a standalone refresh or supply a local directory with `--download-dir` containing one original ZIP named `<year>.zip` for each year. The normal monthly run includes both sources. The workbook-only offline replay of collectors/refresh.py skips the separate ZIP download.
5. Run the commands below, inspect the site and commit changed source, configuration and verified snapshots to main. Alternatively dispatch the refresh workflow for new source data. After `git push origin main`, check data/status.json, data/origin-status.json, origin-share/, records/ and sitemap.xml on the deployed site.

```sh
python -m pip install -r collectors/requirements.txt
python collectors/refresh.py
node --test tests/*.test.mjs
python -m unittest discover -s tests -v
python scripts/build.py
python -m pip install -r tests/browser-requirements.txt
python -m playwright install chromium
python tests/browser_smoke.py
python -m http.server 8000 --directory dist
```

The build and unit tests require Python 3.11+ and Node for the search tests. Only source collection needs openpyxl and lxml. The browser loads the selected year’s product and origin counts first. Text searches also load that year’s name and origin index on demand, using its compressed copy where available. Search queries are filtered locally and reflected in the browser address for sharing. Opening or reloading a shared filtered URL transmits that URL to the hosting service. The application does not store searches or request an account.
