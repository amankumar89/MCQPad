function points(amount, mark) {
  const [num, den = "1"] = String(mark).split("/");
  return (amount * Number(num)) / Number(den);
}

export function scoreSession(s, key) {
  const rows = key.map((expected, i) => {
    const answer = s.answers[i + 1];
    const status = !answer
      ? "Skipped"
      : answer === expected
        ? "Correct"
        : "Incorrect";
    return { q: i + 1, answer, expected, status, flagged: !!s.flags[i + 1] };
  });
  const count = key.length;
  const correct = rows.filter((r) => r.status === "Correct").length;
  const incorrect = rows.filter((r) => r.status === "Incorrect").length;
  const attempted = correct + incorrect;
  const score =
    points(correct, s.config.reward) - points(incorrect, s.config.penalty);
  const total = points(count, s.config.reward);
  return {
    rows,
    count,
    attempted,
    skipped: count - attempted,
    correct,
    incorrect,
    score,
    total,
    accuracy: attempted ? (correct / attempted) * 100 : null,
    percentage: (score / total) * 100,
  };
}

export function format(n) {
  if (Math.abs(n) < 1e-12) return "0";
  if (Math.abs(n) < 0.005) return String(Number(n.toPrecision(3)));
  return String(
    (Math.sign(n) * Math.round((Math.abs(n) + Number.EPSILON) * 100)) / 100,
  );
}
