# Response Lab — Polite, not less precise.

A self-contained AI evaluation portfolio work sample built from a side-by-side prompt rewrite comparison. It pairs the evaluation exercise with the underlying training concepts—pretraining, supervised fine-tuning (SFT), reinforcement learning from human feedback (RLHF), held-out verification, hill climbing, and reward hacking.

The course excerpt described the prompt (*“I need your answer today”*) and grading requirements without publishing exact model quotes, so this project uses a clearly labeled illustrative pair rather than attributing quotes to historical models.

## What’s inside

| Section | Focus |
| --- | --- |
| **01 · The comparison** | Side-by-side responses with toggleable evidence highlights and a **Request vs. Constraints** prompt anatomy breakdown. |
| **02 · The evaluation** | Preferred response verdict, two-rule grading rubric, key takeaway, and historical context (2018 vs. 2023 constraint adherence). |
| **03 · The training loop** | Pretraining → SFT → RLHF pipeline plus an interactive **Hill Climbing vs. Reward Hacking** explorer comparing full-task grading against a tone-only proxy reward. |
| **04 · The profile kit** | Downloadable 2240 × 1260 cover PNG, copyable <500-character profile summary, expandable full written rationale, and print-to-PDF support. |

## Ready-to-share files

| File | Use |
| --- | --- |
| [`dist/index.html`](dist/index.html) | Open directly in a browser, or share as a single HTML file. It runs offline. |
| [`dist/response-lab-cover.png`](dist/response-lab-cover.png) | Upload as the project and profile preview image. It is a 2240 × 1260 screenshot of the rendered comparison. |
| [`dist/profile-description.txt`](dist/profile-description.txt) | Paste into the profile description field. |

## Rebuild and verify

Requirements: Node.js 22+ and a locally installed Chromium browser. The scripts find standard Chrome or Edge installations on Windows. Set `CHROME_PATH` to the browser executable for a custom installation or if `chromium` is not on your PATH. No package installation is needed.

```sh
npm run build
npm test
```

Edit `index.html` to update the work sample. The build captures the comparison in Chromium, embeds that cover into the standalone HTML, and exports the visible profile description as plain text. The browser tests verify offline loading, evidence highlighting, the interactive reward-hacking explorer, the cover preview modal, clipboard/fallback copying, and zero horizontal overflow across desktop, tablet, and mobile viewports.
