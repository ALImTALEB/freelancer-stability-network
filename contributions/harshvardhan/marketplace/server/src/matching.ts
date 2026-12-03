export function calculateMatchScore(required: string[], offered: string[]) {
  const normalize = (values: string[]) => [
    ...new Set(values.map((v) => v.trim().toLowerCase()).filter(Boolean)),
  ];
  const needed = normalize(required),
    have = new Set(normalize(offered));
  const matchedSkills = needed.filter((skill) => have.has(skill));
  return {
    score: needed.length
      ? Math.round((100 * matchedSkills.length) / needed.length)
      : 0,
    matchedSkills,
    missingSkills: needed.filter((skill) => !have.has(skill)),
  };
}
