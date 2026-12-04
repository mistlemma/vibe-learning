# Why the learning page is designed this way

The learner asks the questions, and every answer comes with a figure. Below is the evidence behind the design. Rows marked "not built yet" have evidence behind them but were tried, judged too complex, and removed. Read this before changing the design. Before adding a new practice, find evidence first, then ask the learner whether they want it.

| Practice | Evidence | How the learning page uses it |
|---|---|---|
| The learner asks their own questions and follows their curiosity | Chi & Wylie 2014 ICAP: active, constructive and interactive engagement produces more learning than passive reception (later evidence is mixed, but points the same way); Rosenshine et al. 1996 review: teaching students to generate their own questions improves comprehension | The page has no preset lesson, only a few starter questions for reference |
| Several representations of the same concept | Ainsworth 2006 DeFT framework: multiple representations can complement each other, constrain interpretation, and support abstraction and transfer, provided the learner can relate them to each other | Each answer picks the single best figure; to see it another way, the learner asks a follow-up |
| Words with pictures, signaling, extraneous material removed | Mayer's multimedia learning principles: multimedia, spatial contiguity, signaling, coherence (remove extraneous material), segmenting; medium to large effects | One or two sentences of direct answer first, then the figure; usually one figure, two at most; no more than four sentences of text |
| Build up page by page, summarize at the end | The segmenting principle in Mayer's multimedia learning principles (split a continuous explanation into learner-paced segments) and the pre-training principle (learn the names and roles of the key parts before seeing how they work together) | Anything with an order of events steps through page by page: each page adds one change, the last page is the complete figure, and the rule comes at the end |
| Draw while explaining: words sit next to the part of the figure they describe and appear with it, nothing is said twice, one page is one meaningful change | From Mayer's multimedia learning principles: spatial and temporal contiguity (words and the matching picture placed together and shown together), redundancy (the same words in two places reduce learning), segmenting (learner-paced segments cut at meaningful points; in Mayer and Chandler 2001's lightning animation, one segment is one step in the causal chain); Sweller et al.'s split-attention effect: the effort of cross-referencing two places crowds out understanding; Fiorella and Mayer 2016: watching the instructor draw leads to better learning than viewing finished diagrams | Stepped figures: each page adds one change, its sentence is drawn in the figure next to it, no caption above the figure, earlier sentences fade (see "Step through (steps): draw while you explain" in `answer-spec.md`) |
| Concept maps | Nesbit & Adesope 2006: studying concept maps beats studying text (about 0.4 SD), and constructing them is better still (about 0.8) | (not built yet) basic maps, links and an overview map were tried and judged too complex |
| Connect new knowledge to prior knowledge | Merrill 2002 First Principles of Instruction: activate prior knowledge first | Every question carries the 5 most recent questions and answers, so the answer builds on what the learner already knows |
| Retrieval practice beats rereading | Dunlosky et al. 2013: only practice testing and distributed practice were rated high utility; rereading, highlighting and summarization rated low; Adesope et al. 2017: retrieval practice averages g≈0.6 | (not built yet) for a future review feature |
| Self-explanation | Bisra et al. 2018 meta-analysis: g≈0.55 | Retelling: the learner explains in their own words on a separate page, without the original answer in view |
| Confront misconceptions | Meta-analysis of refutation texts: g≈0.41 (Educational Psychology Review 2021); Danielson et al. 2025 preregistered meta-analysis reaches the same conclusion | Retelling: the AI draws the model the learner described, marks errors in red with the correct statement, then draws the corrected version |
| Space practice over days | Cepeda et al. 2008: the optimal gap grows with how long the material must be retained, and a gap that is too short costs more than one that is too long | (not built yet) for a future review feature |
| AI tutors need guardrails | Kestin et al. 2025 (Harvard physics course RCT): an AI tutor that guides step by step produced more than twice the learning gains of in-class active learning; Bastani et al. 2025 (PNAS): unrestricted GPT raised scores during practice, but exam scores were 17% lower once it was taken away, and students believed they had learned | When the learner asks, answer directly (the learner is exploring). For a future review feature: let the learner speak first, then judge, point out misconceptions and ask follow-ups, without giving the answer first |

## Caveats

- Effect sizes come from different studies and populations. They indicate direction and rough strength only.
- More representations are not always better: the learner has to be able to relate the figures to each other. That is why each answer has one figure, two at most.
- A learner's "I get it" is unreliable. Judge by the retelling.

## Sources

- Chi & Wylie 2014, *Educational Psychologist* 49(4). https://csi.asu.edu/wp-content/uploads/2018/01/ChiWylie2014ICAP.pdf
- Rosenshine, Meister & Chapman 1996, *Review of Educational Research* 66(2). https://journals.sagepub.com/toc/rera/66/2
- Ainsworth 2006, *Learning and Instruction* 16(3). https://nottingham-repository.worktribe.com/output/23577631/deft-a-conceptual-framework-for-considering-learning-with-multiple-representations
- Mayer, multimedia learning principles. https://ugc.futurelearn.com/uploads/files/7d/d6/7dd6188d-c343-4311-b064-ac98d2c95abc/Multimedia_Principles._R._E._Mayer__2020.pdf
- Fiorella & Mayer 2016, Effects of observing the instructor draw diagrams on learning from multimedia messages, *Journal of Educational Psychology* 108(4).
- Nesbit & Adesope 2006, *Review of Educational Research* 76(3). https://www.sfu.ca/~jcnesbit/research/nesbitadesope2006.htm
- Merrill 2002, First Principles of Instruction. https://en.wikipedia.org/wiki/First_Principles_of_Instruction
- Dunlosky et al. 2013. https://www.psychologicalscience.org/news/releases/which-study-strategies-make-the-grade.html
- Adesope, Trevisan & Sundararajan 2017. https://rex.libraries.wsu.edu/esploro/outputs/journalArticle/Rethinking-the-Use-of-Tests-A/99900601154801842
- Bisra et al. 2018. https://summit.sfu.ca/item/34322
- Refutation text meta-analysis 2021, DOI 10.1007/s10648-021-09656-z. https://link.springer.com/article/10.1007/s10648-021-09656-z
- Danielson et al. 2025, *Educational Psychologist* 60(1). https://ecrhub.org/publications/effectiveness-refutation-text-confronting-scientific-misconceptions-meta-analysis
- Cepeda et al. 2008. https://pubmed.ncbi.nlm.nih.gov/19076480/
- Kestin et al. 2025, *Scientific Reports* 15:17458. https://hechingerreport.org/proof-points-ai-tutor-harvard-physics/
- Bastani et al. 2025, *PNAS* 122(26). https://knowledge.wharton.upenn.edu/article/without-guardrails-generative-ai-can-harm-education
