// What the tutor's questions and checks are held to: the Pearson Edexcel International Advanced Level
// specifications MK sits (first teaching 2018), and the College Board's digital SAT and PSAT for SAT work.
//
// The unit outlines are short paraphrases of the specification's content (Pearson's own wording is in the
// specification PDF), used so that a question never strays outside the unit. Conventions are the ones the
// papers, formula sheets and mark schemes use. Keep this file in step with the specification; anything
// uncertain is left out rather than guessed.

export const UNIT_SPEC = {
  WPH11: { subject: "Physics", name: "Unit 1: Mechanics and Materials", outline: [
    "Topic 1 Mechanics: equations of uniformly accelerated motion in one dimension; displacement–time, velocity–time and acceleration–time graphs, with gradients and areas (including non-uniform acceleration); scalars and vectors; resolving a vector into two perpendicular components; the resultant of two coplanar vectors (by scale drawing, or by calculation at right angles); independence of horizontal and vertical motion for projectiles; free-body force diagrams and centre of gravity; ΣF = ma and Newton's first law, including terminal velocity; g = F/m and W = mg; Core Practical 1 (acceleration of a freely falling object); Newton's third law and the properties of a pair of forces in an interaction; momentum p = mv; conservation of linear momentum in one dimension; moment of a force; the principle of moments for a body in equilibrium; work done W = FΔs, including a force at an angle to the motion; kinetic energy ½mv²; change in gravitational potential energy mgΔh near the Earth's surface; conservation of energy; power P = E/t and P = W/t; efficiency (useful energy or power output ÷ total input).",
    "Topic 2 Materials: density ρ = m/V; upthrust equals the weight of fluid displaced; Stokes' law F = 6πηrv for viscous drag on a small sphere at low speed in laminar flow, and how viscosity depends on temperature; Core Practical 2 (viscosity of a liquid by a falling-ball method); Hooke's law ΔF = kΔx; stress, strain and the Young modulus; force–extension and force–compression graphs (limit of proportionality, elastic limit, yield point, elastic and plastic deformation); stress–strain graphs including breaking stress; Core Practical 3 (Young modulus of a material); elastic strain energy as the area under a force–extension graph, ΔEel = ½FΔx for a material obeying Hooke's law."] },
  WPH12: { subject: "Physics", name: "Unit 2: Waves and Electricity", outline: ["Topic 3 Waves and the Particle Nature of Light.", "Topic 4 Electric Circuits."] },
  WCH11: { subject: "Chemistry", name: "Unit 1: Structure, Bonding and Introduction to Organic Chemistry", outline: [
    "Topic 1 Formulae, Equations and Amounts of Substance.", "Topic 2 Atomic Structure and the Periodic Table.",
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

export const specFor = (unit) => UNIT_SPEC[unit] || null;
export function specText(unit) {
  const u = UNIT_SPEC[unit];
  return u ? `${u.name} (${unit}) covers only:\n${u.outline.map((t) => "- " + t).join("\n")}` : "";
}
