---
version: 1
slug: "design-goalpost-screens"
primary_target: "design/goalpost-screens"
related_targets: []
---

# Goalpost app screens (v1 priority set)

Scope: Home, Quick-add, Weekly Review, Overspend video moment, Goal detail. iPhone PWA, 390x844 artboards in a Claude Design canvas (https://claude.ai/artifact/AVPvk6xpos2rKLdGrqC5qV). Mode: Operate.
Audience/job: the owner, one-handed, logging a spend right after paying, or checking "how much tonight?" before going out.
Constraints: logging stays neutral (no harshness); emergencies never punished; one number and go.
Icons: simple line icons only (inline stroke SVG, 2px, rounded), in a tinted rounded square when they carry state. No 3D icons — the owner rejected them as cluttered.
Unresolved: reference apps for the craft bar not named; assumed Monzo/Revolut level.

## Direction contract
THESIS: The category standard played straight — a clean consumer finance app — voiced by a blunt coach. Refuses dashboard density and hero-metric stat rows; one number leads each screen.
OWN-WORLD: White ground #FFFFFF on a cool off-white page #F4F5F7, ink #111827, one emerald accent #10B981 (darker #047857 for text on white), state amber #F59E0B and red #E5484D only where they mean something. Rounded 20px containers with soft offset shadows, Inter with tabular numerals, simple 2px line icons.
STORY: Opens the app, sees what's left this week and the car's date, taps + and logs in three seconds; on Monday reads a roast; when over budget, a video plays.
FIRST VIEWPORT: Top: greeting line in coach voice. Big "38 DT left this week" (64px), pace bar of 7 day segments beneath. Second: main goal card with 3D car, saved/target, projected date and days gained/lost chip. Recent spends list. Floating emerald + button bottom right above a 4-tab bar.
FORM: canon (the category standard), chosen by the user over the roll; seed: seed:3c8fa1dff9089ec2.
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
