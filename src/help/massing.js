// Simple massing configuration for condominium project
// All dimensions in meters. Adjust as needed.
export const MASSING_CONFIG = {
  floorHeight: 3.2, // average floor to floor height
  mechanicalHeight: 6.4, // mechanical level height (2x floor height)
  podiumLevels: 9, // podium up to level 9 (inclusive)
  tower1: {
    floors: 30, // total floors: 28 regular levels + podium (9) + mechanical (1) = 30 total
    size: { x: 28, z: 22 }, // overall envelope used by parametric footprint
    // You can still add a small offset, but anchor takes precedence
    offset: { x: 0, z: 0 }, // move tower1 toward center
    anchor: 'bottomLeft', // align to podium corner
    inset: { x: 0, z: 62 }, // move inward from podium edges
    cornerRadius: 4, // match podium corner radius for seamless alignment
    // Rounded L-shape parameters (better match to sketch)
    // width: X span, depth: Z span, thickness: leg thickness of the L
    // radius: outside corner radius
    lshape: { width: 15, depth: 70, thickness: 12, radius: 4, side: 'left', barAt: 'top' },
    // Auto-extend the horizontal leg from the corner towards the center
    extendTo: 'center', // 'none' | 'center'
    centerGapMeters: 35, // larger gap between the two L bars
  },
  tower2: {
    floors: 30, // total floors: 28 regular levels + podium (9) + mechanical (1) = 30 total
    size: { x: 28, z: 22 },
    offset: { x: 0, z: 0 }, // move tower2 toward center
    anchor: 'bottomRight',
    inset: { x: 0, z: 62 }, // move inward from podium edges
    cornerRadius: 4, // match podium corner radius for seamless alignment
    // Mirrored rounded L
    lshape: { width: 1, depth: 70, thickness: 12, radius: 4, side: 'right', barAt: 'top' },
    extendTo: 'center',
    centerGapMeters: 35, // larger gap between the two L bars
  },
  podium: {
    size: { x: 120, z: 70 },
    heightOverride: null, // if set, overrides podiumLevels * floorHeight
    cornerRadius: 4,
  },
  material: {
    podiumColor: 0xdddddd,
    towerColor: 0xfffff0,
    mechanicalColor: 0xe0e0e0, // slightly different color for mechanical level
    edgeColor: 0x333333,
    labelColor: 0x000000, // black for level labels
  },
  enableEdges: true,
}

function makeRoundedRectShape(THREE, w, h, r) {
  // w: X size, h: Z size (XY plane shape)
  const x = -w / 2
  const y = -h / 2
  const rr = Math.min(r || 0, Math.min(w, h) / 2)
  const shape = new THREE.Shape()
  if (rr <= 0) {
    shape.moveTo(x, y)
    shape.lineTo(x + w, y)
    shape.lineTo(x + w, y + h)
    shape.lineTo(x, y + h)
    shape.lineTo(x, y)
    return shape
  }
  shape.moveTo(x + rr, y)
  shape.lineTo(x + w - rr, y)
  shape.quadraticCurveTo(x + w, y, x + w, y + rr)
  shape.lineTo(x + w, y + h - rr)
  shape.quadraticCurveTo(x + w, y + h, x + w - rr, y + h)
  shape.lineTo(x + rr, y + h)
  shape.quadraticCurveTo(x, y + h, x, y + h - rr)
  shape.lineTo(x, y + rr)
  shape.quadraticCurveTo(x, y, x + rr, y)
  return shape
}

function makeFootprintShape(THREE, points) {
  if (!points || points.length < 3) return null
  const shape = new THREE.Shape()
  shape.moveTo(points[0].x, points[0].z)
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i].x, points[i].z)
  }
  shape.lineTo(points[0].x, points[0].z)
  shape.closePath()
  return shape
}

// Parametric rounded L shape
// side: 'left' -> vertical leg on the left, 'right' -> vertical leg on the right (mirrored)
function makeRoundedLShape(THREE, { width, depth, thickness, radius, side = 'left', barAt = 'top' }) {
  const w = width
  const d = depth
  const t = Math.max(0, Math.min(thickness, Math.min(w, d)))
  const r = Math.max(0, Math.min(radius || 0, Math.min(w, d) / 2, t))

  // outer extents
  const xL = -w / 2
  const xR = w / 2
  const zB = -d / 2
  const zT = d / 2

  const shape = new THREE.Shape()

  if (side === 'left' && barAt === 'top') {
    // Inner corner along left leg meets top leg at (xL + t, zT - t)
    shape.moveTo(xL + r, zB)
    shape.lineTo(xL + t, zB)
    shape.lineTo(xL + t, zT - t)
    shape.lineTo(xR - r, zT - t)
    // Up the outer-right of the top bar
    shape.quadraticCurveTo(xR, zT - t, xR, zT - t + r)
    shape.lineTo(xR, zT - r)
    // Top-right outer corner
    shape.quadraticCurveTo(xR, zT, xR - r, zT)
    // Across top outer to left
    shape.lineTo(xL + r, zT)
    // Top-left outer corner
    shape.quadraticCurveTo(xL, zT, xL, zT - r)
    // Down left outer
    shape.lineTo(xL, zB + r)
    // Bottom-left outer corner
    shape.quadraticCurveTo(xL, zB, xL + r, zB)
  } else if (side === 'right' && barAt === 'top') {
    // side === 'right' (mirror)
    const xi = xR - t
    shape.moveTo(xR - r, zB)
    shape.lineTo(xi, zB)
    shape.lineTo(xi, zT - t)
    shape.lineTo(xL + r, zT - t)
    shape.quadraticCurveTo(xL, zT - t, xL, zT - t + r)
    shape.lineTo(xL, zT - r)
    // Top-left outer corner
    shape.quadraticCurveTo(xL, zT, xL + r, zT)
    // Across top outer to right
    shape.lineTo(xR - r, zT)
    // Top-right outer corner
    shape.quadraticCurveTo(xR, zT, xR, zT - r)
    // Down right outer
    shape.lineTo(xR, zB + r)
    // Bottom-right outer corner
    shape.quadraticCurveTo(xR, zB, xR - r, zB)
  } else if (side === 'left' && barAt === 'bottom') {
    // Left-side L with bottom bar
    shape.moveTo(xL + r, zT)
    shape.lineTo(xL + t, zT)
    shape.lineTo(xL + t, zB + t)
    shape.lineTo(xR - r, zB + t)
    shape.quadraticCurveTo(xR, zB + t, xR, zB + t - r)
    shape.lineTo(xR, zB + r)
    // Bottom-right outer corner
    shape.quadraticCurveTo(xR, zB, xR - r, zB)
    // Across bottom outer to left
    shape.lineTo(xL + r, zB)
    // Bottom-left outer corner
    shape.quadraticCurveTo(xL, zB, xL, zB + r)
    // Up left outer
    shape.lineTo(xL, zT - r)
    // Top-left outer corner
    shape.quadraticCurveTo(xL, zT, xL + r, zT)
  } else {
    // side === 'right' && barAt === 'bottom'
    const xi = xR - t
    shape.moveTo(xR - r, zT)
    shape.lineTo(xi, zT)
    shape.lineTo(xi, zB + t)
    shape.lineTo(xL + r, zB + t)
    shape.quadraticCurveTo(xL, zB + t, xL, zB + t - r)
    shape.lineTo(xL, zB + r)
    // Bottom-left outer corner
    shape.quadraticCurveTo(xL, zB, xL + r, zB)
    // Across bottom outer to right
    shape.lineTo(xR - r, zB)
    // Bottom-right outer corner
    shape.quadraticCurveTo(xR, zB, xR, zB + r)
    // Up right outer
    shape.lineTo(xR, zT - r)
    // Top-right outer corner
    shape.quadraticCurveTo(xR, zT, xR - r, zT)
  }

  shape.closePath()
  return shape
}

function makeExtrudedMesh(THREE, shape, height, color) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: false,
    steps: 1,
  })
  // ExtrudeGeometry extrudes along +Z; rotate so +Y is up
  geo.rotateX(-Math.PI / 2)
  const mat = new THREE.MeshStandardMaterial({ color })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

function addEdges(THREE, mesh, color) {
  const edgesGeo = new THREE.EdgesGeometry(mesh.geometry, 40)
  const edgesMat = new THREE.LineBasicMaterial({ color, depthTest: true })
  const edges = new THREE.LineSegments(edgesGeo, edgesMat)
  edges.renderOrder = 1
  mesh.add(edges)
}

/**
 * Creates horizontal floor lines for a building shape at specified floor levels
 * @param {THREE} THREE - Three.js library
 * @param {THREE.Shape} shape - The building footprint shape
 * @param {number} startHeight - Starting height for the lines
 * @param {number} floorCount - Number of floors to create lines for
 * @param {number} floorHeight - Height between floors
 * @param {number} color - Color for the floor lines
 * @returns {THREE.Group} Group containing all floor line objects
 */
export function addFloorLines(THREE, shape, startHeight, floorCount, floorHeight, color = 0x666666, isTower = false) {
  const floorGroup = new THREE.Group()
  
  // Create line material
  const lineMaterial = new THREE.LineBasicMaterial({ 
    color: color,
    linewidth: 1,
    transparent: true,
    opacity: 0.8
  })

  // Create floor lines at each level using geometry slicing approach
  for (let floor = 1; floor <= floorCount; floor++) {
    let floorY
    
    if (isTower && floor === floorCount) {
      // Last floor for towers is the mechanical level (double height)
      floorY = startHeight + ((floor - 1) * floorHeight) + MASSING_CONFIG.mechanicalHeight
    } else {
      floorY = startHeight + (floor * floorHeight)
    }
    
    // Create a thin slice of building geometry at this floor level
    const sliceGeometry = new THREE.ExtrudeGeometry(shape, {
      depth: 0.1, // Very thin slice - just enough to get edges
      bevelEnabled: false,
      steps: 1,
    })
    
    // Apply the same rotation transformation as building geometry
    sliceGeometry.rotateX(-Math.PI / 2)
    
    // Extract edges from this slice geometry (same approach as addEdges)
    const edgesGeo = new THREE.EdgesGeometry(sliceGeometry, 40)
    const floorLine = new THREE.LineSegments(edgesGeo, lineMaterial)
    
    // Position at the correct floor height
    floorLine.position.y = floorY
    floorLine.name = `FloorLine_${floor}`
    
    // Clean up the temporary slice geometry to save memory
    sliceGeometry.dispose()
    
    floorGroup.add(floorLine)
  }
  
  floorGroup.name = 'FloorLines'
  return floorGroup
}

/**
 * Creates level number labels for building floors
 * @param {THREE} THREE - Three.js library
 * @param {THREE.Shape} shape - The building footprint shape
 * @param {number} startHeight - Starting height for the labels
 * @param {number} floorCount - Number of floors to create labels for
 * @param {number} floorHeight - Height between floors
 * @param {number} color - Color for the labels
 * @param {boolean} isTower - Whether this is a tower (affects level numbering)
 * @param {boolean} isPodium - Whether this is the podium
 * @returns {THREE.Group} Group containing all level label objects
 */
export function addLevelLabels(THREE, shape, startHeight, floorCount, floorHeight, color = 0x000000, isTower = false, isPodium = false, towerSide = 'left') {
  const labelGroup = new THREE.Group()
  
  // Get shape bounds to position labels at appropriate edges
  const shapePoints = shape.getPoints()
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity
  
  shapePoints.forEach(point => {
    minX = Math.min(minX, point.x)
    maxX = Math.max(maxX, point.x)
    minZ = Math.min(minZ, point.y) // Note: shape Y becomes world Z
    maxZ = Math.max(maxZ, point.y)
  })
  
  // Position labels on outer sides of towers for better visibility
  let labelX, labelZ
  
  if (isPodium) {
    // For podium, place at front-left corner
    labelX = minX + 3
    labelZ = maxZ - 3
  } else if (isTower) {
    // For towers, place on outer edges based on tower side
    if (towerSide === 'left') {
      // Tower 1 (left side) - place labels on the left outer edge
      labelX = minX - 8 // Outside the building
      labelZ = (minZ + maxZ) / 2 // Center of the Z axis
    } else {
      // Tower 2 (right side) - place labels on the right outer edge  
      labelX = maxX + 8 // Outside the building
      labelZ = (minZ + maxZ) / 2 // Center of the Z axis
    }
  }
  
  for (let floor = 1; floor <= floorCount; floor++) {
    let floorY, labelText
    
    if (isPodium) {
      if (floor === 1) {
        labelText = 'G' // Ground level
        floorY = startHeight + floorHeight
      } else {
        labelText = (floor - 1).toString() // Level 1, 2, 3, etc.
        floorY = startHeight + (floor * floorHeight)
      }
    } else if (isTower) {
      const towerLevel = MASSING_CONFIG.podiumLevels + floor - 1
      if (floor === floorCount) {
        // Last floor is mechanical level M29
        labelText = 'M29'
        floorY = startHeight + ((floor - 1) * floorHeight) + MASSING_CONFIG.mechanicalHeight
      } else {
        // Regular tower levels 9 through 28
        labelText = towerLevel.toString()
        floorY = startHeight + (floor * floorHeight)
      }
    }
    
    // Create text using canvas-based sprite with high contrast
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d')
    canvas.width = 96
    canvas.height = 48
    
    // High contrast background
    context.fillStyle = '#000000' // Black background
    context.fillRect(0, 0, canvas.width, canvas.height)
    
    // White border for extra contrast
    context.strokeStyle = '#ffffff'
    context.lineWidth = 2
    context.strokeRect(1, 1, canvas.width - 2, canvas.height - 2)
    
    // White text on black background
    context.fillStyle = '#ffffff'
    context.font = 'bold 16px Arial'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillText(labelText, canvas.width / 2, canvas.height / 2)
    
    const texture = new THREE.CanvasTexture(canvas)
    const spriteMaterial = new THREE.SpriteMaterial({ 
      map: texture,
      transparent: true,
      alphaTest: 0.1
    })
    const sprite = new THREE.Sprite(spriteMaterial)
    
    // Position and scale the sprite
    sprite.position.set(labelX, floorY - floorHeight / 2, labelZ)
    sprite.scale.set(6, 3, 1) // Larger size for better visibility
    sprite.name = `LevelLabel_${labelText}`
    
    labelGroup.add(sprite)
  }
  
  labelGroup.name = 'LevelLabels'
  return labelGroup
}

export function buildMassingGroups(THREE) {
  const group = new THREE.Group()
  const podiumHeight =
    MASSING_CONFIG.podium.heightOverride ??
    MASSING_CONFIG.podiumLevels * MASSING_CONFIG.floorHeight

  // Podium (rounded rectangle extrude)
  const podiumShape = makeRoundedRectShape(
    THREE,
    MASSING_CONFIG.podium.size.x,
    MASSING_CONFIG.podium.size.z,
    MASSING_CONFIG.podium.cornerRadius,
  )
  const podiumMesh = makeExtrudedMesh(
    THREE,
    podiumShape,
    podiumHeight,
    MASSING_CONFIG.material.podiumColor,
  )
  podiumMesh.position.set(0, 0, 0)
  podiumMesh.position.y = 0 // base at 0
  podiumMesh.name = 'Podium'
  if (MASSING_CONFIG.enableEdges) addEdges(THREE, podiumMesh, MASSING_CONFIG.material.edgeColor)
  group.add(podiumMesh)

  // Add podium floor lines (levels 1-8, since ground level is 0)
  const podiumFloorLines = addFloorLines(
    THREE,
    podiumShape,
    0, // start at ground level
    MASSING_CONFIG.podiumLevels - 1, // exclude ground level from line count
    MASSING_CONFIG.floorHeight,
    MASSING_CONFIG.material.edgeColor,
    false // not a tower
  )
  podiumFloorLines.position.set(0, 0, 0)
  group.add(podiumFloorLines)

  // Add podium level labels
  const podiumLabels = addLevelLabels(
    THREE,
    podiumShape,
    0, // start at ground level
    MASSING_CONFIG.podiumLevels - 1, // exclude ground level from label count  
    MASSING_CONFIG.floorHeight,
    MASSING_CONFIG.material.labelColor,
    false, // not a tower
    true, // is podium
    'center' // tower side (not used for podium)
  )
  podiumLabels.position.set(0, 0, 0)
  group.add(podiumLabels)

  // Tower factory
  const createTower = (cfg, name, towerSide) => {
    // Calculate tower heights including mechanical level
    const towerFloorsAbovePodium = cfg.floors - MASSING_CONFIG.podiumLevels
    const mechanicalLevelCount = 1 // Level 29 is mechanical
    const regularTowerFloors = towerFloorsAbovePodium - mechanicalLevelCount
    const towerHeightAbovePodium = (regularTowerFloors * MASSING_CONFIG.floorHeight) + MASSING_CONFIG.mechanicalHeight

    // Compute dimensions possibly driven by podium alignment rules
    const podiumSize = MASSING_CONFIG.podium.size
    const insetX = cfg.inset?.x ?? 0
    const insetZ = cfg.inset?.z ?? 0
    const centerGap = cfg.centerGapMeters ?? 0

    // Base footprint dims
    let width = cfg.lshape ? cfg.lshape.width : cfg.size.x
    let depth = cfg.lshape ? cfg.lshape.depth : cfg.size.z

    // Auto-extend width towards center so the two L bars nearly meet
    if (cfg.extendTo === 'center' && cfg.anchor) {
      const halfX = podiumSize.x / 2
      const allowance = centerGap / 2
      if (cfg.anchor === 'bottomLeft' || cfg.anchor === 'topLeft') {
        width = Math.max(width, halfX - insetX - allowance)
      } else if (cfg.anchor === 'bottomRight' || cfg.anchor === 'topRight') {
        width = Math.max(width, halfX - insetX - allowance)
      }
    }

    // With updated width/depth, build the shape
    let towerShape
    if (cfg.lshape) {
      const l = { ...cfg.lshape, width, depth }
      towerShape = makeRoundedLShape(THREE, l)
    } else if (cfg.footprint) {
      towerShape = makeFootprintShape(THREE, cfg.footprint)
    } else {
      towerShape = makeRoundedRectShape(
        THREE,
        width,
        depth,
        cfg.cornerRadius ?? 0,
      )
    }

    // Position by anchor relative to podium corner if provided
    const w = width
    const d = depth

    let posX = cfg.offset?.x ?? 0
    let posZ = cfg.offset?.z ?? 0
    if (cfg.anchor) {
      const halfX = podiumSize.x / 2
      const halfZ = podiumSize.z / 2

      // Outer L-corner (convex) center in local coords.
      // This aligns the L's rounded outer corner arc center to the podium corner's arc center
      // so the two rounded corners visually coincide.
      let outerCx = 0
      let outerCz = 0
      const rL = (cfg.lshape && cfg.lshape.radius) || (cfg.cornerRadius ?? 0)
      if (cfg.lshape) {
        const side = cfg.lshape.side || 'left'
        const barAt = cfg.lshape.barAt || 'top'
        if (barAt === 'bottom') {
          // bottom bar: bottom corners in Z
          if (side === 'left') {
            // bottom-left outer corner center
            outerCx = -w / 2 + rL
            outerCz = -d / 2 + rL
          } else {
            // bottom-right outer corner center
            outerCx = w / 2 - rL
            outerCz = -d / 2 + rL
          }
        } else {
          // top bar
          if (side === 'left') {
            // top-left outer corner center
            outerCx = -w / 2 + rL
            outerCz = d / 2 - rL
          } else {
            // top-right outer corner center
            outerCx = w / 2 - rL
            outerCz = d / 2 - rL
          }
        }
      }

      // Podium corner arc center world coords
      const rP = MASSING_CONFIG.podium.cornerRadius || 0
      let cornerCx = 0
      let cornerCz = 0
      switch (cfg.anchor) {
        case 'topLeft':
          cornerCx = -halfX + rP + insetX
          cornerCz = halfZ - rP - insetZ
          break
        case 'topRight':
          cornerCx = halfX - rP - insetX
          cornerCz = halfZ - rP - insetZ
          break
        case 'bottomLeft':
          cornerCx = -halfX + rP + insetX
          cornerCz = -halfZ + rP + insetZ
          break
        case 'bottomRight':
          cornerCx = halfX - rP - insetX
          cornerCz = -halfZ + rP + insetZ
          break
      }

      posX = cornerCx - outerCx + (cfg.offset?.x || 0)
      posZ = cornerCz - outerCz + (cfg.offset?.z || 0)
    }
    
    // Create tower mesh
    const towerMesh = makeExtrudedMesh(
      THREE,
      towerShape,
      towerHeightAbovePodium,
      MASSING_CONFIG.material.towerColor,
    )
    towerMesh.position.set(posX, podiumHeight, posZ)
    towerMesh.name = name
    if (MASSING_CONFIG.enableEdges) addEdges(THREE, towerMesh, MASSING_CONFIG.material.edgeColor)
    
    // Create a tower group that includes both the mesh and floor lines
    const towerGroup = new THREE.Group()
    towerGroup.add(towerMesh)
    
    // Add tower floor lines (from level 9 to level 29 including mechanical)
    const towerFloorLines = addFloorLines(
      THREE,
      towerShape,
      podiumHeight, // start at podium top
      towerFloorsAbovePodium,
      MASSING_CONFIG.floorHeight,
      MASSING_CONFIG.material.edgeColor,
      true // is a tower
    )
    towerFloorLines.position.set(posX, 0, posZ)
    towerGroup.add(towerFloorLines)
    
    // Add tower level labels with tower side information
    const towerLabels = addLevelLabels(
      THREE,
      towerShape,
      podiumHeight, // start at podium top
      towerFloorsAbovePodium,
      MASSING_CONFIG.floorHeight,
      MASSING_CONFIG.material.labelColor,
      true, // is a tower
      false, // not podium
      towerSide // pass tower side for proper label positioning
    )
    towerLabels.position.set(posX, 0, posZ)
    towerGroup.add(towerLabels)
    
    towerGroup.name = name + '_Group'
    return towerGroup
  }

  group.add(createTower(MASSING_CONFIG.tower1, 'Tower_1', 'left'))
  group.add(createTower(MASSING_CONFIG.tower2, 'Tower_2', 'right'))

  group.name = 'CondoMassing'
  return group
}
