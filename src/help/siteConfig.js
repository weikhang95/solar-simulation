// Site-wide configuration for lean MVP
// Adjust these values to match the georeferenced site plan

export const siteConfig = {
  // Debug utilities (console logs, helpers)
  debug: false,
  // Geographic location (Penang, Malaysia by default)
  location: {
    latitude: 5.248667,
    longitude: 100.439417,
    timezoneOffsetHours: 8, // MYT (UTC+8)
  },

  // Ground/base map
  ground: {
    textureUrl: './map.jpg', // georeferenced satellite imagery from Google Earth Pro
    radiusMeters: 2048, // circle radius in meters
    northRotationDeg: 0, // rotate ground and massing so +Z aligns to geographic north
    // Visual controls for the base map
    mapBrightness: 0.85, // 0.0–1.0 multiplier applied via material color
    toneMapped: false, // if false, map ignores renderer tone mapping
  },
  // Massing placement relative to the ground center (in meters)
  massing: {
    offsetMeters: { x: -50, z: -60 },
    // Absolute world yaw for the building (+ clockwise, degrees)
    rotationDeg: 30,
  },

  // Directional shadow tuning
  shadow: {
    // Shadow map size (higher = sharper shadows; heavier on GPU)
    mapSize: 4096,
    // Orthographic shadow camera bounds in light space (meters)
    bounds: { left: -400, right: 400, top: 400, bottom: -400, near: 1, far: 800 },
    // Bias tweaks to reduce shadow acne/peter-panning; tune per project scale
    bias: -0.0005,
    normalBias: 0.01,
    // Toggle to visualize the shadow frustum for tuning
    showHelper: false,
  },

  // Animation timing for the sun loop
  animation: {
    // 1 second per hour from 6:00–19:00 => 13 seconds total
    daySeconds: 13,
  },

  // Sun exposure (Duration view) configuration
  exposure: {
    // Time window in local site hours (MYT UTC+8 by default)
    startHour: 6,
    endHour: 19,
    // Sampling step in minutes (trade-off accuracy vs performance)
    stepMinutes: 10,
    // A mesh is considered lit for a minute if this fraction of its samples are lit
    thresholdPercent: 0.3,
    // Cap number of vertex samples tested per mesh
    maxSamplesPerMesh: 90,
    // Max ray distance for occlusion checks (meters)
    maxRayDistance: 5000,
    // Ray start offset along sun direction to avoid self-intersection (meters)
    rayEpsilon: 0.05,
    // Use per-face heat mapping (vertex colors) instead of per-mesh color
    perFace: true,
    // If true, weight exposure minutes by incidence (cosine of angle)
    useIncidenceWeight: false,
    // Minutes thresholds mapped to colors for Duration view
    // Recalibrated for 13-hour simulation period (6AM-7PM = 780 minutes total)
    // Buckets are evaluated in order; first with minutes <= max applies; last is fallback
    // Rotated so higher exposure -> hotter colors (red)
    // Buckets still ordered by minutes ascending; last (max) is the hottest color.
    colorBuckets: [
      { max: 180, color: '#04febd' },   // 0-3h: Very low exposure → teal
      { max: 300, color: '#05ff3f' },   // 3-5h: Low → green
      { max: 420, color: '#c0ff0e' },   // 5-7h: Moderate → lime
      { max: 540, color: '#ffbf0c' },   // 7-9h: Good → yellow
      { max: 660, color: '#ff8c00' },   // 9-11h: High → orange
      { max: 780, color: '#ff4307' },   // 11-13h: Very high → red
    ],
  },
}
