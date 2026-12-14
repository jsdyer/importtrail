# Import Trail

<!-- coolcode:guide -->
Try Telescopes, Hard drives or Langley. Compare an importer’s cash deposit with written security and see why a single busy month can change both. Open a product and choose a bar to see the importers listed for that origin. Choose Compare importer lists across years to see entries in both years or just one. Each result links to its source row. Bars count entries, so they cannot show which country supplied the greatest dollar value. New product codes enter automatically when the monthly check finds published importer listings.
<!-- /coolcode:guide -->

[Open Import Trail](https://coolcode.ca/importtrail/) · [Browse reports](https://coolcode.ca/importtrail/records/) · [Green coffee beans](https://coolcode.ca/importtrail/records/hs-090111/)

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

Search accepts product names, everyday synonyms, six-digit HS codes (including 8471.70), company names, business locations and origin labels. Product wording can match across saved editions. Company, location and origin matches use the newest available year per code. A company match links to the lists containing that exact entry. Search terms must match within a single product description group, origin label or business listing. Terms across separate records cannot establish a trading relationship. Open a report to inspect earlier years. The full sector directory, reports, expandable origin lists, tables and year links work without JavaScript.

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

The scheduled workflow saves validated data and explicitly dispatches the Pages workflow. Pages builds offline from the repository, runs unit and browser checks, and deploys successful main-branch builds. A failed build leaves the previous deployment available. The independent CoolCode watchdog can inspect [source status](https://coolcode.ca/importtrail/data/status.json). Its `checked_at` is the UTC time of the last successful source collection, `latest_year` is the newest observed trade year and `product_count` counts published product profiles. The separate weekly schedule guard covers `refresh.yml`.

## Expand or customize

1. Ordinary new product codes need no edit. The collector reads all three workbooks for each of the latest two years, groups listings by code and saves losslessly compressed JSON by year and two-digit chapter in data/chapters/. Inspect one with `xz -dc data/chapters/2024/90.json.xz | python -m json.tool`. Retained years outside the refresh window stay intact. The build derives static pages, per-product JSON downloads, counts, origin charts, search indexes and the child sitemap from those snapshots.
2. Comparisons appear automatically for codes with at least two retained years. The comparison menu uses the published origins for the selected editions. Optionally add a short product label and sector pair in config/products.json. Use six digits as a string to preserve leading zeroes. Other codes use official descriptions and sector defaults from collectors/catalogue.py. Edit config/browse.json to choose homepage cards or add search synonyms. To change the linked findings, edit highlights() in scripts/pages.py. It recalculates the counts and shares from the newest trade year and skips missing groups. Review the wording when changing the examples. Rebuild offline after label changes. A label alone cannot create an importer record.
3. To add cumulative national values, confirm that the current ISED HTML report contains a concentration table, then add the code to config/concentration.json. These four initial reports are a separate selection because the workbooks do not supply the value bands. Run a source refresh and review the edition and totals. If an expected report goes missing, review the configuration before publishing.
4. Run the commands below, inspect the site and commit changed source, configuration and verified snapshots to main. Alternatively dispatch the refresh workflow for new source data. Check data/status.json, records/ and sitemap.xml on the deployed site.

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

The build and unit tests require Python 3.11+ and Node for the search tests. Only source collection needs openpyxl and lxml. The browser loads the product index first. Text searches also load the shared name and origin index on demand, using its compressed copy where available. Search queries are filtered locally and reflected in the browser address for sharing. Opening or reloading a shared filtered URL transmits that URL to the hosting service. The application does not store searches or request an account.
