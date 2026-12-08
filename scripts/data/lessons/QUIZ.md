# Quizzes for HTH lessons

Each supplementary lesson ends with a short quiz of exactly THREE multiple-choice questions. The reader is an adult who already runs a business (see TONE.md in this folder: read it first). The quiz checks that they can use what the lesson taught, the way a colleague would check: "you're about to send this invoice, what's missing?" It is not a school test.

## What to write

- Exactly 3 questions per lesson, each with exactly 4 answer choices and exactly 1 correct choice.
- Every question is a short working situation or a practical "what do you do" drawn from that lesson. Use the lesson's own example businesses, steps, figures and terms. Never ask "What is X?" or "Which of these is the definition of".
- The correct answer must be stated or directly shown in that lesson. Do not test anything the lesson doesn't cover. Do not invent figures, rules or product features.
- Wrong choices are things a busy owner might plausibly do, not jokes and not obviously silly. No "all of the above", "none of the above", or "both A and B".
- Keep choices similar in length. Do not make the correct one the longest. Vary which position (1st to 4th) is correct across the three questions and across lessons.
- After each question, one line starting with `> Why:` that says in one or two plain sentences why the right answer is right, pointing back to what the lesson said. This is shown after they answer.
- Plain language, short sentences. No em dashes. No line may end with a semicolon. Never the text `$md$`. No links. No names of real people. No words that label the reader (beginner, basic, simple, easy, just).
- Question under about 35 words. Each choice under about 18 words.

## Format (exact)

Append this to the very END of the lesson's .md file, after the last existing section, with one blank line before `## Quiz`. Change nothing else in the file.

    ## Quiz

    1. Question text on one line?
    - [ ] A wrong choice
    - [x] The correct choice
    - [ ] A wrong choice
    - [ ] A wrong choice
    > Why: One or two sentences.

    2. Second question?
    - [ ] ...
    - [ ] ...
    - [x] ...
    - [ ] ...
    > Why: ...

    3. Third question?
    - [x] ...
    - [ ] ...
    - [ ] ...
    - [ ] ...
    > Why: ...

Rules the checker enforces: the heading is exactly `## Quiz`, questions are numbered `1.` `2.` `3.`, each has exactly four `- [ ]` / `- [x]` lines with exactly one `- [x]`, and each is followed by one `> Why:` line. Each question, choice and Why stays on a single line.

If a file already has a `## Quiz` section, replace it rather than adding a second one.
