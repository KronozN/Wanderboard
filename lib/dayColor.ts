const BASE_COLORS = [
  "#E77D69",
  "#E7AD4D",
  "#5EAAA1",
  "#A69BCB",
  "#7FA8D1",
  "#829B72",
  "#D98B9B",
];
const GOLDEN_ANGLE = 137.5; // spreads generated hues as far apart as possible

export const dayColor = (dayIndex: number) =>
  BASE_COLORS[dayIndex] ??
  `hsl(${Math.round((dayIndex * GOLDEN_ANGLE) % 360)} 45% 68%)`;
