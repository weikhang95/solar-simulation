import * as THREE from 'three'
import * as SunCalc from '@/help/suncalc.js'
import { siteConfig } from '@/help/siteConfig'

// In-memory cache: dateKey -> Map(mesh.uuid -> minutesLit)
const exposureCache = new Map()
const EXPOSURE_CACHE_MAX = 5

function pruneExposureCache() {
  if (exposureCache.size <= EXPOSURE_CACHE_MAX) return
  // delete oldest entries (Map preserves insertion order)
  const toDelete = exposureCache.size - EXPOSURE_CACHE_MAX
  let i = 0
  for (const key of exposureCache.keys()) {
    exposureCache.delete(key)
    i++
    if (i >= toDelete) break
  }
}

// Internal per-mesh helpers are stored on mesh.userData._heatmap
function getHeatmapBag(mesh) {
  mesh.userData._heatmap = mesh.userData._heatmap || {}
  return mesh.userData._heatmap
}

function dateKeyUTC(date) {
  // Expect date already built for local timezone (UTC-shifted). Use YYYY-MM-DD in UTC.
  const y = date.getUTCFullYear()
  const m = String(date.getUTCMonth() + 1).padStart(2, '0')
  const d = String(date.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function buildDateForTimezone(year, month, day, hour, minute, tzOffsetHours) {
  // Construct a Date that represents the local (site) time by shifting UTC
  return new Date(Date.UTC(year, month, day, hour - tzOffsetHours, minute))
}

function computeSunDirection(date, latitude, longitude) {
  const pos = SunCalc.getPosition(date, latitude, longitude)
  // Match useSun.js mapping: spherical (radius=1, polar=pi/2 - alt, azimuth=-az)
  const dir = new THREE.Vector3()
  dir.setFromSphericalCoords(1, Math.PI / 2 - pos.altitude, -pos.azimuth).normalize()
  return { dir, altitude: pos.altitude }
}

function gatherBuildingMeshes(root) {
  const meshes = []
  if (!root) return meshes
  root.traverse((obj) => {
    if (obj.isMesh) meshes.push(obj)
  })
  return meshes
}

// Ensure geometry is unique (not shared) and non-indexed, with a color attribute.
// Also enable vertex colors on the material while remembering original flags.
function ensureUniqueNonIndexedGeometry(mesh) {
  if (!mesh || !mesh.geometry) return
  const bag = getHeatmapBag(mesh)

  // Clone geometry if shared across meshes
  if (!bag._origGeometry) {
    bag._origGeometry = mesh.geometry
  }
  if (!bag._usedClonedGeometry) {
    // If other meshes reference the same geometry, cloning avoids cross-coloring
    mesh.geometry = mesh.geometry.clone()
    bag._usedClonedGeometry = true
  }

  // Convert to non-indexed so each triangle has unique vertices
  if (mesh.geometry.index) {
    mesh.geometry = mesh.geometry.toNonIndexed()
  }

  // Ensure color attribute exists
  const pos = mesh.geometry.attributes.position
  if (!mesh.geometry.attributes.color) {
    const colors = new Float32Array(pos.count * 3)
    mesh.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  }

  // Enable vertex colors on material
  const mat = mesh.material
  if (mat) {
    if (bag._origVertexColors === undefined) {
      bag._origVertexColors = !!mat.vertexColors
    }
    mat.vertexColors = true
    mat.needsUpdate = true
  }
}

// Build face-level samples: for a non-indexed geometry, faces are consecutive triplets
// Returns an array of { pos, normal } in world space, one per face, and stores
// face vertex indices for color application.
function collectFaceSamples(mesh) {
  const out = []
  const geom = mesh.geometry
  if (!geom || !geom.attributes || !geom.attributes.position) return out

  const posAttr = geom.attributes.position
  const count = posAttr.count
  if (count % 3 !== 0) return out

  // Prepare transforms
  mesh.updateWorldMatrix(true, false)
  const m4 = mesh.matrixWorld

  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()
  const centroid = new THREE.Vector3()
  const nrm = new THREE.Vector3()

  const bag = getHeatmapBag(mesh)
  bag.vertexTriplets = []

  for (let i = 0; i < count; i += 3) {
    a.set(posAttr.getX(i + 0), posAttr.getY(i + 0), posAttr.getZ(i + 0)).applyMatrix4(m4)
    b.set(posAttr.getX(i + 1), posAttr.getY(i + 1), posAttr.getZ(i + 1)).applyMatrix4(m4)
    c.set(posAttr.getX(i + 2), posAttr.getY(i + 2), posAttr.getZ(i + 2)).applyMatrix4(m4)

    // Centroid
    centroid.copy(a).add(b).add(c).multiplyScalar(1 / 3)

    // Face normal in world space
    // Compute from geometry edges in world space
    nrm.copy(b).sub(a)
    const edge2 = new THREE.Vector3().copy(c).sub(a)
    nrm.cross(edge2).normalize()

    out.push({ pos: centroid.clone(), normal: nrm.clone(), faceIndex: i / 3 })
    bag.vertexTriplets.push([i + 0, i + 1, i + 2])
  }

  return out
}

// Legacy function kept for compatibility
function collectSampleData(mesh, maxSamples) {
  // In per-face mode we still return face centroids as samples for legacy callers
  return collectFaceSamples(mesh)
}

function isPointLit(sample, sunDir, raycaster, occluderMeshes, selfMesh, cfg) {
  const { pos, normal } = sample
  // Backface: surface not facing the sun, skip as unlit.
  // A face is lit if the angle between its normal and the sun direction is less than 90 degrees (dot product > 0).
  if (normal && normal.dot(sunDir) <= 0) return false
  // Start slightly toward the sun to reduce self-hit
  const origin = pos.clone().addScaledVector(sunDir, cfg.rayEpsilon || 0.05)
  raycaster.set(origin, sunDir)
  raycaster.near = 0.001
  raycaster.far = cfg.maxRayDistance || 5000
  // Intersect only real meshes
  const intersects = raycaster.intersectObjects(occluderMeshes, false)
  for (const hit of intersects) {
    // Ignore the very same triangle hit by starting at the surface
    const dist = hit.distance || 0
    if (hit.object === selfMesh && dist <= Math.max(0.2, (cfg.rayEpsilon || 0.05) * 4)) {
      continue
    }
    // Any other hit means occluded (including self-occlusion by other faces)
    return false
  }
  return true
}

function colorForMinutes(minutes, buckets) {
  if (!Array.isArray(buckets) || buckets.length === 0) return null
  for (const b of buckets) {
    if (minutes <= b.max) return b.color
  }
  return buckets[buckets.length - 1].color
}

export function getExposureCache(date) {
  return exposureCache.get(dateKeyUTC(date))
}

/**
 * Computes the total daily solar exposure for a given set of building meshes (massing).
 *
 * How it works:
 * 1. The function simulates a full day (from startHour to endHour) in discrete time steps (stepMinutes).
 * 2. At each time step, it calculates the sun's position.
 * 3. For each face of each building mesh, it performs a raycast towards the sun to check for occlusion by other buildings or self-occlusion.
 * 4. It accumulates the total number of minutes that each face is directly exposed to sunlight.
 *
 * The result is a map where keys are mesh UUIDs and values are arrays containing the total exposure time in minutes for each face of the mesh.
 * This data is then used by `applyExposureColors` to create a heatmap visualization.
 *
 * @param {object} options - The options for the calculation.
 * @param {THREE.Scene} options.scene - The main scene, used for context.
 * @param {THREE.Object3D} options.massing - The parent object containing all building meshes to analyze.
 * @param {Date} options.date - The specific date for the simulation.
 * @param {object} options.siteConfig - Configuration object containing location, timezone, and exposure parameters (like color buckets).
 * @param {function} [options.onProgress] - Optional callback to report progress (0.0 to 1.0).
 * @returns {Promise<Map<string, Float32Array>|null>} A Promise that resolves to the exposure map or null if computation fails.
 */
export async function computeDailyExposureForMassing({ scene, massing, date, siteConfig, onProgress }) {
  if (!scene || !massing || !date) return null
  const cfg = siteConfig.exposure || {}
  const lat = siteConfig.location.latitude
  const lng = siteConfig.location.longitude
  const tzOffset = siteConfig.location.timezoneOffsetHours

  const dateKey = dateKeyUTC(date)
  if (exposureCache.has(dateKey)) {
    return exposureCache.get(dateKey)
  }

  // Build mesh targets (podium and towers are meshes under massing)
  const buildingMeshes = gatherBuildingMeshes(massing)
  if (buildingMeshes.length === 0) return null

  const usePerFace = !!cfg.perFace

  // Precompute samples per mesh
  const meshSamples = new Map()
  const perFaceMinutes = new Map()
  buildingMeshes.forEach((m) => {
    if (usePerFace) {
      ensureUniqueNonIndexedGeometry(m)
      const faceSamples = collectFaceSamples(m)
      meshSamples.set(m, faceSamples)
      perFaceMinutes.set(m, new Float32Array(Math.max(0, faceSamples.length)))
    } else {
      meshSamples.set(m, collectSampleData(m, cfg.maxSamplesPerMesh || 90))
    }
  })

  // Occluders are all building meshes
  const occluders = buildingMeshes.slice()
  const raycaster = new THREE.Raycaster()

  // Exposure accumulator
  const exposureMinutes = new Map()
  if (usePerFace) {
    buildingMeshes.forEach((m) => {
      const arr = perFaceMinutes.get(m)
      exposureMinutes.set(m.uuid, arr)
    })
  } else {
    buildingMeshes.forEach((m) => exposureMinutes.set(m.uuid, 0))
  }

  const startHour = cfg.startHour ?? 6
  const endHour = cfg.endHour ?? 19
  const stepMin = cfg.stepMinutes ?? 10
  const threshold = cfg.thresholdPercent ?? 0.3 // kept for potential early-outs

  const totalMinutes = (endHour - startHour) * 60
  const steps = Math.floor(totalMinutes / stepMin)

  if (siteConfig.debug) {
    console.log(`🌞 Computing solar exposure for ${buildingMeshes.length} meshes over ${totalMinutes} minutes (${steps + 1} steps)`)
  }

  for (let s = 0; s <= steps; s++) {
    const minutesFromStart = s * stepMin
    const hour = startHour + Math.floor(minutesFromStart / 60)
    const minute = minutesFromStart % 60
    const cur = buildDateForTimezone(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), hour, minute, tzOffset)
    const { dir: sunDir, altitude } = computeSunDirection(cur, lat, lng)
    if (altitude <= 0) {
      // Sun below horizon; no exposure this step
      if (onProgress) onProgress((s + 1) / (steps + 1))
      // Yield to UI occasionally
      if ((s % 8) === 0) await new Promise((r) => setTimeout(r, 0))
      continue
    }

    for (const mesh of buildingMeshes) {
      const samples = meshSamples.get(mesh)
      if (!samples || samples.length === 0) continue
      if (usePerFace) {
        const arr = exposureMinutes.get(mesh.uuid)
        const useIncidence = !!cfg.useIncidenceWeight
        for (let i = 0; i < samples.length; i++) {
          const smp = samples[i]
          // Backface skip: a face is not lit if it doesn't point towards the sun.
          if (smp.normal && smp.normal.dot(sunDir) <= 0) continue
          const lit = isPointLit(smp, sunDir, raycaster, occluders, mesh, cfg)
          if (!lit) continue
          let add = stepMin
          if (useIncidence) {
            // Weight by obliquity: higher when sun is more perpendicular to the face (dot product is larger)
            const w = Math.max(0, smp.normal.dot(sunDir))
            add *= w
          }
          arr[smp.faceIndex] += add
        }
      } else {
        let litCount = 0
        for (let i = 0; i < samples.length; i++) {
          const sample = samples[i]
          if (isPointLit(sample, sunDir, raycaster, occluders, mesh, cfg)) {
            litCount++
          }
        }
        const litRatio = samples.length > 0 ? (litCount / samples.length) : 0
        if (litRatio > 0) {
          const curMin = exposureMinutes.get(mesh.uuid) || 0
          exposureMinutes.set(mesh.uuid, curMin + stepMin * litRatio)
        }
      }
    }

    if (onProgress) onProgress((s + 1) / (steps + 1))
    if ((s % 8) === 0) await new Promise((r) => setTimeout(r, 0))
  }

  // Debug: Log exposure statistics
  const exposureValues = usePerFace
    ? Array.from(exposureMinutes.values()).map(arr => arr && arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0)
    : Array.from(exposureMinutes.values())
  if (siteConfig.debug && exposureValues.length > 0) {
    const minExp = Math.min(...exposureValues)
    const maxExp = Math.max(...exposureValues)
    const avgExp = exposureValues.reduce((a, b) => a + b, 0) / exposureValues.length
    
    console.log(`📊 Exposure Statistics:`)
    console.log(`   Min: ${minExp.toFixed(1)} minutes (${(minExp/60).toFixed(1)}h)`)
    console.log(`   Max: ${maxExp.toFixed(1)} minutes (${(maxExp/60).toFixed(1)}h)`)
    console.log(`   Avg: ${avgExp.toFixed(1)} minutes (${(avgExp/60).toFixed(1)}h)`)
    
    // Color bucket distribution
    const buckets = cfg.colorBuckets || []
    const bucketCounts = {}
    exposureValues.forEach(minutes => {
      const color = colorForMinutes(minutes, buckets)
      bucketCounts[color] = (bucketCounts[color] || 0) + 1
    })
    
    console.log(`🎨 Color Distribution:`)
    Object.entries(bucketCounts).forEach(([color, count]) => {
      const bucket = buckets.find(b => b.color === color)
      const threshold = bucket ? bucket.max : 'unknown'
      console.log(`   ${color} (≤${threshold}min): ${count} meshes`)
    })
  }

  // Store results in cache (with cap)
  exposureCache.set(dateKey, exposureMinutes)
  pruneExposureCache()
  return exposureMinutes
}

/**
 * Applies colors to building meshes based on a pre-computed exposure map.
 *
 * This function iterates through the building meshes and uses the exposure data (total sunlit minutes per face)
 * to determine the appropriate color for each face. The color is selected from a series of "buckets"
 * defined in the site configuration (e.g., 0-60 mins = red, 61-120 mins = orange, etc.).
 *
 * This uses vertex colors to achieve a per-face heatmap effect.
 *
 * @param {object} options
 * @param {THREE.Object3D} options.massing - The parent object containing the building meshes.
 * @param {Map<string, Float32Array>} options.exposureMap - The map of exposure data from computeDailyExposureForMassing.
 * @param {object} options.siteConfig - Configuration object containing the `colorBuckets`.
 */
export function applyExposureColors({ massing, exposureMap, siteConfig }) {
  if (!massing || !exposureMap) return
  const buckets = siteConfig.exposure?.colorBuckets || []
  const color = new THREE.Color()
  const usePerFace = Array.from(exposureMap.values()).some(v => v instanceof Float32Array)

  massing.traverse((obj) => {
    if (!obj.isMesh) return
    const value = exposureMap.get(obj.uuid)
    if (value == null) return

    if (usePerFace && value instanceof Float32Array) {
      // Per-face coloring via vertex colors
      ensureUniqueNonIndexedGeometry(obj)
      // Ensure we have face triplets after a restore (cache-apply path)
      const bag = getHeatmapBag(obj)
      if (!bag.vertexTriplets || bag.vertexTriplets.length === 0) {
        collectFaceSamples(obj)
      }
      // Apply colors face-by-face
      const geom = obj.geometry
      const colors = geom.attributes.color.array
      const triplets = bag.vertexTriplets || []
      for (let f = 0; f < triplets.length; f++) {
        const minutes = value[f] || 0
        const hex = colorForMinutes(minutes, buckets)
        if (!hex) continue
        color.set(hex)
        const [i0, i1, i2] = triplets[f]
        // Write same color to all 3 vertices
        for (const vi of [i0, i1, i2]) {
          const off = vi * 3
          colors[off + 0] = color.r
          colors[off + 1] = color.g
          colors[off + 2] = color.b
        }
      }
      geom.attributes.color.needsUpdate = true
    } else {
      // Legacy per-mesh material color
      const minutesLit = value
      const hex = colorForMinutes(minutesLit, buckets)
      if (!hex) return
      const mat = obj.material
      if (!mat) return
      if (!mat.originColor) {
        mat.originColor = mat.color.clone()
      }
      color.set(hex)
      mat.color.copy(color)
    }
  })
}

export function restoreOriginalColors(massing) {
  if (!massing) return
  massing.traverse((obj) => {
    if (!obj.isMesh) return
    const bag = obj.userData && obj.userData._heatmap
    // Restore material color if we used per-mesh colors
    if (obj.material && obj.material.originColor) {
      obj.material.color.copy(obj.material.originColor)
    }
    // Restore material vertexColors flag
    if (bag && obj.material && bag._origVertexColors !== undefined) {
      obj.material.vertexColors = bag._origVertexColors
      obj.material.needsUpdate = true
    }
    // Remove color attribute if we added it
    if (bag && obj.geometry && obj.geometry.attributes && obj.geometry.attributes.color) {
      obj.geometry.deleteAttribute('color')
    }
    // Optionally restore original geometry if we cloned
    if (bag && bag._usedClonedGeometry && bag._origGeometry) {
      obj.geometry.dispose()
      obj.geometry = bag._origGeometry
    }
    if (bag) {
      delete obj.userData._heatmap
    }
  })
}
