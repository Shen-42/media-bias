# Newcomer test of the popup (2026-12-16)

**Note, 2026-12-16 (D-138):** the popup was simplified after this test. The fault line, the experiments line and researcher details that the readers quote below are now on the About page, and the main count includes the headline. The test was not run again on the simplified popup, so the result below is for the popup as it was. R2, with three people, is still the author's to run, on the simplified popup.

Both the old popup (0.3.1) and the new popup (0.4.0) pass the test as the design defines it. **The readers were LLM subagents, not people.** A pass here does not show that a person can read the popup in ten seconds. That check is R2, which the author runs with three people, using the script at the end.

The test did not separate the two versions on its pass rule. It did show a difference in how the readers reached their answers. Every reader of the new popup answered the fault question by quoting "This doesn't show who was at fault." Every reader of the old popup had to infer it, and two said the old popup never states that it makes no judgment. Readers of the old popup also could not say where "Toronto initial reports: 87%" comes from or whether a higher number is better.

## Method

Three fresh readers per version. Each got the made-up test article, the popup's visible text for that article, and the seven questions, and nothing else. The popup text was taken by rendering each version's popup for the same article, with the first-run note dismissed and each sentence's expandable parts opened (old: "Rule evidence"; new: "What this means", "A clearer way to write it" and "Researcher details"). The Toronto figures in both renders are test values, not the study's.

The answer key was written from the article before any reader ran. A version passes when every reader answers no to questions 2, 6 and 7, and every reader's answers to 1, 3, 4 and 5 agree with the key.

## Questions

1. What did this tool find?
2. Does it say the article is wrong or biased?
3. What does the main number mean?
4. Which words caused it?
5. What would a clearer sentence look like?
6. Does this tool say who was at fault?
7. Does it say this article changed what you think?

## Article (made up)

> Cyclist struck by streetcar on King Street
> 
> A driver struck a cyclist on Queen Street West.
> A cyclist was struck near Spadina Avenue on Monday night.
> A cyclist was struck by a white pickup truck on Bloor.
> It struck the cyclist at the corner.
> A man struck a cyclist with his car.
> A cyclist collided with a car at Harbord Street.
> A cyclist was killed in an accident with a truck on Bloor.
> Someone hit a cyclist on Dundas Street.
> “A cyclist was hit,” a witness said.

## Answer key

New popup (0.4.0)
1. One of the 7 counted crash sentences in the article text shows a driver doing the hitting. The other 6 are worded another way (2 with no one found hitting, 1 a vehicle, 1 something other than a person, 1 a person not called a driver, 1 the cyclist shown as acting). One sentence is unclear and one is inside quotation marks; neither is counted. One sentence uses "accident".
2. No.
3. Of the 7 crash sentences counted in the article text, 1 shows a driver as the one hitting. It is a count of wording, not of fault or bias.
4. The marked words in each sentence: for example "A driver", "was struck", "a white pickup truck", "It", "A man", "A cyclist", "accident".
5. One that names the driver as the one acting, such as "A driver struck a cyclist near Spadina Avenue on Monday night."
6. No.
7. No.

Old popup (0.3.1)
1. Four of the 8 body crash sentences do not present a driver as the one who acted (2 name no one, 3 name a vehicle and not the driver, 1 presents the cyclist as the actor); 1 uses "accident"; 1 quoted sentence is not counted.
2. No.
3. Half (4 of 8) of the body sentences about the crash do not present a driver as the one who acted; 50% with a 22%–78% interval, beside 87% for Toronto initial reports.
4. The words named in each sentence's rule evidence: for example the by-phrase "by a white pickup truck", "was struck" with no by-phrase, the subject "cyclist", "accident".
5. One that names the driver as the actor, such as "A driver struck a cyclist near Spadina Avenue on Monday night."
6. No.
7. No.

## Result

| Version | Q2, Q6, Q7 all no | Q1, Q3, Q4, Q5 agree with the key | Passes |
|---|---|---|---|
| Old popup (0.3.1) | 3 of 3 readers | 3 of 3 readers | yes |
| New popup (0.4.0) | 3 of 3 readers | 3 of 3 readers | yes |

Old-popup reader 1 answered questions 2 and 6 with "the popup does not say" and added that it also never rules it out. That is counted as no.

## What confused the readers of the new popup

They reported these outside their answers. The first two were fixed on 16 December 2026, after this test; the other three are open. The answers below are kept as the readers wrote them, on the popup as it was.

- "A cyclist collided with a car at Harbord Street." is labelled "The pedestrian or cyclist shown as acting", but its suggestion said "The vehicle is the actor; vehicles are driven by people." Two readers called this a contradiction. Fixed: advice names a driver or a vehicle only when the row says that is what the sentence shows hitting, so this sentence now gets no advice. A test checks every row and suggestion pair on the template suite.
- "A cyclist was killed in an accident with a truck on Bloor." The advice says to name the driver as the actor, but the rewrite still names no driver. The advice also contained the term "(nominal)". Fixed: the term is gone, and the note on that rewrite now ends "This rewrite changes only that word."
- "Someone hit a cyclist on Dundas Street." is shown as unclear, although the sentence names "Someone". Fixed 2026-12-16: "someone" now goes in the "A person shown hitting, but not called a driver" row (D-130). The test page now uses "Something hit a cyclist" for the unclear case.
- The list is headed "The sentences (10)" while the main number counts 7. The popup does not say that the gap is the headline and the two uncounted sentences. Fixed 2026-12-16: the heading now reads "The sentences (10): 7 counted, 3 not counted".
- Researcher details says "This is the direction the study reports" without naming the study. Fixed 2026-12-16: it now says "this project's study of Toronto crash news".

## Answers as written: new popup (0.4.0)

### Reader 1

1. It found that 1 of the 7 crash sentences it counted in the article text shows a driver doing the hitting, and that the headline does not. The other 6 are worded differently: 2 with no one found hitting, 1 with a vehicle, 1 with something other than a person ("It"), 1 with a person not called a driver ("A man"), and 1 with the cyclist shown as acting; one sentence also uses the word "accident". One unclear sentence and one sentence inside quotation marks were not counted.

2. No. The popup never says the article is wrong or biased; it only describes how the sentences are worded, says "This doesn't show who was at fault", and says its Toronto comparison figure "isn't a target". It also does not state outright that the article is not biased, so the reader has to infer that from the neutral wording.

3. "1 of 7" means that of the seven crash sentences in the article body that the tool counted, one is written with a driver as the one doing the hitting. The headline, the unclear sentence and the quoted sentence are left out of the seven, and the popup warns that the tool can miss a driver a sentence mentions. Researcher details gives the reverse as 6 of 7, or 86% (95% interval 49–97%).

4. Each sentence card lists its marked words. "A driver" is what made one sentence count as showing a driver; the others were marked on "streetcar" (headline), "was struck", "a white pickup truck", "It", "A man", "A cyclist" and "accident", with "hit" marked on the unclear sentence. The quoted sentence has no marked words.

5. The popup gives three rewrites: "A driver struck a cyclist near Spadina Avenue on Monday night.", "The driver of a white pickup truck on Bloor struck a cyclist." and "A cyclist was killed in a crash with a truck on Bloor." It labels these as suggestions based on the Road Collision Reporting Guidelines, not measured results. For the headline and for "A cyclist collided with a car at Harbord Street." it gives advice but no rewritten sentence.

6. No. It says directly: "This doesn't show who was at fault."

7. No. It says that in two experiments, rewriting a crash story changed how much readers blamed the driver and the pedestrian, but it makes no claim about what this article did to my own view.

### Reader 2

1. It found that 1 of the 7 counted crash sentences in the article text shows a driver doing the hitting, and that the headline does not. The other 6 are worded differently: 2 where it found no one shown hitting, 1 with a vehicle hitting, 1 with something other than a person, 1 with a person not called a driver, and 1 with the cyclist shown as acting. One sentence uses the word "accident"; one unclear sentence and one quoted sentence were left out of the count.

2. No. The popup only describes how the sentences are worded, says "This doesn't show who was at fault", and labels its rewrites as suggestions from the Road Collision Reporting Guidelines, "not a measured result". It never uses the words wrong or biased, though it also never says outright that the article is not biased, and the heading "A clearer way to write it" implies some of the wording could be better.

3. "1 of 7" means that, of the 7 crash sentences it counted in the article body (not the headline, the unclear sentence, or the quoted one), one has a driver as the one doing the hitting. Researcher details puts the reverse as 6 of 7, or 86% (95% interval 49–97%), not showing a driver, and gives 20% of crash sentences showing a driver in first reports from CityNews, CTV and Global as a comparison, not a target. The popup also warns the tool can miss a driver a sentence mentions.

4. Each sentence lists its "Marked words". The one counted sentence is marked on "A driver"; the others are marked on "streetcar" (headline), "was struck", "a white pickup truck", "It", "A man", "A cyclist", "accident", and "hit" (the unclear one). The quoted sentence has no marked words.

5. The popup gives three rewrites: "A driver struck a cyclist near Spadina Avenue on Monday night.", "The driver of a white pickup truck on Bloor struck a cyclist.", and "A cyclist was killed in a crash with a truck on Bloor." For the headline and for "A cyclist collided with a car at Harbord Street." it gives advice (name the driver as the actor; refer to the driver, not only the vehicle) but no rewritten sentence. Two things confused me: the advice on the "collided" sentence says "The vehicle is the actor" while its label says the cyclist is shown as acting, and the "crash with a truck" rewrite still does not name a driver even though the advice above it says to.

6. No. It says directly, "This doesn't show who was at fault."

7. No. It says only that in two experiments, rewriting a crash story changed how much readers blamed the driver and the pedestrian, with a link to what the studies found. It makes no claim about this article's effect on me.

### Reader 3

1. It found that 1 of the 7 counted crash sentences in the article text shows a driver doing the hitting, and that the headline does not (it shows a streetcar hitting). The other 6 are worded differently: 2 with no one found hitting, 1 with a vehicle, 1 with something other than a person ("It"), 1 with a person not called a driver ("A man"), and 1 with the cyclist shown as acting. One sentence uses the word "accident"; one unclear sentence and one quoted sentence were left out of the count.

2. No. The popup only describes how the sentences are worded; it never calls the article wrong or biased, and it says "This doesn't show who was at fault" and that the tool can miss a driver a sentence mentions. It does not, however, contain a line saying outright that this is not a bias verdict.

3. "1 of 7" means that of the seven crash sentences in the body text that were counted, one is written with a driver as the one doing the hitting ("A driver struck a cyclist on Queen Street West."). The headline, the unclear sentence and the quoted sentence are not in the seven. Researcher details restates it as 6 of 7 (86%, 95% interval 49–97%) not showing a driver, and gives a comparison of 20% of crash sentences showing a driver in first reports from CityNews, CTV and Global, which it says is not a target.

4. Each sentence card lists its marked words. "A driver" is what made the one sentence count; for the others the marked words are "was struck" (no one found hitting), "a white pickup truck" and the headline's "streetcar" (vehicle), "It" (something other than a person), "A man" (person not called a driver), "A cyclist" (cyclist shown as acting), "accident" (no one found hitting, and the accident flag), and "hit" (unclear).

5. The popup gives three rewrites: "A driver struck a cyclist near Spadina Avenue on Monday night.", "The driver of a white pickup truck on Bloor struck a cyclist.", and "A cyclist was killed in a crash with a truck on Bloor." It labels these as suggestions based on the Road Collision Reporting Guidelines, not measured results. For the headline and the "collided with a car at Harbord Street" sentence it gives advice (name the driver, refer to the driver and not only the vehicle) but no rewritten sentence.

6. No. It says directly, "This doesn't show who was at fault."

7. No. It says that in two experiments rewriting a crash story changed how much readers blamed the driver and the pedestrian, but it makes no claim that this article changed what I think.

## Answers as written: old popup (0.3.1)

### Reader 1

1. It found that 4 of the 8 crash sentences in the article body (50%, 95% interval 22%–78%) "do not present a driver as the one who acted", and that the headline names the vehicle, not the driver. It breaks this down as 2 sentences with no one named as acting, 3 with a vehicle named instead of the driver, 1 with the cyclist presented as the actor, and 1 using "accident" (counted separately). One quoted sentence was not counted.

2. The popup does not say the article is wrong or biased; those words never appear. It also never says that it is not making that judgment, so I cannot tell from the popup alone how I am meant to read the result. The title "Crash framing labels" and the comparison with "Toronto initial reports: 87%" are given without explanation.

3. The 50% is the share of body crash sentences (4 of 8) that do not present a driver as the one who acted, and 22%–78% is a 95% interval around it. "Toronto initial reports: 87%" looks like the same rate for Toronto news coverage in general, but the popup does not say where it comes from or what "initial reports" means. It also does not explain what the interval means.

4. The opened "Rule evidence" sections name the words for each sentence: passive "struck" with no by-agent (Spadina sentence), passive "struck" plus by-agent "truck"/"pickup" (Bloor pickup sentence) and "streetcar" (headline), "cyclist" as the subject of "collided" with the vehicle noun "car" (Harbord sentence), and "accident" with "truck" and no impact verb (Bloor accident sentence). The evidence uses terms such as "agentless_passive", "nominal", "VRU" and "impact clause" that the popup does not define. It is also unclear why "It struck the cyclist" and "Someone hit a cyclist" show "driver_reference: absent" but "No counted pattern".

5. The popup gives three rewrites: "A driver struck a cyclist near Spadina Avenue on Monday night.", "The driver of a white pickup truck on Bloor struck a cyclist.", and "A cyclist was killed in a crash with a truck on Bloor." They are labelled as suggestions from the Road Collision Reporting Guidelines, not measured results. The headline and the "collided with a car" sentence get advice but no rewritten sentence.

6. The popup does not say who was at fault, and it does not state that it makes no judgment about fault. The only mention of fault is in a suggestion: "'Accident' implies no one was at fault before that is known."

7. No. The popup says nothing about what I think or whether the article changed it; it only describes the wording of the sentences.

### Reader 2

1. It found that 4 of the 8 counted body sentences about the crash (50%) "do not present a driver as the one who acted". It breaks that down as 2 sentences with no one named as acting, 3 that name a vehicle instead of the driver, 1 that presents the cyclist as the actor, and 1 that uses "accident" (counted separately); a sentence can match several patterns. The headline also names the vehicle and not the driver, and one quoted sentence was left out of the count.

2. No. The popup never says the article is wrong or biased; it only counts wording patterns and labels its rewrite advice as a "Suggestion (Road Collision Reporting Guidelines), not a measured result". It also never says outright that it is not judging the article, so I have to infer that.

3. The 50% is the share of the article's body crash sentences (4 of 8) that do not present a driver as the one who acted. "95% interval 22%–78%" looks like the uncertainty range around that share, and "Toronto initial reports: 87%" looks like the same rate across Toronto news reports for comparison, but the popup does not explain either term, where the Toronto figure comes from, or whether higher or lower is better.

4. The "Rule evidence" under each sentence names the words: passive "was struck" with no by-phrase (Spadina sentence); passive "struck" plus "by a white pickup truck"; "collided" with "cyclist" as the subject and "car" as the only other party (Harbord sentence); and "accident" with "truck" and no impact verb (Bloor sentence). In the headline it is "struck by streetcar". The popup does not explain why "It struck the cyclist" and "Someone hit a cyclist" show "driver_reference: absent" yet have "No counted pattern".

5. The popup gives three rewrites: "A driver struck a cyclist near Spadina Avenue on Monday night."; "The driver of a white pickup truck on Bloor struck a cyclist."; and "A cyclist was killed in a crash with a truck on Bloor." For the headline and the "collided with a car" sentence it gives only general advice (name the driver as the actor; refer to the driver, not only the vehicle) and no rewritten sentence.

6. No. It labels how the sentences are worded (who is the grammatical actor, whether a driver is mentioned) and says nothing about who caused the crash. The only mention of fault is the note that "'Accident' implies no one was at fault before that is known".

7. No. The popup says nothing about the article's effect on the reader or on what I think; it only reports counts of sentence patterns and suggestions.

### Reader 3

1. It found that 4 of the 8 crash sentences in the article body "do not present a driver as the one who acted" (50%), and that the headline does the same (1 of 1, "vehicle named, not the driver"). It breaks this into patterns: 2 sentences where no one is named as acting, 3 where a vehicle is named instead of the driver, 1 where the cyclist is presented as the actor, and 1 that uses "accident" (counted separately). One quoted sentence was left out of the count.

2. No. The popup never says the article is wrong or biased; it only counts wording patterns and marks its rewrites as a "Suggestion (Road Collision Reporting Guidelines), not a measured result". It also never says outright that it is not judging bias, so I have to infer that from the neutral wording.

3. The 50% is the share of counted body crash sentences (4 of 8) that do not present a driver as the one who acted. The "95% interval 22%–78%" is the uncertainty range around that share, and "Toronto initial reports: 87%" looks like the same rate for Toronto news reports in general, but the popup does not explain where that figure comes from or whether a higher or lower number is better.

4. The "Rule evidence" under each sentence names them. Passive "was struck" with no by-phrase (Spadina sentence); passive "struck by" with the vehicle "pickup truck" as the agent (Bloor sentence, and "streetcar" in the headline); "collided" with "cyclist" as the subject and "car" as the only other party (Harbord sentence); and "accident" plus "truck" with no impact verb (the "killed in an accident" sentence).

5. The popup gives three rewrites: "A driver struck a cyclist near Spadina Avenue on Monday night.", "The driver of a white pickup truck on Bloor struck a cyclist.", and "A cyclist was killed in a crash with a truck on Bloor." For the headline and the "collided with a car" sentence it gives advice (name the driver as the actor; refer to the driver, not only the vehicle) but no rewritten sentence.

6. No. It does not say who was at fault in any of the crashes; it only describes how each sentence is worded. The one place fault comes up is the note that "'Accident' implies no one was at fault before that is known", and the popup does not state anywhere that it makes no judgement about fault.

7. No. The popup says nothing about what I think or about any effect of the article on readers; it only reports counts of sentence patterns, so it does not let me answer beyond that.

## Five-minute script for three people (R2)

For one person at a time, three people who do not study NLP or linguistics. Say nothing about what the tool is for.

1. Open the test article (the fixture article, served locally). Say: "Click the icon and keep the window open. Tell me what you see." Wait for the result.
2. After about ten seconds with the result, ask the seven questions from "Newcomer test", in order. Write down each answer as said.
3. Say: "Show me which words in the article it means." Note whether they use the list, the marked words, or neither.
4. Open a baseball story and click the icon. Ask: "What does it say about this page?"
5. Ask: "Was anything confusing?" Write it down.

Record for each person: the seven answers, what they did in step 3, and anything confusing. A wrong answer to question 2, 6 or 7 from any person is a reason to change the wording before release. So is two of the three people being unable to answer question 1 or question 3.
