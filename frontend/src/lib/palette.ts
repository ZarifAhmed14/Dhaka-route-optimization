/**
 * 8-vehicle palette derived from teal + amber families.
 * Picked by hand for distinguishability under common color-vision deficiencies
 * (deuteranopia/protanopia) — alternates hue and lightness so adjacent ids
 * stay separable. Index by vehicle ordinal, wraps after 8.
 */
export const VEHICLE_PALETTE = [
  "#3FAE9B", // teal
  "#E8A33D", // amber
  "#7FD1C0", // light teal
  "#F2C46A", // light amber
  "#2A8576", // deep teal
  "#B97A1F", // deep amber
  "#A8E0D2", // pale teal
  "#FFD89B", // pale amber
];

export const vehicleColor = (i: number) => VEHICLE_PALETTE[i % VEHICLE_PALETTE.length];
