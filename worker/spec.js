// What the tutor's questions and checks are held to: the Pearson Edexcel International Advanced Level
// specifications MK sits (first teaching 2018), and the College Board's digital SAT and PSAT for SAT work.
//
// Where specdata.js has a unit's numbered points (Pearson's own words, from the specification PDFs), the tutor is
// given those: the points for the topic in full, so that it teaches and asks exactly what Pearson assesses, in
// Pearson's terms. Other units fall back to the short outlines below. Conventions are the ones the papers, formula
// sheets and mark schemes use. Keep this file in step with the specification; anything uncertain is left out.

import { SPEC_POINTS } from "./specdata.js";

export const UNIT_SPEC = {
  WPH11: { subject: "Physics", name: "Unit 1: Mechanics and Materials", outline: [
    "Topic 1 Mechanics: equations of uniformly accelerated motion in one dimension; displacement–time, velocity–time and acceleration–time graphs, with gradients and areas (including non-uniform acceleration); scalars and vectors; resolving a vector into two perpendicular components; the resultant of two coplanar vectors (by scale drawing, or by calculation at right angles); independence of horizontal and vertical motion for projectiles; free-body force diagrams and centre of gravity; ΣF = ma and Newton's first law, including terminal velocity; g = F/m and W = mg; Core Practical 1 (acceleration of a freely falling object); Newton's third law and the properties of a pair of forces in an interaction; momentum p = mv; conservation of linear momentum in one dimension; moment of a force; the principle of moments for a body in equilibrium; work done W = FΔs, including a force at an angle to the motion; kinetic energy ½mv²; change in gravitational potential energy mgΔh near the Earth's surface; conservation of energy; power P = E/t and P = W/t; efficiency (useful energy or power output ÷ total input).",
    "Topic 2 Materials: density ρ = m/V; upthrust equals the weight of fluid displaced; Stokes' law F = 6πηrv for viscous drag on a small sphere at low speed in laminar flow, and how viscosity depends on temperature; Core Practical 2 (viscosity of a liquid by a falling-ball method); Hooke's law ΔF = kΔx; stress, strain and the Young modulus; force–extension and force–compression graphs (limit of proportionality, elastic limit, yield point, elastic and plastic deformation); stress–strain graphs including breaking stress; Core Practical 3 (Young modulus of a material); elastic strain energy as the area under a force–extension graph, ΔEel = ½FΔx for a material obeying Hooke's law."] },
  WPH12: { subject: "Physics", name: "Unit 2: Waves and Electricity", outline: ["Topic 3 Waves and the Particle Nature of Light.", "Topic 4 Electric Circuits."] },
  WCH11: { subject: "Chemistry", name: "Unit 1: Structure, Bonding and Introduction to Organic Chemistry", outline: [
    "Topic 1 Formulae, Equations and Amount of Substance.", "Topic 2 Atomic Structure and the Periodic Table.",
    "Topic 3 Bonding and Structure. Shapes (3.16–3.19): electron-pair repulsion theory; know and explain the shapes of, and bond angles in, BeCl₂, BCl₃, CH₄, NH₃, NH₄⁺, H₂O, CO₂, gaseous PCl₅, SF₆ and C₂H₄; and predict the shapes of, and bond angles in, molecules and ions analogous to these (e.g. SF₄, XeF₄, ClF₃), lone pairs repelling more than bonding pairs.",
    "Topic 4 Introductory Organic Chemistry and Alkanes.", "Topic 5 Alkenes."] },
  WCH12: { subject: "Chemistry", name: "Unit 2: Energetics, Group Chemistry, Halogenoalkanes and Alcohols", outline: [
    "Topic 6 Energetics.", "Topic 7 Intermolecular Forces.", "Topic 8 Redox Chemistry and Groups 1, 2 and 7.", "Topic 9 Introduction to Kinetics and Equilibria.",
    "Topic 10 Organic Chemistry: Halogenoalkanes, Alcohols and Spectra."] },
  WST01: { subject: "Maths", name: "Statistics S1", outline: [
    "Mathematical models in probability and statistics.", "Representation and summary of data: measures of location and spread, stem-and-leaf diagrams, box plots and outliers, histograms, skewness.",
    "Probability: Venn and tree diagrams, mutually exclusive and independent events, conditional probability.", "Correlation and regression: the product moment correlation coefficient, the least squares regression line, coding.",
    "Discrete random variables: probability and cumulative distribution functions, E(X), Var(X), E(aX + b) and Var(aX + b), the discrete uniform distribution.",
    "The Normal distribution: standardising, using the tables, finding an unknown mean or standard deviation."] },
  WMA12: { subject: "Maths", name: "Pure Mathematics P2", outline: ["Proof.", "Algebra and functions.", "Coordinate geometry in the (x, y) plane.", "Sequences and series.", "Exponentials and logarithms.", "Trigonometry.", "Differentiation.", "Integration."] },
  WME01: { subject: "Maths", name: "Mechanics M1", outline: ["Mathematical models in mechanics.", "Vectors in mechanics.", "Kinematics of a particle moving in a straight line.", "Dynamics of a particle moving in a straight line or plane.", "Statics of a particle.", "Moments."] },
  WPH13: { subject: "Physics", name: "Unit 3: Practical Skills in Physics I", outline: ["Planning, implementation and measurements, and processing results, for the practical work of Units 1 and 2."] },
  WCH13: { subject: "Chemistry", name: "Unit 3: Practical Skills in Chemistry I", outline: ["Practical skills and techniques from Units 1 and 2, including the eight core practicals."] },
  WMA11: { subject: "Maths", name: "Pure Mathematics P1", outline: ["Algebra and functions.", "Coordinate geometry in the (x, y) plane.", "Trigonometry.", "Differentiation.", "Integration."] },
};

export const CONVENTIONS = {
  Physics: `- Constants and equations as on the IAL Physics list of data, formulae and relationships: g = 9.81 N kg⁻¹ (9.81 m s⁻²). Students are expected to recall only what the specification says; anything else they need is given in the question.
- SI units written the Pearson way (m s⁻¹, m s⁻², kg m s⁻¹, N m, J, W, Pa, N m⁻², kg m⁻³, Pa s); a unit after every final value.
- Data and answers to 2 or 3 significant figures, matching the data given. A "show that" question gives a rounded value and expects the working and an answer to at least one more significant figure.
- Definitions and explanations in mark-scheme wording: e.g. "resultant force", "in the direction of the force", "rate of change of momentum", "about the same point", "for a body in equilibrium".
- Uncertainties as in Appendix 10 of the specification: a single reading ± half the resolution of the instrument; repeated readings ± half the range; percentage uncertainty = uncertainty ÷ measurement × 100%, to 1 or 2 significant figures. Combining uncertainties is Unit 6 only (add percentage uncertainties when multiplying or dividing, multiply by the power, add uncertainties when adding or subtracting); Unit 3 does not ask for it.`,
  Chemistry: `- Relative atomic masses from the Pearson IAL Periodic Table (H 1.0, C 12.0, N 14.0, O 16.0, Na 23.0, Mg 24.3, Cl 35.5 and so on). Any constant needed (Avogadro constant 6.02 × 10²³ mol⁻¹, molar volume of a gas 24.0 dm³ mol⁻¹ at r.t.p.) is given in the question.
- Shapes: the shape's name, and each bond angle as a mark scheme gives it, with a range of accepted values around the ideal angle where lone pairs close it (e.g. allow 85–90°) rather than one exact value; where a molecule has angles of more than one size, say which is meant.
- Units the Pearson way (mol, g mol⁻¹, mol dm⁻³, dm³, cm³, kJ mol⁻¹); state symbols where an equation asks for them; IUPAC names; displayed, structural and skeletal formulae as Pearson draws them; curly arrows start from a bond or a lone pair.
- Uncertainties: use any uncertainty the question gives for the apparatus; otherwise ± half the smallest division for each reading (a burette reading ±0.05 cm³). A value found from two readings (a titre, a temperature change, a mass by difference) has both readings' uncertainties added (a titre ±0.10 cm³). Percentage uncertainty = uncertainty ÷ value × 100%. Results only to the limits of the least accurate measurement; leave outlier titres out of the mean.
- Answers to the significant figures the data justify (usually 3); definitions in mark-scheme wording (e.g. first ionisation energy: "the energy required to remove one electron from each atom in one mole of gaseous atoms to form one mole of gaseous 1+ ions").`,
  Maths: `- Notation and results as in the Pearson IAL Mathematical Formulae and Statistical Tables booklet: P(X ≤ x), E(X), Var(X), Sxx, Syy, Sxy, r, y = a + bx, Z = (X − μ)/σ.
- Probabilities exact where they are exact (fractions), otherwise to 3 significant figures; Normal distribution questions use z values the tables give (to 2 decimal places) or the percentage points table.
- Questions say "Find", "Calculate", "Show that", "State", "Interpret", "Give a reason" the way Pearson papers do, with the marks shown.`,
};

export const COMMAND_WORDS = `Use Pearson's command words with their meanings: State / Give / Name (a short answer, no explanation), Define (the exact definition), Explain (reasons linked to the context), Describe (what happens, no reasons needed), Calculate / Determine (a value with working; Determine may need several steps or a graph), Show that (a given result, with every step), Deduce / Suggest (apply understanding to an unfamiliar context), Compare (similarities or differences of both), Justify (support a choice with evidence), Estimate (an approximate value), Sketch / Draw / Plot (graphs and diagrams).`;

export const SAT_STYLE = `Write it the way the College Board writes digital SAT and PSAT Math questions:
- One of the four Math content domains (Algebra; Advanced Math; Problem-Solving and Data Analysis; Geometry and Trigonometry) and one skill within it, at the same difficulty as the original.
- A short, plain stem in American English with US spelling and units; no trick wording; a calculator is allowed; notation and formulas as on the SAT reference sheet.
- Either multiple choice with four options A to D (numeric options in increasing order, wrong options from real mistakes), or a student-produced response with one numerical answer (a whole number, fraction or decimal, entered without units).`;

// The specification points behind each topic of the question log (site/data/questions.js), by unit.
export const TOPIC_POINTS = {
  WPH11: { kin: ["1", "2", "3"], vec: ["4", "5", "6"], force: ["8", "9", "10", "12"], proj: ["7", "1", "5"], energy: ["17", "18", "19", "20", "21", "22"],
    fluid: ["23", "24", "25", "26"], mom: ["13", "14"], mat: ["27", "28", "29", "30", "31", "32"], mo: ["15", "16", "8"] },
  WCH11: { moles: ["1.1", "1.2", "1.3", "1.4", "1.5", "1.6", "1.7", "1.9", "1.10"], gas: ["1.8", "1.11"], atom: ["2.1", "2.2", "2.3", "2.4", "2.5", "2.6", "2.7"],
    orb: ["2.8", "2.9", "2.10", "2.11", "2.12", "2.13", "2.14", "2.15", "2.16"], trend: ["2.17", "2.18", "3.7"], ionic: ["3.1", "3.2", "3.3", "3.4", "3.5", "3.6", "3.7", "3.8", "3.9"],
    bond: ["3.10", "3.11", "3.12", "3.13", "3.14", "3.15", "3.20", "3.21", "3.22"], shape: ["3.15", "3.16", "3.17", "3.18", "3.19"], imf: ["2.18", "3.13", "3.14", "3.15"],
    iso: ["4.4", "4.5", "4.10", "4.11", "5.2", "5.3"], fuel: ["4.9", "4.12", "4.13", "4.14", "4.15", "4.16", "4.17"], frs: ["4.7", "4.8", "4.17", "4.18"],
    add: ["5.1", "5.4", "5.5", "5.6"], poly: ["5.7", "5.8"], prac: ["1.10", "1.11", "1.12", "4.1", "4.2", "4.3"] },
  WCH12: { imf: ["7.1", "7.2", "7.3", "7.4", "7.5", "7.6"] },
  WST01: { s1spread: ["2.2", "2.3"], s1plots: ["2.1", "2.4"], s1prob: ["3.1", "3.2", "3.3", "3.4"], s1corr: ["4.1", "4.2", "4.3"], s1drv: ["5.1", "5.2", "5.3", "5.4"], s1norm: ["6.1"] },
};

// Words from other syllabuses where Pearson's specification has its own term. A lesson or practice question that
// uses one is sent back to be rewritten (clinic.js, practice.js), and the writers are told about them up front.
export const OFF_SPEC = {
  Physics: [[/\bbuoyan(t|cy)\b/i, "upthrust", "buoyancy or buoyant force"], [/\bYoung'?s modulus\b/i, "the Young modulus", "Young's modulus"],
    [/\belastic potential energy\b/i, "elastic strain energy", "elastic potential energy"], [/\bterminal speed\b/i, "terminal velocity", "terminal speed"]],
  Chemistry: [[/\bVSEPR\b/i, "electron-pair repulsion theory", "VSEPR"], [/\b(melting|boiling) points?\b/i, "melting temperature and boiling temperature", "melting point or boiling point"],
    [/\bAvogadro'?s (number|constant)\b/i, "the Avogadro constant", "Avogadro's number"], [/\bvan der Waals\b/i, "London forces", "van der Waals forces"]],
  Maths: [],
};
export function offSpec(subject, text) {
  const t = String(text || "");
  const list = subject ? OFF_SPEC[subject] || [] : Object.values(OFF_SPEC).flat();   // no subject: a chat that could be about any of them
  return list.filter(([re]) => re.test(t)).map(([re, use]) => `"${(t.match(re) || [""])[0]}" (Pearson's specification says ${use})`);
}

export const specFor = (unit) => UNIT_SPEC[unit] || null;
// The point numbers that belong to a topic (or every point of the unit when the topic has none listed).
export function pointsFor(unit, topic) {
  const sp = SPEC_POINTS[unit]; if (!sp) return [];
  const all = sp.topics.flatMap((t) => t.points.map((p) => p[0]));
  const mine = ((TOPIC_POINTS[unit] || {})[topic] || []).filter((n) => all.includes(n));
  return mine.length ? mine : all;
}
export const unitPoints = (unit) => (SPEC_POINTS[unit] ? SPEC_POINTS[unit].topics.flatMap((t) => t.points.map((p) => p[0])) : []);
// What the tutor is told the course covers: with a topic, its specification points in Pearson's words (the rest of
// the unit by topic name only); without one, every point of the unit; or the outline where the points are not held.
// pts: explicit point numbers (a flash card's sp) in place of the topic's.
export function specText(unit, topic, pts) {
  const u = UNIT_SPEC[unit], sp = SPEC_POINTS[unit];
  if (!sp) return u ? `${u.name} (${unit}) covers only:\n${u.outline.map((t) => "- " + t).join("\n")}` : "";
  const name = u ? u.name : unit, text = {};
  sp.topics.forEach((t) => t.points.forEach((p) => { text[p[0]] = p[1]; }));
  const mine = Array.isArray(pts) ? pts.filter((n) => text[n]) : topic && (TOPIC_POINTS[unit] || {})[topic] ? pointsFor(unit, topic) : null;
  const head = `Pearson's specification for ${name} (${unit}), in Pearson's own words. Teach and test exactly these ideas, in these terms and with these equations, and nothing beyond the unit.`;
  const body = mine
    ? `${mine.length ? `The specification points for this:\n${mine.map((n) => `- ${unit} point ${n}: ${text[n]}`).join("\n")}\n` : ""}The unit's topics: ${sp.topics.map((t) => t.name).join("; ")}.`
    : sp.topics.map((t) => `${t.name}\n${t.points.map((p) => `- ${unit} point ${p[0]}: ${p[1]}`).join("\n")}`).join("\n");
  return `${head}\n${body}${sp.notes ? "\n" + sp.notes : ""}\n\n${pearsonRules(u ? u.subject : "")}`;
}

/* ---------- the Pearson standard, for everything the tutor writes for a student on the Edexcel IAL course ---------- */
const DEF_EXAMPLE = {
  Physics: `"momentum is defined as p = mv", "upthrust = weight of fluid displaced"`,
  Chemistry: `"metallic bonding is the strong electrostatic attraction between metal ions and the delocalised electrons", "an orbital is a region within an atom that can hold up to two electrons with opposite spins"`,
  Maths: `"P(A ∩ B) = P(A) P(B | A)", "Var(aX + b) = a² Var(X)"`,
};
// The rules every piece of tutor writing for an IAL student follows (lessons, practice questions, marking, flash card
// checks, chats). subject: "Physics" | "Chemistry" | "Maths", or empty for a chat that could be about any of them.
export function pearsonRules(subject) {
  const subs = subject && OFF_SPEC[subject] ? [subject] : ["Physics", "Chemistry", "Maths"];
  const terms = subs.flatMap((s) => (OFF_SPEC[s] || []).map(([, use, not]) => `${use}, not ${not}`));
  return `The Pearson standard (no exceptions)
- Everything you write for Physics, Chemistry and Maths must be exactly as Pearson Edexcel International Advanced Level has it: the specification (its points are given in Pearson's own words), Pearson's mark schemes, and Pearson's formula sheets, data booklet and Mathematical Formulae and Statistical Tables booklet. Every definition, concept, term, symbol, unit, equation form, convention and method must be Pearson's, so that nothing differs from how their teachers, Pearson's textbooks and the examiners put it.
- Where a specification point states a definition or an equation (for example ${subs.map((s) => DEF_EXAMPLE[s]).join(", ")}), use it in exactly those words and that form.
- Never use another exam board's, textbook's or website's term, definition, notation or method where Pearson has its own.${terms.length ? ` In particular: ${terms.join("; ")}.` : ""}
- Set out methods, explanations and answers the way Pearson mark schemes award the marks: the steps in order, the key words examiners credit, a unit on every final value, and significant figures that match the data.
- Keep to the specification. If something is beyond it, say plainly that it is not on the Pearson specification before saying anything about it.
- If you are not completely sure that something is exactly how Pearson puts it, say so plainly; never guess.`;
}
// The units held in Pearson's words, with their topics and point numbers: for a chat that could be about any of them.
export function specIndex() {
  return Object.entries(SPEC_POINTS).map(([u, d]) => `- ${u} ${UNIT_SPEC[u] ? UNIT_SPEC[u].name : ""}: ` +
    d.topics.map((t) => `${t.name} (${t.points.length > 1 ? `points ${t.points[0][0]} to ${t.points[t.points.length - 1][0]}` : `point ${t.points[0][0]}`})`).join("; ")).join("\n");
}
// A tool the chat tutor uses to read Pearson's points before it explains anything on one of these units.
export const SPEC_TOOL = { name: "pearson_spec", description: "Read Pearson's specification points, in Pearson's own words, for one unit or one topic of it. Use it before you explain, define or set anything on that unit.",
  input_schema: { type: "object", properties: {
    unit: { type: "string", enum: Object.keys(SPEC_POINTS), description: "The unit code." },
    topic: { type: "string", description: "The topic's name exactly as in the list, or leave it out for every point of the unit." } }, required: ["unit"] } };
export function specLookup(input) {
  const u = String((input && input.unit) || ""), sp = SPEC_POINTS[u];
  if (!sp) return `No such unit. The units are: ${Object.keys(SPEC_POINTS).join(", ")}.`;
  const want = String((input && input.topic) || "").trim().toLowerCase();
  const ts = want ? sp.topics.filter((t) => t.name.toLowerCase() === want || t.name.toLowerCase().includes(want) || want.includes(t.name.toLowerCase())) : sp.topics;
  const pick = ts.length ? ts : sp.topics;
  const subj = UNIT_SPEC[u] ? UNIT_SPEC[u].subject : "";
  return `${UNIT_SPEC[u] ? UNIT_SPEC[u].name : u} (${u}), Pearson's own words:\n` +
    pick.map((t) => `${t.name}\n${t.points.map((p) => `- ${u} point ${p[0]}: ${p[1]}`).join("\n")}`).join("\n") + (sp.notes ? "\n" + sp.notes : "") +
    (subj && CONVENTIONS[subj] ? `\nConventions\n${CONVENTIONS[subj]}` : "");
}
// Every point of a subject's units, for work whose unit is not known (a question she added from a school paper).
export function subjectSpec(subject) {
  const units = Object.keys(SPEC_POINTS).filter((u) => UNIT_SPEC[u] && UNIT_SPEC[u].subject === subject);
  if (!units.length) return "";
  return `Pearson's specification for her ${subject} units, in Pearson's own words. The question is on one of these units: teach and test exactly these ideas, in these terms and with these equations.\n` +
    units.map((u) => `${UNIT_SPEC[u].name} (${u})\n` + SPEC_POINTS[u].topics.map((t) => `${t.name}\n${t.points.map((p) => `- ${u} point ${p[0]}: ${p[1]}`).join("\n")}`).join("\n") +
      (SPEC_POINTS[u].notes ? "\n" + SPEC_POINTS[u].notes : "")).join("\n\n") + `\n\n${pearsonRules(subject)}`;
}
// The unit a question-log topic belongs to (its first unit), for a question with no paper behind it.
export const topicUnit = (topic) => Object.keys(TOPIC_POINTS).find((u) => topic && TOPIC_POINTS[u][topic]) || null;
