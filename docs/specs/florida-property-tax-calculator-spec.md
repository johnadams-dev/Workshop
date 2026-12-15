# Florida property tax & homestead calculator — build spec

Dec 14, 2026 · @John Adams

## Purpose and audiences

Florida property tax is as much about the owner as the property. Exemptions change the bill dramatically, and they depend only on who owns and lives in the home (residency, a prior Florida homestead, age, income, military service, disability, marital status), never on the house itself. This tool explains the whole system, including where it trips people up, then helps each owner find what they may qualify for, see what each exemption is worth, keep a running total, and get the exact form to file with the county property appraiser.

| Audience | What they need | Where they use it |
| --- | --- | --- |
| Buyers and homeowners | "What will I actually pay on this house?" | adamscameron.com, the public app |
| Adams, Cameron & Co. agents | A fast, defensible estimate to share with a client | Workshop tool, Workshop app |
| Partner brokerages | A white-label version for their own sites, in exchange for referrals | Future phase: embeddable widget with their branding |

One service runs behind every front end, so the numbers always match. The data layer loads all 67 counties; the launch covers Volusia and Flagler, and other counties follow once tested.

**What it does:**

1. **Explains the system:** just value vs. assessed vs. taxable value, Save Our Homes, portability, Amendment 3, school vs. non-school levies, and why the seller's tax bill does not carry over.
2. **Finds your exemptions:** a plain-language questionnaire about each owner, with a running total of every exemption and its dollar effect as answers come in.
3. **Estimates the impact:** your likely taxes on the home you are interested in, with every step shown.
4. **Gives you the forms:** the exact property appraiser forms and supporting documents for each exemption you may qualify for, and the March 1 filing deadline.

**What it is not:** the estimate required on listings from February 1, 2027 (s. 689.261, F.S.). That estimate must use the list price and is handled on adamscameron.com by the website vendor's link to the property appraiser's estimator. This tool sits beside it as an education and exemption tool. The partner brokerage version remains an unscheduled future phase.

## Data sources

The Florida Department of Revenue's statewide tax roll files are the source of truth; everything else is a convenience layer.

| Source | What it gives the calculator | Refresh | Notes |
| --- | --- | --- | --- |
| [DOR assessment rolls](https://floridarevenue.com/property/Pages/DataPortal_RequestAssessmentRollGISData.aspx): NAL (real property) | Just value, assessed value (school and non-school), taxable value, exemption codes, owner, parcel ID, use code | Preliminary July 1, final after certification (October onward) | Load about 30 of the 100+ columns. Field layout in the yearly [NAL/SDF/NAP user's guide](https://floridarevenue.com/property/dataportal/Documents/PTO%20Data%20Portal/User%20Guides/2026%20Users%20guide%20and%20quick%20reference/2026_NAL_SDF_NAP_Users_Guide.pdf). |
| DOR assessment rolls: SDF (sales) | Sale date, price, qualified/unqualified flag by parcel | Same as NAL | Drives the just value trend model. |
| DOR GIS parcel shapefiles | Parcel shapes for "neighboring homes" lookups | Yearly, published after April 1 | Optional in release 1. |
| [DOR tax estimator data](https://floridarevenue.com/property/Pages/TaxEstimator.aspx) | Millage by taxing authority, countywide average millage, county appraiser estimator links | Yearly from December 15 | Millage for the tax estimate; also what the February 2027 listing estimates use. |
| [DOR NAL exemption codes](https://floridarevenue.com/property/Documents/2026NALexempt.pdf) | Code, statute, amount and which taxes each exemption reduces | Yearly | Seeds the exemption rules table. |
| Flex MLS | Listing price, remarks (renovation keywords), MLS photos, prior sales | Live | Flags homes likely to be reassessed upward. |
| County property appraiser sites | Current-year working values, building permits | On demand | Spot checks and test data; not a bulk source. |
| Commercial API (RentCast or similar) | Address search and AVM as a backup | On demand | Not used for just value or Save Our Homes figures. |

**Storage estimate:** about 8 GB for two years of statewide NAL and SDF data, about 15–20 GB with GIS. Loading Volusia first gives the real per-parcel size to scale from.

**Database:** a new Postgres database (`fl_tax`), separate from the MLS and Pathfinder databases, keyed by county number + parcel ID + roll year.

## Step 1: Starting value

The starting value is the parcel's most recent just value, moved by its area's year-over-year trend, not the list or sale price. A sale does not reset just value to the contract price; physical changes to the house do.

**Evidence (20 Volusia single-family sales closed in 2025):**

| Starting point | Median error vs. 2026 just value | Within 5% |
| --- | --- | --- |
| Original list price | 27% too high | 1 of 20 |
| Sale price | 18% too high | 0 of 20 |
| 2025 just value | 3% | 13 of 20 |

The two misses on the prior-year value were renovated homes: 1110 Lewis Dr (+83%) and 1016 8th St (+13%).

**Rules:**

1. Look up the parcel's latest certified just value (NAL). Use the preliminary or working roll when it is newer, labeled as such.
2. Apply the trend factor for the parcel's area: the median change in just value from the prior roll to the latest roll for parcels of the same county, use code and neighborhood (or ZIP, then county, when the group has fewer than 30 parcels).
3. Flag a likely upward reassessment and show a range instead of one number when any of these is true:
   - the sale price is more than 1.35 × the prior just value
   - MLS remarks mention renovation, remodel, addition, new roof, pool or similar
   - the home was built or permitted after the last roll date
4. Let the user override the starting value, with the default and its source shown beside it.

**Model to build from the statewide files:** for every qualified sale in the SDF, compare the sale price and the prior just value with the next year's just value. That yields, by area and price band, the typical ratio of just value to sale price and the typical year-over-year change. Recompute every year.

**Explanation shown to users:** "The property appraiser values homes from neighborhood sales as of January 1, after deducting typical costs of sale. In our sample, homes were valued at about 85% of what buyers paid."

## Step 2: Eligibility questions

The questionnaire asks the two questions that move the most dollars first, then narrows to the smaller exemptions. Every answer can be "Not sure", which keeps the exemption out of the estimate and shows what it would be worth.

**Gate 0 — Will this be your permanent home?** No → non-homestead path: no homestead exemption, no Save Our Homes, the 5% non-homestead cap from 2027. Skip to the millage step.

**Gate 1 — Were you a permanent Florida resident on December 31, 2026?**

- Yes → full Amendment 3 homestead exemption (non-school $150,000 in 2027, $250,000 in 2028, then inflation-indexed).
- No → new-resident phase-in: the reduced exemption on the first $50,000 of assessed value until the fifth year of homestead exemption. Ask: "What year did you (or will you) first receive a Florida homestead exemption?" The estimate then shows the year the full exemption begins.
- This applies even to buyers who live out of state today: a former Florida resident who lived here on December 31, 2026 may still qualify.

**Gate 2 — Have you had a homestead exemption on another Florida home in the last three years?**

- No → no portability.
- Yes → portability branch:
  1. Find the prior home (address or parcel lookup). Pull its just value and assessed value for the year it was abandoned.
  2. "Were you the only owner on that home's title?" If not, ask how many owners and whether all of them are on the new title.
  3. "Was the old homestead abandoned on or after January 1 of 2024?" (three-year window, rolling each year).
  4. Compute upsizing or downsizing (Step 3) and show the transferred amount, capped at $500,000.

**Gate 3 — Personal exemptions (ask each owner who will live in the home):**

1. Are you a widow or widower who has not remarried?
2. Are you legally blind?
3. Are you totally and permanently disabled? If yes: do you use a wheelchair, or are you quadriplegic, paraplegic or hemiplegic? (Opens the total exemption, with an income test for some conditions.)
4. Are you a veteran with a service-connected disability? If yes: what is your VA disability rating? Is it total and permanent? Are you 65 or older, and is any part combat-related?
5. Are you the surviving spouse of a veteran or first responder who died in the line of duty, or of a disabled veteran who received an exemption?
6. Are you a first responder who is totally and permanently disabled from a line-of-duty injury?
7. Are you on active military duty, and were you deployed outside the U.S. last year? How many days?
8. Will you be 65 or older on January 1? If yes: household income (from the DOR limit for the year) and years of Florida residency (25+ opens the long-term resident exemption where adopted).
9. Will a parent or grandparent age 62+ live in new living quarters you build on the property? (Granny flat assessment reduction.)

**Wording rule:** one plain question per screen, a one-line "Why we ask", and the dollar value of a "Yes" shown as soon as it is answered.

## Exemption catalog

Each row becomes a record in the rules table, keyed by the DOR exemption code and effective year. Amounts below are for the 2026 roll from the [DOR 2026 NAL exemption codes](https://floridarevenue.com/property/Documents/2026NALexempt.pdf); "All" = school, county and municipal taxes.

| Exemption | DOR code | Statute | Amount (2026 roll) | Reduces | Question |
| --- | --- | --- | --- | --- | --- |
| Homestead | 1 | 196.031(1)(a) | $25,000 | All | Gate 0 |
| Additional homestead | 2 | 196.031(1)(b) | $26,411 (CPI-adjusted); replaced from 2027 by the Amendment 3 band | County, city and special districts (all non-school levies) | Gate 0 |
| Amendment 3 expanded homestead | new | Art. VII, as amended | First $150,000 of AV (2027), first $250,000 (2028), indexed after; includes the first $25,000 | All non-school levies, including special districts | Gate 1 |
| Widow / widower | 32, 33 | 196.202 | $5,000 | All | Gate 3.1 |
| Blind | 31 | 196.202 | $5,000 | All | Gate 3.2 |
| Totally and permanently disabled | 34 | 196.202 | $5,000 | All | Gate 3.3 |
| Quadriplegic; or paraplegic, hemiplegic or wheelchair-bound with an income limit | 8 | 196.101 | Total | All | Gate 3.3 |
| Disabled veteran, 10%+ rating | 35 | 196.24 | $5,000 | All | Gate 3.4 |
| Veteran, service-connected total and permanent disability, or surviving spouse | 5 | 196.081 | Total | All | Gate 3.4, 3.5 |
| Disabled veteran in a wheelchair, or surviving spouse | 6 | 196.091 | Total | All | Gate 3.4, 3.5 |
| Combat-disabled veteran 65+ discount | 80 | 196.082 | Tax discount = VA disability % | All | Gate 3.4 |
| First responder disabled in the line of duty, or surviving spouse | 41 | 196.081(6), 196.102 | Total | All | Gate 3.5, 3.6 |
| Deployed service member | 38 | 196.173 | Homestead taxable value × days deployed ÷ 365 | All | Gate 3.7 |
| Senior 65+, low income (local option) | 3, 4 | 196.075 | Up to $50,000 | County or city, where adopted | Gate 3.8 |
| Senior 65+, 25-year resident, low income (local option) | 39, 40 | 196.075 | Total | County or city, where adopted | Gate 3.8 |
| Granny flat (parent or grandparent 62+) | 81 | 193.703 | Lesser of construction cost or 20% of assessed value | All | Gate 3.9 |

**Rules for combining:**

- The $5,000 exemptions stack with homestead and with each other, but the 196.24 veteran exemption and the 196.202 disability exemption together are capped at $11,000 for one person (Rule 12D-7.003).
- A total exemption ends the calculation for that owner's share: taxable value is zero for the taxes it covers.
- "Non-school" means every levy except the school district's: county, city, and special districts such as hospital, water management (St. Johns River), mosquito control and inland navigation (FIND). Special districts may raise their own homestead exemption further by referendum (Art. VII, s. 6(a)(4)b.1), so store any such increase per district. Local-option senior exemptions apply only where the county or city has adopted them. Store adoption and amount per taxing authority, per year.
- Income limits (senior exemptions, 196.101) change every year; read them from the DOR yearly figure, never hard-code them.
- Exemptions follow the owner, not the house: the seller's exemptions never carry over to the buyer's estimate.

**Forms to file** (from the [DOR property tax forms list](https://floridarevenue.com/property/Pages/Forms.aspx); file with the county property appraiser by March 1 of the first tax year):

| Situation | Form | Supporting documents |
| --- | --- | --- |
| Homestead, plus widow/widower, blind, disability, veteran and first responder exemptions | DR-501, Original application for homestead and related exemptions | Proof of residency (Florida driver's license, vehicle registration, voter registration), deed, Social Security numbers |
| Portability (moving from a prior Florida homestead) | DR-501T, Transfer of homestead assessment difference, filed with DR-501 | Prior home's address or parcel ID |
| Portability with shared prior ownership | DR-501TS, Designation of ownership shares of an abandoned homestead | Agreement of the prior co-owners |
| Prior homestead in another county | DR-501RVSH, Certificate for transfer of homestead assessment difference (issued by the prior county) | — |
| Totally and permanently disabled | DR-416, Physician's certification | Two Florida physicians' certifications, or VA or SSA letter where allowed |
| Blind | DR-416B, Optometrist's certification | Florida optometrist's certification, or VA or SSA letter |
| Income-tested exemptions (quadriplegic and similar, 196.101) | DR-501A, Statement of gross income | Prior-year income documents |
| Senior 65+ low-income (local option) | DR-501SC, Household income sworn statement | Prior-year household income documents |
| Combat-disabled veteran 65+ discount | DR-501DV | VA rating letter, proof of combat-related disability |
| Deployed military | DR-501M (year-specific, e.g. DR-501M26) | Deployment orders |
| Parent or grandparent living quarters | DR-501PGP | Proof of age (62+), construction cost |
| Veteran 10%+ rating; surviving spouse; first responder | DR-501, with the VA letter, death certificate or employer certification | Varies by exemption |

The tool links each form to the owner's county property appraiser's version (many counties accept them online) and never files anything on the user's behalf.

## Step 3: Calculation order

The estimate runs in a fixed order and keeps school and non-school values separate from the assessed value onward, because the expanded homestead exemption and the non-homestead cap do not touch school taxes.

1. **Just value (JV):** the Step 1 starting value for the first tax year after purchase.
2. **Assessed value (AV):** in the first year after purchase, AV = JV minus any ported Save Our Homes benefit.
   - Upsizing (new JV ≥ prior JV): AV = new JV − min(prior JV − prior AV, $500,000).
   - Downsizing (new JV < prior JV): AV = new JV × (prior AV ÷ prior JV), with the transferred benefit capped at $500,000.
   - Split ownership: multiply the transferred benefit by the share of prior owners moving to the new home.
3. **Exemptions:** apply in this order, each to the taxes it covers (Exemption catalog), never below zero:
   1. total exemptions (end here for the taxes they cover)
   2. homestead, one band per tax type, not stacked: school taxes exempt the first $25,000 of AV; non-school taxes exempt the first $150,000 (2027) or $250,000 (2028), or the first $50,000 for a new resident before their fifth year of exemption
   3. the $5,000 exemptions and the deployed service member amount
   4. local-option senior exemptions (county or city only)
4. **Taxable value:** one figure for school taxes, one for each non-school authority (county, city, special districts).
5. **Ad valorem tax:** sum of each authority's millage × its taxable value ÷ 1,000, using the parcel's taxing authority codes from the DOR millage table.
6. **Discounts and add-ons:** apply the combat-disabled veteran discount to the tax, then show non-ad valorem assessments (solid waste, stormwater, CDD) on a separate line when known.
7. **Later years:** project years 2–5 with Save Our Homes (homestead AV rises by the lesser of 3% or CPI), the Amendment 3 schedule ($150,000 in 2027, $250,000 in 2028, indexed after), the new-resident phase-in ending in year 5, and an assumed market trend the user can change.

```latex
\text{Tax} = \sum_{\text{authorities}} \frac{\text{millage} \times (\text{AV} - \text{exemptions that authority honors})}{1000}
```

## Outputs and screens

Every result shows the number, the range around it, and each step that produced it, with the source and as-of date of every input.

**Show the work, in every case.** No number appears without a "How we got this" link that opens its trail. This applies equally to the tax estimate, the starting value, every exemption and the running total. Each value records its provenance in a fixed shape:

| Field | Example |
| --- | --- |
| Value | $384,741 |
| What it is | 2026 just value, 1212 Draycott St |
| Source | Volusia County Property Appraiser, certified 2026 roll (DOR NAL file) |
| As of | Roll certified October 2026; loaded Dec 14, 2026 |
| Kind | Public record · Your answer · Calculated · Model estimate |
| How it was derived | The formula with its inputs filled in, each input linked to its own trail |
| Statute or rule | e.g. s. 193.155(8), F.S. for portability |

- **Public records** link to the source page or file and show the roll year and date loaded.
- **Your answers** are labeled as such ("You told us you were a Florida resident on Dec 31, 2026"), with the rule each answer unlocks.
- **Calculations** print the formula with real numbers, e.g. "$541,951 − min($100,000 benefit, $500,000) = $441,951 assessed value".
- **Model estimates** (the area trend factor, the just value range) show the method, the comparison group, its size and its as-of date, e.g. "Median change for 412 single-family homes in 32174, 2025 to 2026 roll: −2.2%".
- **Each exemption shows its statute, the answer that qualified the owner, the amount removed from school and non-school taxable value, its yearly dollar effect and its form**.
- **A downloadable worksheet** (PDF and CSV) carries the full trail, so an agent, buyer or lender can check every line.
- **Every calculation is logged** with its inputs and the rules-table version, so any past estimate can be reproduced exactly.

**Screens:**

1. **Learn:** a short guided explainer: why two buyers pay different taxes on the same house, just vs. assessed vs. taxable value, Save Our Homes, portability, Amendment 3, school vs. non-school levies, and the common traps (the seller's bill does not transfer, exemptions must be applied for, the March 1 deadline, the three-year portability window).
2. **Address:** search by address or parcel ID; shows the home, its current just value and the seller's exemptions (labeled "These belong to the seller and do not transfer to you").
3. **Starting value:** the default from Step 1, the trend used, any renovation flag, and an override field.
4. **Questions:** Gates 0–3, one per screen, for each owner who will live in the home.
5. **Running total (always visible):** a side panel listing every exemption found so far, the amount it removes from school and non-school taxable value, its yearly dollar effect, its form, and the total. Items marked "Not sure" show their possible value separately.
6. **Result:** first-year estimate, a 5-year projection, and the line-by-line worksheet (Show the work).
7. **Your filing packet:** one checklist per owner with each form (linked, pre-filled where the form allows), the supporting documents to gather, where to file (the county property appraiser, online or in person) and the March 1 deadline.
8. **Share:** a branded PDF or link an agent can send to a client.

**Relationship to the February 1, 2027 listing rule (s. 689.261, F.S.):** this tool does not produce the required listing estimate, which must be based on the list price. On listing pages it appears only as a separate, opt-in link ("Your taxes depend on you as much as the home. See what you may qualify for →"), never in place of the required estimate or its disclaimer. Its own disclaimer: an estimate, not a guarantee; the property appraiser decides eligibility and values. Confirm the listing-page placement with counsel or the Florida Realtors legal hotline.

**White-label widget (future phase):** one script tag, partner logo and colours, partner's referral contact on the share PDF, usage counted per partner. Not built until the calculator is tested in partners' counties and their municipalities' local options are researched.

## Rules, testing and open questions

Every amount, cap, income limit, millage rate and schedule lives in versioned data tables keyed by effective year and jurisdiction, so a law change is a table update, not an app release.

**Tables:** `exemption_rules`, `local_option_adoptions`, `millage_by_authority`, `homestead_schedule` (Amendment 3 amounts by year), `caps` (Save Our Homes CPI, non-homestead 5%), `income_limits`, `trend_factors`.

**Testing:**

- **Back-test the starting value:** for every 2025 qualified sale statewide, predict the 2026 just value from the 2025 roll and report the median error by county. Target: within 5% for most parcels.
- **Back-test the tax:** pick 100 homesteaded parcels with known exemptions; the calculator must reproduce the certified taxable values exactly.
- **Unit tests** for every portability, exemption-stacking and cap rule, including the $11,000 combined limit and split ownership.

**Open questions to confirm before launch:**

- [ ] Amendment 3 (resolved from the enacted text): the non-school exemption covers AV from $0 up to $150,000 (2027) and $250,000 (2028); it replaces the old $25,000 + $50,000–$75,000 bands rather than adding to them. School taxes keep the first $25,000. Confirm the inflation-index start years in the implementing law.
- [ ] New-resident phase-in: exact amount and whether the fifth year is counted from residency or from the first homestead exemption.
- [ ] Which Volusia and Flagler governments have adopted the 196.075 senior exemptions, and at what amounts.
- [ ] The 2027 DOR income limits for the senior and 196.101 exemptions.
- [ ] Legal review of the listing-page wording against s. 689.261, F.S. and the DOR estimation guide.

**Sources:** [DOR assessment roll data](https://floridarevenue.com/property/Pages/DataPortal_RequestAssessmentRollGISData.aspx) · [DOR 2026 NAL exemption codes](https://floridarevenue.com/property/Documents/2026NALexempt.pdf) · [DOR disclosure of ad valorem taxes](https://floridarevenue.com/property/Pages/TaxEstimator.aspx) · [Florida Realtors: Amendment 3 approved](https://www.floridarealtors.org/news-media/news-articles/2026/11/florida-voters-approve-amendment-3) · [Florida Realtors: listing tax estimates](https://www.floridarealtors.org/news-media/news-articles/2026/12/florida-listings-must-include-tax-estimates-soon) · [Miami-Dade portability calculations](https://www.miamidadepa.gov/pa/benefit/portability-calculations.page) · [s. 196.202, F.S.](https://www.flsenate.gov/Laws/Statutes/2024/196.202) · [Volusia County Property Appraiser](https://vcpa.vcgov.org/)
