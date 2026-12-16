
// ─── HOME WEIGHT PROGRESS CARD ───────────────────
function renderHomeWeightCard() {
  const goalLabel = document.getElementById('homeWeightGoalLabel');
  const currentWeightEl = document.getElementById('homeCurrentWeight');
  const diffEl = document.getElementById('homeWeightDiff');
  const chartContainer = document.getElementById('homeWeightChartContainer');
  if (!goalLabel || !currentWeightEl || !diffEl || !chartContainer) return;

  const goalText = state.weightGoal === 'loss' ? 'Weight Loss' : state.weightGoal === 'gain' ? 'Weight Gain' : 'Maintenance';
  goalLabel.textContent = 'Goal: ' + goalText;
  currentWeightEl.textContent = (state.weight || 70) + ' kg';

  let diffText = '0 kg';
  let diffColor = 'var(--text3)';
  if (state.weightHistory && state.weightHistory.length > 1) {
    const startW = state.weightHistory[0].weight;
    const currentW = state.weight || 70;
    const diff = currentW - startW;
    if (diff < 0) { diffText = diff.toFixed(1) + ' kg'; diffColor = '#00ff88'; }
    else if (diff > 0) { diffText = '+' + diff.toFixed(1) + ' kg'; diffColor = 'var(--neon)'; }
  }
  diffEl.textContent = diffText;
  diffEl.style.color = diffColor;

  // Build SVG line chart
  const history = state.weightHistory || [];
  if (history.length < 2) {
    chartContainer.innerHTML = '<p style="text-align:center; font-size:0.75rem; color:var(--text3); padding:20px 0;">Log at least 2 weights to see your progress chart</p>';
    return;
  }

  const entries = history.slice(-15); // last 15 entries
  const svgW = 320, svgH = 100;
  const padL = 32, padR = 10, padT = 12, padB = 22;
  const cW = svgW - padL - padR;
  const cH = svgH - padT - padB;

  const weights = entries.map(e => e.weight);
  const minW = Math.min(...weights) - 1;
  const maxW = Math.max(...weights) + 1;
  const range = maxW - minW || 1;

  const points = entries.map((e, i) => {
    const x = padL + (i / (entries.length - 1)) * cW;
    const y = padT + cH - ((e.weight - minW) / range) * cH;
    return { x, y, weight: e.weight, date: e.date };
  });

  const pathD = points.map((p, i) => (i === 0 ? 'M' : 'L') + ' ' + p.x.toFixed(1) + ' ' + p.y.toFixed(1)).join(' ');
  const areaD = pathD + ' L ' + points[points.length - 1].x.toFixed(1) + ' ' + (padT + cH) + ' L ' + points[0].x.toFixed(1) + ' ' + (padT + cH) + ' Z';

  // Grid lines
  const midW = ((minW + maxW) / 2).toFixed(1);
  const midY = padT + cH / 2;

  let dotsHtml = '';
  points.forEach((p, i) => {
    const isLast = i === points.length - 1;
    dotsHtml += '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="' + (isLast ? '4' : '2.5') + '" fill="' + (isLast ? 'var(--neon)' : '#94a3b8') + '" stroke="var(--surface)" stroke-width="1.5" />';
  });

  // X-axis labels (first and last date)
  const firstDate = entries[0].date;
  const lastDate = entries[entries.length - 1].date;

  chartContainer.innerHTML = '<svg viewBox="0 0 ' + svgW + ' ' + svgH + '" style="width:100%;height:auto;overflow:visible;">' +
    '<!-- Grid -->' +
    '<line x1="' + padL + '" y1="' + padT + '" x2="' + (svgW - padR) + '" y2="' + padT + '" stroke="var(--border)" stroke-width="0.5" stroke-dasharray="3 3" />' +
    '<line x1="' + padL + '" y1="' + midY + '" x2="' + (svgW - padR) + '" y2="' + midY + '" stroke="var(--border)" stroke-width="0.5" stroke-dasharray="3 3" />' +
    '<line x1="' + padL + '" y1="' + (padT + cH) + '" x2="' + (svgW - padR) + '" y2="' + (padT + cH) + '" stroke="var(--border)" stroke-width="1" />' +
    '<!-- Y labels -->' +
    '<text x="' + (padL - 6) + '" y="' + (padT + 3) + '" fill="var(--text3)" font-size="7" font-weight="600" text-anchor="end" font-family="var(--font-body)">' + maxW.toFixed(0) + '</text>' +
    '<text x="' + (padL - 6) + '" y="' + (midY + 3) + '" fill="var(--text3)" font-size="7" font-weight="600" text-anchor="end" font-family="var(--font-body)">' + midW + '</text>' +
    '<text x="' + (padL - 6) + '" y="' + (padT + cH + 3) + '" fill="var(--text3)" font-size="7" font-weight="600" text-anchor="end" font-family="var(--font-body)">' + minW.toFixed(0) + '</text>' +
    '<!-- Area fill -->' +
    '<defs><linearGradient id="weightAreaGrad" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="var(--neon)" stop-opacity="0.15"/><stop offset="100%" stop-color="var(--neon)" stop-opacity="0.01"/></linearGradient></defs>' +
    '<path d="' + areaD + '" fill="url(#weightAreaGrad)" />' +
    '<!-- Line -->' +
    '<path d="' + pathD + '" fill="none" stroke="var(--neon)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />' +
    '<!-- Dots -->' +
    dotsHtml +
    '<!-- X labels -->' +
    '<text x="' + points[0].x.toFixed(1) + '" y="' + (svgH - 4) + '" fill="var(--text3)" font-size="7" font-weight="600" text-anchor="start" font-family="var(--font-body)">' + firstDate + '</text>' +
    '<text x="' + points[points.length - 1].x.toFixed(1) + '" y="' + (svgH - 4) + '" fill="var(--text3)" font-size="7" font-weight="600" text-anchor="end" font-family="var(--font-body)">' + lastDate + '</text>' +
    '</svg>';
}

window.logWeightFromHome = function() {
  const input = document.getElementById('homeLogWeightInput');
  if (!input) return;
  const newWeight = parseFloat(input.value);
  if (isNaN(newWeight) || newWeight < 20 || newWeight > 300) {
    showToast('Enter a valid weight (20-300 kg)');
    return;
  }
  const todayDate = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  if (!state.weightHistory) state.weightHistory = [];
  const existingLogIndex = state.weightHistory.findIndex(w => w.date === todayDate);
  if (existingLogIndex !== -1) {
    state.weightHistory[existingLogIndex].weight = newWeight;
  } else {
    state.weightHistory.push({ weight: newWeight, date: todayDate });
  }
  state.weight = newWeight;
  input.value = '';
  saveState();
  renderHomeWeightCard();
  showToast('Weight logged: ' + newWeight + ' kg');
};
